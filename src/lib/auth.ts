import 'server-only';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export type Session = { role: 'admin' } | { role: 'employee'; id: string; mustChange: boolean };

const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s && process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET is not set');
  return new TextEncoder().encode(s ?? 'dev-secret-dev-secret-dev-secret-123');
};
const COOKIE = 'gjg_session';

export async function setSession(s: Session) {
  const token = await new SignJWT(s as Record<string, unknown>).setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt().setExpirationTime(s.role === 'admin' ? '12h' : '7d').sign(secret());
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: s.role === 'admin' ? 43200 : 604800 });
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
