import 'server-only';
import bcrypt from 'bcryptjs';
import { readJSON, writeJSON, listFiles } from './store';
import type { Employee, Payroll, Slip } from './types';
import { normRole } from './role';

export const INITIAL_PASSWORD = '1234567';

/** 근로기준법 제42조: 근로계약서·임금대장 등 3년 보존. 퇴사일부터 3년이 지나야 삭제 버튼이 켜져요 (원장님 결정). */
export const KEEP_YEARS = 3;
export const deletableFrom = (resignedAt: string) => `${Number(resignedAt.slice(0, 4)) + KEEP_YEARS}${resignedAt.slice(4, 10)}`;
export const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
export const canDelete = (e: { resignedAt?: string; active: boolean }) => !e.active && !!e.resignedAt && kstToday() >= deletableFrom(e.resignedAt);
const EMP = 'data/employees.json';
const payrollPath = (period: string) => `data/payroll/${period}.json`;

export const getEmployees = async () => (await readJSON<Employee[]>(EMP, [])).map((e) => (e.role === '파트강사' ? { ...e, role: normRole(e.role) } : e));
export const saveEmployees = (e: Employee[]) => writeJSON(EMP, e);
// 급여는 항상 귀속월의 다음 달 10일에 지급 (원장님 규칙)
export function payDateOf(period: string) {
  const [y, m] = period.split('-').map(Number);
  const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
  return `${ny}-${String(nm).padStart(2, '0')}-10`;
}
export const getPayroll = async (period: string) => {
  const pr = await readJSON<Payroll | null>(payrollPath(period), null);
  if (pr) { pr.payDate = payDateOf(pr.period || period); for (const sl of pr.slips ?? []) sl.role = normRole(sl.role); }
  return pr;
};
export const savePayroll = (p: Payroll) => writeJSON(payrollPath(p.period), { ...p, updatedAt: new Date().toISOString() });

export async function listPeriods(): Promise<string[]> {
  const files = await listFiles('data/payroll/');
  return files.map((f) => f.split('/').pop()!.replace('.json', '')).filter((p) => /^\d{4}-\d{2}$/.test(p)).sort().reverse();
}

/** Creates accounts for anyone on the payroll who doesn't have one yet. */
export async function ensureEmployees(slips: Slip[]) {
  const emps = await getEmployees();
  const hash = await bcrypt.hash(INITIAL_PASSWORD, 10);
  let changed = false;
  for (const s of slips) {
    const ex = emps.find((e) => e.name === s.name && e.birth6 === s.birth6);
    if (ex) {
      if (ex.role !== s.role || ex.type !== s.type) { ex.role = s.role; ex.type = s.type; changed = true; }
      continue;
    }
    const same = emps.filter((e) => e.birth6 === s.birth6).length;
    emps.push({
      id: crypto.randomUUID().slice(0, 8), loginId: same ? `${s.birth6}-${same + 1}` : s.birth6, name: s.name, birth6: s.birth6,
      type: s.type, role: s.role, joinDate: s.joinDate, pwHash: hash, mustChange: true, active: true, contracts: [], createdAt: new Date().toISOString(),
    });
    changed = true;
  }
  if (changed) await saveEmployees(emps);
  return emps;
}

export async function slipsFor(emp: Employee) {
  const periods = await listPeriods();
  const out: { period: string; payDate: string; slip: Slip }[] = [];
  for (const p of periods) {
    const pr = await getPayroll(p);
    if (!pr || pr.status !== 'published') continue;
    const s = pr.slips.find((x) => x.name === emp.name && x.birth6 === emp.birth6);
    if (s) out.push({ period: p, payDate: pr.payDate, slip: s });
  }
  return out;
}
