import Link from 'next/link';
import { requireEmployee } from '@/lib/auth';
import { PasswordForm } from '@/components/Forms';

export default async function PasswordPage() {
  const s = await requireEmployee();
  return (
    <main className="wrap">
      <div className="topbar"><img className="logo" src="/logo.png" alt="규장각" />{!s.mustChange && <Link href="/me">← 명세서로</Link>}</div>
      <h1 className="page">비밀번호 바꾸기</h1>
      <PasswordForm first={s.mustChange} />
    </main>
  );
}
