import Link from 'next/link';
import { logout } from '@/app/actions/auth';

export default function AdminNav({ role }: { role: 'admin' | 'manager' }) {
  return (
    <nav className="nav noprint">
      <Link href={role === 'admin' ? '/admin' : '/admin/parttime'}><img src="/logo.png" alt="규장각" /></Link>
      {role === 'admin' ? <>
        <Link href="/admin">월별 명세서</Link>
        <Link href="/admin/draft">급여 정리</Link>
        <Link href="/admin/upload">자료 올리기</Link>
        <Link href="/admin/parttime">파트타이머 조교 근무</Link>
        <Link href="/admin/contracts">전자계약서</Link>
        <Link href="/admin/employees">직원·계약서</Link>
        <Link href="/admin/settings">설정</Link>
      </> : <>
        <Link href="/admin/parttime">파트타이머 조교 근무·급여</Link>
        <Link href="/admin/contracts">파트타이머 조교 계약서</Link>
        <Link href="/admin/account">내 비밀번호</Link>
      </>}
      <span className="sp" />
      {role === 'manager' && <span className="muted" style={{ fontSize: 13 }}>실장 계정</span>}
      <form action={logout}><button className="btn sm ghost">로그아웃</button></form>
    </nav>
  );
}
