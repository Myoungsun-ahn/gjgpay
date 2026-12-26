import 'server-only';
import { readJSON, writeJSON, listFiles } from './store';
import { getEmployees, getPayroll, listPeriods } from './data';
import { isPartTime, payFor } from './parttime';
import { prevPeriod } from './timesheet';
import { num } from './contractTemplates';
import { cleanText, daysIn, parseKDate, type Draft, type DraftRow } from './draft';
import type { Employee, Slip } from './types';

const draftPath = (period: string) => `data/drafts/${period}.json`;
/** 예전 정리본은 식대를 mealCar(식대/차량) 이름으로 저장했다. 읽을 때 meal 로 옮긴다. */
const migrate = (d: Draft | null): Draft | null => d && { ...d, rows: d.rows.map(({ mealCar, ...r }: DraftRow & { mealCar?: number }) => ({ ...r, meal: r.meal ?? mealCar ?? 0 })) };
export const getDraft = async (period: string) => migrate(await readJSON<Draft | null>(draftPath(period), null));
export const saveDraft = (d: Draft) => writeJSON(draftPath(d.period), { ...d, updatedAt: new Date().toISOString() });
export async function hasDraft(period: string) { return (await listFiles('data/drafts/')).includes(draftPath(period)); }

const blank = (o: Partial<DraftRow> & Pick<DraftRow, 'key' | 'name' | 'birth6' | 'type' | 'role'>): DraftRow =>
  ({ monthly: 0, meal: 0, naesin: 0, special: 0, extras: [], include: true, ...o });

/** 그 달에 시작하는 입사일이면 근무 시작일로 */
function startIn(period: string, joinDate?: string) {
  const d = parseKDate(joinDate);
  return d && d.slice(0, 7) === period ? d : undefined;
}

/** 사이트에서 만든 ①정규직 ②비율제 계약서의 월 금액 */
function contractPay(e: Employee) {
  const f = (e.signRequests ?? []).filter((r) => r.status !== 'cancelled' && r.form && ['regular', 'ratio', 'consignment', 'consignmentFixed'].includes(r.form.template))
    .sort((a, b) => Number(b.status === 'signed') - Number(a.status === 'signed') || b.createdAt.localeCompare(a.createdAt))[0];
  if (!f?.form) return null;
  const v = f.form.values;
  const meal = num(v.meal);
  const type = f.form.template.startsWith('consignment') ? '사업' as const : '근로' as const;
  // 자가운전보조금 항목은 없앴다(2026-12-18). 그 전에 서명한 계약서에 금액이 있으면 계약대로 월급여에는 넣되 식대(비과세)로 치지 않는다.
  const monthly = type === '근로' ? num(v.baseSalary) + num(v.leaveAllowance) + meal + num(v.car)
    : f.form.template === 'consignmentFixed' ? num(v.monthlyFee) : 0; // ⑤ 월 고정 위탁료
  return { type, monthly, meal: type === '근로' ? meal : 0, start: v.startDate };
}

function fromSlip(s: Slip, e?: Employee): DraftRow {
  const key = e?.id ?? `new-${s.birth6}-${s.name}`;
  if (s.type === '근로') {
    const b = s.pay.find((p) => p.label === '기본급') ?? s.pay[0];
    const m = b?.note?.match(/식대(?:·차량)?\s*([\d,]+)원/);
    return blank({ key, empId: e?.id, name: s.name, birth6: s.birth6, type: '근로', role: s.role, joinDate: cleanText(s.joinDate), monthly: b?.amount ?? 0, meal: m ? Number(m[1].replace(/,/g, '')) : 0 });
  }
  const b = s.pay.find((p) => /기본급/.test(p.label)) ?? s.pay[0];
  return blank({ key, empId: e?.id, name: s.name, birth6: s.birth6, type: '사업', role: s.role, joinDate: cleanText(s.joinDate), monthly: b?.amount ?? 0 });
}

/** 처음 여는 달: 지난달 정리본 → 가장 최근 명세서 → 직원 목록·계약서 순서로 채운다. 수당은 매달 0에서 시작. */
export async function seedDraft(period: string): Promise<Draft> {
  const emps = await getEmployees();
  const byKey = (name: string, birth6: string) => emps.find((e) => e.name === name && e.birth6 === birth6);
  let rows: DraftRow[] = [];
  let seededFrom = '';
  const prev = await getDraft(prevPeriod(period));
  if (prev) {
    seededFrom = `${prev.period} 정리본`;
    const prevLast = `${prev.period}-${String(daysIn(prev.period)).padStart(2, '0')}`;
    rows = prev.rows.map((r) => {
      const left = !!r.end && r.end < prevLast; // 지난달 중간에 퇴사
      return { ...r, start: undefined, end: undefined, naesin: 0, special: 0, extras: [], memo: undefined, include: r.include && !left && !!(byKey(r.name, r.birth6)?.active ?? true) };
    });
  } else {
    const periods = (await listPeriods()).filter((p) => p < period);
    const pr = periods.length ? await getPayroll(periods[0]) : null;
    if (pr) {
      seededFrom = `${pr.period} 명세서`;
      rows = pr.slips.map((s) => fromSlip(s, byKey(s.name, s.birth6)));
    }
  }
  for (const e of emps) {
    if (!e.birth6) continue; // 생년월일을 아직 모르는 직원 (서명 전): 명세서와 연결할 수 없어 뺌
    if (!e.active || rows.some((r) => r.name === e.name && r.birth6 === e.birth6)) continue;
    const c = contractPay(e);
    rows.push(blank({ key: e.id, empId: e.id, name: e.name, birth6: e.birth6, type: c?.type ?? e.type, role: e.role || (isPartTime(e) ? '파트조교' : '강사'),
      joinDate: e.joinDate, monthly: c?.monthly ?? 0, meal: c?.meal ?? 0, start: c?.start && c.start.slice(0, 7) === period ? c.start : undefined }));
  }
  for (const r of rows) {
    const e = byKey(r.name, r.birth6);
    if (e) { r.empId = e.id; r.key = e.id; }
    if (!r.start) r.start = startIn(period, r.joinDate);
    if (e && isPartTime(e)) r.from = 'parttime';
  }
  // 근로 → 사업, 원래 순서 유지
  rows.sort((a, b) => Number(a.type === '사업') - Number(b.type === '사업'));
  return { period, rows, seededFrom };
}

/** 파트타이머 조교는 근무 기록에서 계산한 금액을 매번 새로 가져온다 */
export async function refreshPartTime(d: Draft) {
  const emps = await getEmployees();
  for (const r of d.rows) {
    if (r.from !== 'parttime') continue;
    const e = emps.find((x) => x.id === r.empId);
    if (!e) continue;
    const { calc, wage, sheet } = await payFor(e, d.period);
    if (sheet.entries.length && wage.wage) { r.monthly = calc.gross; r.meal = 0; }
  }
  return d;
}
