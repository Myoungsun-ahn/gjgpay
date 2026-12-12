import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { LoginForm } from '@/components/Forms';

export default async function Home({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next: rawNext } = await searchParams;
  const next = /^\/sign\/[A-Za-z0-9]{8,40}$/.test(rawNext ?? '') ? rawNext : undefined;
  const s = await getSession();
  if (s?.role === 'admin') redirect('/admin');
  if (s?.role === 'employee') redirect(s.mustChange ? '/password' : (next ?? '/me'));
  return (
    <main className="wrap login-brown">
      <div className="hero-login">
        <img src="/logo-white.png" alt="규장각" />
        <p>급여명세서 조회</p>
      </div>
      <LoginForm next={next} />
    </main>
  );
}
