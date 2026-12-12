import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { parsePayrollExcel } from '@/lib/parseExcel';
import { parsePayrollPdf } from '@/lib/parsePdf';
import { buildPayroll } from '@/lib/build';
import { getPayroll, savePayroll } from '@/lib/data';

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
    if (!(excel instanceof File) || excel.size === 0) return NextResponse.json({ error: '엑셀 파일을 올려 주세요.' }, { status: 400 });
    const x = parsePayrollExcel(await excel.arrayBuffer(), period);
    const pdf = fd.get('pdf');
    let pdfEmps: Awaited<ReturnType<typeof parsePayrollPdf>>['employees'] = [];
    let pdfPayDate: string | undefined;
    const warnings: string[] = [];
    if (pdf instanceof File && pdf.size > 0) {
      const pr = await parsePayrollPdf(new Uint8Array(await pdf.arrayBuffer()));
      if (pr.period && pr.period !== period) warnings.push(`PDF의 귀속월(${pr.period})이 고른 달(${period})과 달라요.`);
      pdfEmps = pr.employees; pdfPayDate = pr.payDate;
    } else if (x.rows.some((r) => r.type === '근로')) {
      warnings.push('세무사 급여대장 PDF를 올리지 않아서 4대보험 직원의 공제 내역이 비어 있어요.');
    }
    const payDate = String(fd.get('payDate') || '') || pdfPayDate || `${period}-28`;
    const payroll = buildPayroll(period, payDate, x.rows, pdfEmps);
    payroll.warnings.unshift(...warnings);
    const old = await getPayroll(period);
    if (old?.status === 'published') payroll.warnings.unshift('이 달은 이미 공개했던 달이에요. 새 내용으로 다시 확인하고 공개해 주세요. (다시 공개하기 전까지 직원에게 보이지 않아요)');
    await savePayroll(payroll);
    return NextResponse.json({ period, slips: payroll.slips.length });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : '파일을 읽지 못했어요.' }, { status: 400 });
  }
}
