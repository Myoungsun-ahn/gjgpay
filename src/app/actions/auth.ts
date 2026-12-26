'use server';
import bcrypt from 'bcryptjs';
import { redirect } from 'next/navigation';
import { clearSession, getSession, setSession } from '@/lib/auth';
import { getEmployees, saveEmployees, INITIAL_PASSWORD } from '@/lib/data';
import { isPartTime } from '@/lib/parttime';
import { getSettings, saveSettings } from '@/lib/settings';

const safeNext = (v: FormDataEntryValue | null) => { const n = String(v ?? ''); return /^\/sign\/[A-Za-z0-9]{8,40}$/.test(n) ? n : ''; };

export type FormState = { error?: string; ok?: string } | undefined;

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get('id') ?? '').normalize('NFC').trim();
  const pw = String(fd.get('pw') ?? '');
  if (!id || !pw) return { error: '아이디와 비밀번호를 입력해 주세요.' };
  const adminId = process.env.ADMIN_ID ?? 'admin';
  const adminPw = process.env.ADMIN_PASSWORD;
  if (id === adminId) {
    if (adminPw && pw === adminPw) { await setSession({ role: 'admin' }); redirect('/admin'); }
    return { error: '아이디 또는 비밀번호가 맞지 않아요.' };
  }
  const mgr = (await getSettings()).manager;
  if (mgr && id === mgr.loginId) {
    if (mgr.active && (await bcrypt.compare(pw, mgr.pwHash))) { await setSession({ role: 'manager' }); redirect('/admin/parttime'); }
    return { error: '아이디 또는 비밀번호가 맞지 않아요.' };
  }
  const emp = (await getEmployees()).find((e) => e.loginId === id && e.active);
  if (!emp || !(await bcrypt.compare(pw, emp.pwHash))) return { error: '아이디 또는 비밀번호가 맞지 않아요.' };
  await setSession({ role: 'employee', id: emp.id, mustChange: emp.mustChange });
  const next = safeNext(fd.get('next'));
  const pend = (emp.signRequests ?? []).find((r) => r.status === 'pending');
  const home = next || (pend ? `/sign/${pend.id}` : isPartTime(emp) ? '/me/work' : '/me');
  redirect(emp.mustChange ? `/password?next=${home}` : home);
}

export async function logout() { await clearSession(); redirect('/'); }

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const s = await getSession();
  if (!s || s.role !== 'employee') redirect('/');
  const cur = String(fd.get('cur') ?? ''), pw = String(fd.get('pw') ?? ''), pw2 = String(fd.get('pw2') ?? '');
  const emps = await getEmployees();
  const emp = emps.find((e) => e.id === s.id);
  if (!emp) redirect('/');
  if (!(await bcrypt.compare(cur, emp.pwHash))) return { error: '지금 비밀번호가 맞지 않아요.' };
  if (pw.length < 6) return { error: '새 비밀번호는 6자 이상으로 해 주세요.' };
  if (pw !== pw2) return { error: '새 비밀번호 두 개가 서로 달라요.' };
  if (pw === cur) return { error: '지금과 다른 비밀번호로 정해 주세요.' };
  if (pw === INITIAL_PASSWORD || pw === emp.birth6) return { error: '처음 비밀번호나 생년월일은 쓸 수 없어요.' };
  emp.pwHash = await bcrypt.hash(pw, 10);
  emp.mustChange = false;
  emp.firstPw = undefined;
  await saveEmployees(emps);
  await setSession({ role: 'employee', id: emp.id, mustChange: false });
  const pend = (emp.signRequests ?? []).find((r) => r.status === 'pending');
  redirect(safeNext(fd.get('next')) || (pend ? `/sign/${pend.id}` : '/me?changed=1'));
}

/** 실장님 본인 비밀번호 바꾸기 */
export async function changeManagerPassword(_: FormState, fd: FormData): Promise<FormState> {
  const s = await getSession();
  if (s?.role !== 'manager') redirect('/');
  const cur = String(fd.get('cur') ?? ''), pw = String(fd.get('pw') ?? ''), pw2 = String(fd.get('pw2') ?? '');
  const set = await getSettings();
  const m = set.manager;
  if (!m || !m.active) redirect('/');
  if (!(await bcrypt.compare(cur, m.pwHash))) return { error: '지금 비밀번호가 맞지 않아요.' };
  if (pw.length < 8) return { error: '새 비밀번호는 8자 이상으로 해 주세요.' };
  if (pw !== pw2) return { error: '새 비밀번호 두 개가 서로 달라요.' };
  if (pw === cur) return { error: '지금과 다른 비밀번호로 정해 주세요.' };
  set.manager = { ...m, pwHash: await bcrypt.hash(pw, 10), mustChange: false, updatedAt: new Date().toISOString() };
  await saveSettings(set);
  return { ok: '비밀번호를 바꿨어요.' };
}
