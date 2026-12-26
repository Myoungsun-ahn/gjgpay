'use server';
import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';
import { requireAdmin, requireStaff } from '@/lib/auth';
import { getEmployees, getPayroll, payDateOf, saveEmployees, savePayroll, INITIAL_PASSWORD } from '@/lib/data';
import { canManage, CHECK_KINDS, getSheet, isPartTime, payFor, saveSheet } from '@/lib/parttime';
import { recalc } from '@/lib/build';
import { applyEntry, checkEntry, hoursText, periodLabel, won, type EntryInput } from '@/lib/timesheet';
import type { Employee, Payroll, Slip } from '@/lib/types';

export type AdminResult = { ok?: true; error?: string; message?: string };
const done = (period: string) => { revalidatePath('/admin/parttime'); revalidatePath(`/admin/parttime?p=${period}`); };

/** 원장님은 누구든, 실장님은 파트타이머 조교만 */
async function emp(id: string) {
  const ss = await requireStaff();
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === id);
  if (!e || !canManage(ss.role, e)) throw new Error('직원을 찾지 못했어요.');
  return { emps, e, role: ss.role };
}

export async function adminSaveEntry(empId: string, period: string, x: EntryInput): Promise<AdminResult> {
  await requireStaff();
  try {
    await emp(empId);
    const err = checkEntry(period, x);
    if (err) return { error: err };
    const s = await getSheet(period, empId);
    s.entries = applyEntry(s.entries, x);
    await saveSheet(s); done(period);
    return { ok: true };
  } catch (e) { return { error: e instanceof Error ? e.message : '저장하지 못했어요.' }; }
}

export async function adminDeleteEntry(empId: string, period: string, id: string): Promise<AdminResult> {
  try { await emp(empId); } catch (e) { return { error: e instanceof Error ? e.message : '권한이 없어요.' }; }
  const s = await getSheet(period, empId);
  s.entries = s.entries.filter((e) => e.id !== id);
  await saveSheet(s); done(period);
  return { ok: true };
}

export async function setSheetStatus(empId: string, period: string, action: 'approve' | 'return' | 'reopen', memo = ''): Promise<AdminResult> {
  let who: { e: Employee; role: string };
  try { who = await emp(empId); } catch (e) { return { error: e instanceof Error ? e.message : '권한이 없어요.' }; }
  const s = await getSheet(period, empId);
  const now = new Date().toISOString();
  if (action === 'approve') {
    if (!s.entries.length) return { error: '기록이 없어요.' };
    if (!(await payFor(who.e, period, s)).wage.wage) return { error: '시급이 없어요. 계약서를 만들거나 시급을 직접 넣어 주세요.' };
    s.status = 'approved'; s.approvedAt = now; s.returnMemo = undefined;
  } else if (action === 'return') {
    s.status = 'draft'; s.returnMemo = memo.slice(0, 300) || `${who.role === 'manager' ? '실장님' : '원장님'}이 다시 확인해 달라고 하셨어요.`; s.returnedAt = now; s.approvedAt = undefined;
  } else {
    s.status = 'submitted'; s.approvedAt = undefined;
  }
  await saveSheet(s); done(period);
  return { ok: true };
}

export async function setWage(fd: FormData) {
  const { emps, e } = await emp(String(fd.get('id')));
  const w = Number(String(fd.get('wage') ?? '').replace(/[^\d]/g, ''));
  e.hourlyWage = w > 0 ? w : undefined;
  await saveEmployees(emps); revalidatePath('/admin/parttime');
}

export async function setPartTime(fd: FormData) {
  await requireAdmin(); // 파트타이머 조교로 표시·빼기는 원장님만
  const { emps, e } = await emp(String(fd.get('id')));
  e.partTime = fd.get('on') === '1';
  await saveEmployees(emps); revalidatePath('/admin/parttime');
}

/** 급여대장에 아직 없는 파트타이머 조교 계정 만들기 */
export async function addPartTimer(fd: FormData): Promise<void> {
  const ss = await requireStaff();
  const name = String(fd.get('name') ?? '').replace(/\s+/g, '').slice(0, 30);
  const birth6 = String(fd.get('birth6') ?? '').trim();
  const wage = Number(String(fd.get('wage') ?? '').replace(/[^\d]/g, ''));
  if (!name || !/^\d{6}$/.test(birth6)) return;
  const emps = await getEmployees();
  const ex = emps.find((x) => x.name === name && x.birth6 === birth6);
  if (ex) {
    if (ss.role === 'manager' && !isPartTime(ex)) return; // 정규 직원은 원장님만
    ex.partTime = true; if (wage) ex.hourlyWage = wage;
  }
  else {
    const same = emps.filter((x) => x.birth6 === birth6).length;
    emps.push({ id: crypto.randomUUID().slice(0, 8), loginId: same ? `${birth6}-${same + 1}` : birth6, name, birth6, type: '근로', role: '조교',
      partTime: true, hourlyWage: wage || undefined, pwHash: await bcrypt.hash(INITIAL_PASSWORD, 10), mustChange: true, active: true,
      contracts: [], createdAt: new Date().toISOString() });
  }
  await saveEmployees(emps); revalidatePath('/admin/parttime');
}

