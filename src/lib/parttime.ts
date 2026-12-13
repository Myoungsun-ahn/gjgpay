import 'server-only';
import { readJSON, writeJSON } from './store';
import type { Employee } from './types';
import { calcPay, daysInMonth, prevPeriod, type Timesheet } from './timesheet';
import { parseSchedule, type ScheduleRow } from './contractTemplates';

const sheetPath = (period: string, empId: string) => `data/timesheets/${period}/${empId}.json`;

export async function getSheet(period: string, empId: string): Promise<Timesheet> {
  const s = await readJSON<Timesheet | null>(sheetPath(period, empId), null);
  return s ?? { empId, period, entries: [], status: 'draft' };
}
export const saveSheet = (s: Timesheet) => writeJSON(sheetPath(s.period, s.empId), { ...s, updatedAt: new Date().toISOString() });

export type WageInfo = {
  wage: number | null;
  source: 'contract' | 'manual' | null;
  contractName?: string;
  contractSigned?: boolean;
  schedule: ScheduleRow[];
};

/** ③ 시간제 조교 계약서(사이트에서 만든 것)가 있는지 */
const assistantForms = (e: Employee) => (e.signRequests ?? []).filter((r) => r.status !== 'cancelled' && r.form?.template === 'assistant');

export const isPartTime = (e: Employee) => e.partTime === true || (e.partTime !== false && assistantForms(e).length > 0);

/** 원장님은 모든 직원, 실장님은 알바(조교)만 다룰 수 있어요. */
export const canManage = (role: 'admin' | 'manager' | 'employee' | undefined, e: Employee) => role === 'admin' || (role === 'manager' && isPartTime(e));

/** 범죄경력 조회: 채용 전 + 1년마다 다시 (원장님 규칙) */
export const CHECK_KINDS = [
  { key: 'sexOffense', label: '성범죄 경력' },
  { key: 'childAbuse', label: '아동학대 범죄전력' },
] as const;
export type CheckKey = (typeof CHECK_KINDS)[number]['key'];
/** 이 시각 전에 등록된 알바는 원장님이 이미 조회를 마쳤어요 (원장님 확인, 2026-12-13). 알림은 새로 등록하는 직원에게만. */
export const CHECK_REQUIRED_FROM = '2026-12-13T08:20:00Z';
export const checkExempt = (e: Employee) => !e.createdAt || e.createdAt < CHECK_REQUIRED_FROM;

export function checkState(e: Employee, today: string) {
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  const exempt = checkExempt(e);
  return CHECK_KINDS.map((k) => {
    const date = e.checks?.[k.key];
    const status: 'missing' | 'expired' | 'ok' = exempt ? 'ok' : !date ? 'missing' : date <= yearAgo ? 'expired' : 'ok';
    return { ...k, date, status };
  });
}

/** 그 달에 적용할 시급: 서명된 조교 계약서 → 서명 기다리는 계약서 → 원장님이 직접 넣은 시급 */
export function wageFor(e: Employee, period: string): WageInfo {
  const start = `${period}-01`, end = `${period}-${String(daysInMonth(period)).padStart(2, '0')}`;
  const forms = assistantForms(e)
    .filter((r) => { const v = r.form!.values; return (!v.startDate || v.startDate <= end) && (!v.endDate || v.endDate >= start); })
    .sort((a, b) => Number(b.status === 'signed') - Number(a.status === 'signed') || b.createdAt.localeCompare(a.createdAt));
  const f = forms[0];
  const wage = f ? Number(String(f.form!.values.hourlyWage ?? '').replace(/[^\d]/g, '')) : 0;
  if (f && wage > 0) return { wage, source: 'contract', contractName: f.form!.title || f.name, contractSigned: f.status === 'signed', schedule: parseSchedule(f.form!.values.schedule) };
  if (e.hourlyWage) return { wage: e.hourlyWage, source: 'manual', schedule: [] };
  return { wage: null, source: null, schedule: [] };
}

/** 지난달 기록까지 읽어 주휴수당을 정확히 계산 */
export async function payFor(e: Employee, period: string, sheet?: Timesheet) {
  const s = sheet ?? await getSheet(period, e.id);
  const w = wageFor(e, period);
  const prev = await getSheet(prevPeriod(period), e.id);
  const calc = calcPay(period, s.entries, w.wage ?? 0, prev.entries);
  return { sheet: s, wage: w, calc };
}
