import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { LoginForm } from '@/components/Forms';

export default async function Home() {
  const s = await getSession();
  if (s?.role === 'admin') redirect('/admin');
  if (s?.role === 'employee') redirect(s.mustChange ? '/password' : '/me');
  return (
    <main className="wrap login-brown">
      <div className="hero-login">
        <img src="/logo-white.png" alt="규장각" />
        <p>급여명세서 조회</p>
      </div>
      <LoginForm />
    </main>
  );
}