/** 확인 완료된 파트타이머 조교 급여를 그 달 명세서(급여대장)에 넣는다 */
export async function sendToPayroll(period: string): Promise<AdminResult> {
  await requireAdmin();
  const emps = (await getEmployees()).filter((e) => e.active && isPartTime(e));
  const pr: Payroll = (await getPayroll(period)) ?? { period, payDate: payDateOf(period), status: 'draft', slips: [], warnings: [], updatedAt: new Date().toISOString() };
  if (pr.status === 'published') return { error: `${periodLabel(period)} 명세서는 이미 직원에게 공개 중이에요. 명세서 화면에서 공개를 멈춘 뒤 다시 눌러 주세요.` };
  const added: string[] = [], skipped: string[] = [], noBirth: string[] = [];
  for (const e of emps) {
    const { sheet, wage, calc } = await payFor(e, period);
    if (sheet.status !== 'approved' || !wage.wage) continue;
    if (!e.birth6) { noBirth.push(e.name); continue; } // 명세서는 이름+생년월일로 직원과 연결됨
    const key = `${e.name}|${e.birth6}`;
    const idx = pr.slips.findIndex((x) => x.name === e.name && x.birth6 === e.birth6);
    if (idx >= 0 && pr.slips[idx].source !== 'parttime') { skipped.push(e.name); continue; }
    const pay = [{ label: '근무수당', amount: calc.basePay, note: `${hoursText(calc.minutes)} × 시급 ${won(wage.wage)}원` }];
    if (calc.holidayPay) pay.push({ label: '주휴수당', amount: calc.holidayPay, note: '주 15시간 이상 근무한 주' });
    const slip: Slip = recalc({ employeeKey: key, name: e.name, birth6: e.birth6, type: '사업', role: e.role || '조교', joinDate: e.joinDate,
      pay, ded: [{ label: '사업소득세 (3%)', amount: calc.incomeTax }, { label: '지방소득세 (0.3%)', amount: calc.localTax }].filter((d) => d.amount), gross: 0, dedTotal: 0, net: 0, warnings: [], source: 'parttime' });
    if (idx >= 0) pr.slips[idx] = slip; else pr.slips.push(slip);
    sheet.sentAt = new Date().toISOString(); await saveSheet(sheet);
    added.push(e.name);
  }
  const noBirthMsg = noBirth.length ? `${noBirth.join(', ')} 님은 생년월일이 아직 없어서 못 넣었어요. 직원이 계약서 서명 화면에서 주민등록번호를 적으면 넣을 수 있어요.` : '';
  if (!added.length && !skipped.length && noBirthMsg) return { error: noBirthMsg };
  if (!added.length && !skipped.length) return { error: '확인 완료된 파트타이머 조교 근무가 없어요. 먼저 각 근무 기록을 확인해 주세요.' };
  await savePayroll(pr); done(period); revalidatePath('/admin');
  const msg = [added.length ? `${added.length}명(${added.join(', ')})을 ${periodLabel(period)} 명세서에 넣었어요.` : '',
    skipped.length ? `${skipped.join(', ')}은 올리신 급여대장 엑셀에 이미 있어서 건너뛰었어요.` : '', noBirthMsg].filter(Boolean).join(' ');
  return { ok: true, message: msg };
}

/** 파트타이머 조교 급여 계좌 */
export async function setAccount(fd: FormData) {
  const { emps, e } = await emp(String(fd.get('id')));
  const clean = (k: string, n: number) => String(fd.get(k) ?? '').trim().slice(0, n) || undefined;
  e.bank = clean('bank', 20);
  e.account = clean('account', 30)?.replace(/[^\d-]/g, '') || undefined;
  await saveEmployees(emps); revalidatePath('/admin/parttime');
}

/** 범죄경력 조회한 날 기록 (비우면 지움) */
export async function setChecks(fd: FormData) {
  const { emps, e } = await emp(String(fd.get('id')));
  const c: NonNullable<Employee['checks']> = { ...e.checks };
  for (const k of CHECK_KINDS) {
    const v = String(fd.get(k.key) ?? '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) c[k.key] = v; else delete c[k.key];
  }
  e.checks = c;
  await saveEmployees(emps); revalidatePath('/admin/parttime'); revalidatePath('/admin/contracts');
}
