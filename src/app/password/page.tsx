import Link from 'next/link';
import { requireEmployee } from '@/lib/auth';
import { PasswordForm } from '@/components/Forms';

export default async function PasswordPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const s = await requireEmployee();
  const { next: n } = await searchParams;
  const next = /^\/sign\/[A-Za-z0-9]{8,40}$/.test(n ?? '') ? n : undefined;
  return (
    <main className="wrap">
      <div className="topbar"><img className="logo" src="/logo.png" alt="규장각" />{!s.mustChange && <Link href="/me">← 명세서로</Link>}</div>
      <h1 className="page">비밀번호 바꾸기</h1>
      <PasswordForm first={s.mustChange} next={next} />
    </main>
  );
}
