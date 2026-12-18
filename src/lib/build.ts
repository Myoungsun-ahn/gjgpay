import type { ExcelRow } from './parseExcel';
import type { BizPdfLine, PdfEmployee } from './parsePdf';
import type { Issue, PayItem, Payroll, Slip } from './types';
import { bizIssues, reportedIssue } from './issues';

export const tax3 = (amount: number) => Math.floor((amount * 0.03) / 10) * 10;
export const local03 = (tax: number) => Math.floor((tax * 0.1) / 10) * 10;
const sum = (xs: PayItem[]) => xs.reduce((a, b) => a + b.amount, 0);
const won = (n: number) => n.toLocaleString('ko-KR');
// 비과세 항목. 자가운전보조금은 2026-12-18 원장님 결정으로 없앴지만, 엑셀·세무사 급여대장에 남아 있으면 그대로 보여 준다.
const isMeal = (l: string) => /식대/.test(l);
const isCar = (l: string) => /차량|자가운전/.test(l);
const isTaxFree = (l: string) => isMeal(l) || isCar(l);
const taxFreeNote = (meal: number, car: number) =>
  meal || car ? `${[meal ? `식대 ${won(meal)}원` : '', car ? `자가운전 ${won(car)}원` : ''].filter(Boolean).join('·')} 포함 (비과세)` : undefined;

export function buildPayroll(period: string, payDate: string, rows: ExcelRow[], pdf: PdfEmployee[], biz?: BizPdfLine[] | null): Payroll {
  const slips: Slip[] = [];
  const issues: Issue[] = [];
  const reportedDiffs: { key: string; reported: number; gross: number }[] = [];
  const warnings: string[] = [];
  const usedPdf = new Set<string>();

  for (const r of rows) {
    const total = r.base + r.extras.reduce((a, b) => a + b.amount, 0);
    if (total === 0 && r.reported === 0) continue;
    const w = [...r.problems];
    let pay: PayItem[] = [];
    let ded: PayItem[] = [];
    let net = 0;

    if (r.type === '근로') {
      const extras = r.extras.filter((e) => !isTaxFree(e.label));
      const pe = pdf.find((p) => p.name === r.name);
      if (!pe) {
        w.push('세무사 급여대장 PDF에서 이 직원을 찾지 못했어요. 공제 금액을 직접 입력해 주세요.');
        const meal = r.extras.filter((e) => isMeal(e.label)).reduce((a, b) => a + b.amount, 0);
        const car = r.extras.filter((e) => isCar(e.label) && !isMeal(e.label)).reduce((a, b) => a + b.amount, 0);
        pay = [{ label: '기본급', amount: r.base + meal + car, note: taxFreeNote(meal, car) },
          ...extras.map((e) => ({ label: e.label, amount: e.amount }))];
        net = sum(pay);
      } else {
        usedPdf.add(pe.name);
        if (!pe.ok) w.push(...pe.problems.map((p) => `PDF 읽기 확인 필요: ${p}`));
        const extraSum = extras.reduce((a, b) => a + b.amount, 0);
        pay = [{ label: '기본급', amount: pe.gross - extraSum, note: taxFreeNote(pe.meal, pe.car) },
          ...extras.map((e) => ({ label: e.label, amount: e.amount }))];
        ded = [
          { label: '국민연금', amount: pe.np }, { label: '건강보험', amount: pe.hi }, { label: '장기요양보험', amount: pe.lt },
          { label: '고용보험', amount: pe.ei }, { label: '소득세', amount: pe.it }, { label: '지방소득세', amount: pe.lit },
          ...(pe.durunuriNp ? [{ label: '두루누리 지원(연금)', amount: pe.durunuriNp }] : []),
          ...(pe.durunuriEi ? [{ label: '두루누리 지원(고용)', amount: pe.durunuriEi }] : []),
          ...pe.otherDed,
        ].filter((d) => d.amount !== 0);
        net = pe.net;
        if (r.reported && r.reported !== pe.gross) reportedDiffs.push({ key: `${r.name}|${r.birth6}`, reported: r.reported, gross: pe.gross });
        if (sum(pay) - sum(ded) !== net) w.push('지급 - 공제가 실지급액과 맞지 않아요.');
      }
    } else {
      pay = [{ label: '월 기본급여', amount: r.base }, ...r.extras.map((e) => ({ label: e.label, amount: e.amount }))].filter((p) => p.amount);
      const t = pay.reduce((a, p) => a + tax3(p.amount), 0);
      const l = pay.reduce((a, p) => a + local03(tax3(p.amount)), 0);
      ded = [{ label: '소득세 (3%)', amount: t }, { label: '지방소득세 (0.3%)', amount: l }];
      net = sum(pay) - t - l;
      if (r.reported && r.reported !== sum(pay)) w.push(`엑셀 월급여 신고(${won(r.reported)})와 항목 합계(${won(sum(pay))})가 달라요.`);
    }
    slips.push({
      employeeKey: `${r.name}|${r.birth6}`, name: r.name, birth6: r.birth6, type: r.type, role: r.role, joinDate: r.joinDate,
      pay, ded, gross: sum(pay), dedTotal: sum(ded), net, warnings: w,
    });
  }
  for (const p of pdf) if (!usedPdf.has(p.name)) warnings.push(`세무사 급여대장에 있는 ${p.name} 님이 엑셀 급여대장에 없어요.`);
  for (const d of reportedDiffs) { const s = slips.find((x) => x.employeeKey === d.key); if (s) issues.push(reportedIssue(s, d.reported, d.gross)); }
  if (biz) issues.push(...bizIssues(slips, biz));
  return { period, payDate, status: 'draft', slips, warnings, issues, updatedAt: new Date().toISOString() };
}

export function recalc(s: Slip): Slip {
  const gross = sum(s.pay), dedTotal = sum(s.ded);
  return { ...s, gross, dedTotal, net: gross - dedTotal };
}
