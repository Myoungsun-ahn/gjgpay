import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { parsePayrollExcel, type ExcelRow } from '@/lib/parseExcel';
import { getDraft } from '@/lib/drafts';
import { draftToExcelRows } from '@/lib/draft';
import { parseBizPdf, parsePayrollPdf, pdfKind, type BizPdfLine, type PdfEmployee } from '@/lib/parsePdf';
import { parseTransferFile } from '@/lib/parseTransfer';
import { buildPayroll } from '@/lib/build';
import { reconcileTransfers } from '@/lib/issues';
import { getPayroll, payDateOf, savePayroll } from '@/lib/data';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
  const s = await getSession();
  if (s?.role !== 'admin') return NextResponse.json({ error: '권한이 없어요.' }, { status: 401 });
  try {
    const fd = await req.formData();
    const period = String(fd.get('period') ?? '');
    if (!/^\d{4}-\d{2}$/.test(period)) return NextResponse.json({ error: '귀속월을 골라 주세요.' }, { status: 400 });
    const excel = fd.get('excel');
    let x: { rows: ExcelRow[] };
    if (excel instanceof File && excel.size > 0) x = parsePayrollExcel(await excel.arrayBuffer(), period);
    else {
      // ① 엑셀 없이 올리면 '급여 정리'에서 저장한 정리본을 쓴다
      const d = await getDraft(period);
      if (!d || !d.rows.some((r) => r.include)) return NextResponse.json({ error: '① 엑셀을 올리거나, 먼저 급여 정리 화면에서 이 달 급여를 저장해 주세요.' }, { status: 400 });
      x = { rows: draftToExcelRows(d) };
    }
    const ym = period.replace('-', '년 ') + '월';
    const warnings: string[] = [];
    let pdfEmps: PdfEmployee[] = [];
    let biz: BizPdfLine[] | null = null;
    for (const f of fd.getAll('pdf')) {
      if (!(f instanceof File) || f.size === 0) continue;
      const data = new Uint8Array(await f.arrayBuffer());
      const kind = await pdfKind(data);
      if (kind === 'biz') {
        const r = await parseBizPdf(data);
        if (r.period && r.period !== period) warnings.push(`사업소득지급대장의 귀속월(${r.period})이 고른 달(${period})과 달라요.`);
        warnings.push(...r.problems);
        biz = [...(biz ?? []), ...r.lines];
      } else if (kind === 'payroll') {
        const r = await parsePayrollPdf(data);
        if (r.period && r.period !== period) warnings.push(`급여대장 PDF의 귀속월(${r.period})이 고른 달(${period})과 달라요.`);
        pdfEmps = [...pdfEmps, ...r.employees];
      } else {
        warnings.push(`"${f.name}"은 급여대장이나 사업소득지급대장으로 읽지 못했어요.`);
      }
    }
    if (!pdfEmps.length && x.rows.some((r) => r.type === '근로')) warnings.push('세무사 급여대장 PDF가 없어서 4대보험 직원의 공제 내역이 비어 있어요.');
    if (!biz && x.rows.some((r) => r.type === '사업')) warnings.push('사업소득지급대장 PDF가 없어서 3.3% 강사 금액을 세무사 신고와 대조하지 못했어요.');

    const payDate = payDateOf(period);
    const payroll = buildPayroll(period, payDate, x.rows, pdfEmps, biz);
    payroll.warnings.unshift(...warnings);

    const old = await getPayroll(period);
    // 파트타이머 조교 근무 기록에서 넣은 명세서는 자료를 다시 올려도 남긴다 (엑셀에 같은 사람이 있으면 엑셀이 우선)
    for (const s of old?.slips ?? []) {
      if (s.source === 'parttime' && !payroll.slips.some((x) => x.name === s.name && x.birth6 === s.birth6)) payroll.slips.push(s);
    }
    if (old?.status === 'published') payroll.warnings.unshift('이 달은 이미 공개했던 달이에요. 새 내용으로 다시 확인하고 공개해 주세요. (다시 공개하기 전까지 직원에게 보이지 않아요)');
    const tf = fd.get('transfer');
    if (tf instanceof File && tf.size > 0) {
      payroll.transfers = parseTransferFile(await tf.arrayBuffer(), tf.name, payroll.slips.map((s) => s.name));
      payroll.transferFile = tf.name;
    } else if (old?.transfers) {
      payroll.transfers = old.transfers; payroll.transferFile = old.transferFile;
      payroll.issues = [...(payroll.issues ?? []), ...(old.issues ?? []).filter((i) => i.kind.startsWith('transfer') && !i.before)];
    }
    reconcileTransfers(payroll);
    if (!payroll.transfers) payroll.warnings.push(`${ym} 급여 이체 파일을 올리면 실제 이체 금액과 명세서를 대조해 드려요.`);
    await savePayroll(payroll);
    return NextResponse.json({ period, slips: payroll.slips.length });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : '파일을 읽지 못했어요.' }, { status: 400 });
  }
}
