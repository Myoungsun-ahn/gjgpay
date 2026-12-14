import 'server-only';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getSettings } from './settings';

/** admin = 원장님, manager = 실장님 (파트타이머 조교만 관리), employee = 직원 본인 */
export type Session = { role: 'admin' } | { role: 'manager' } | { role: 'employee'; id: string; mustChange: boolean };
export type StaffSession = { role: 'admin' } | { role: 'manager' };

const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s && process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET is not set');
  return new TextEncoder().encode(s ?? 'dev-secret-dev-secret-dev-secret-123');
};
const COOKIE = 'gjg_session';

export async function setSession(s: Session) {
  const token = await new SignJWT(s as Record<string, unknown>).setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt().setExpirationTime(s.role === 'employee' ? '7d' : '12h').sign(secret());
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: s.role === 'employee' ? 604800 : 43200 });
}
export async function clearSession() { (await cookies()).delete(COOKIE); }

export async function getSession(): Promise<Session | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  try { return (await jwtVerify(t, secret())).payload as unknown as Session; } catch { return null; }
}
export async function requireAdmin() {
  const s = await getSession();
  if (!s || s.role !== 'admin') redirect('/');
  return s;
}
export async function requireEmployee() {
  const s = await getSession();
  if (!s || s.role !== 'employee') redirect('/');
  return s;
}
/** 원장님 또는 실장님. 실장님은 파트타이머 조교 관련 화면만 쓸 수 있어요. */
export async function getStaff(): Promise<(StaffSession & { mustChange?: boolean }) | null> {
  const s = await getSession();
  if (s?.role === 'admin') return s;
  if (s?.role !== 'manager') return null;
  // 원장님이 실장 계정을 끄거나 지우면 바로 막혀요
  const m = (await getSettings()).manager;
  // 원장님이 정한 비밀번호를 그대로 써요 (첫 로그인 때 바꾸라고 하지 않음, 원장님 결정)
  return m?.active ? { role: 'manager', mustChange: false } : null;
}
export async function requireStaff(): Promise<StaffSession> {
  const s = await getStaff();
  if (!s) redirect('/');
  return s;
}
/** 실장님이 임시 비밀번호를 아직 안 바꿨으면 비밀번호 화면으로 */
export async function requireStaffReady(): Promise<StaffSession> {
  const s = await getStaff();
  if (!s) redirect('/');
  if (s.mustChange) redirect('/admin/account');
  return s;
}
