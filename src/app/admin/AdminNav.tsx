import Link from 'next/link';
import { logout } from '@/app/actions/auth';

export default function AdminNav() {
  return (
    <nav className="nav noprint">
      <Link href="/admin"><img src="/logo.png" alt="규장각" /></Link>
      <Link href="/admin">월별 명세서</Link>
      <Link href="/admin/draft">급여 정리</Link>
      <Link href="/admin/upload">자료 올리기</Link>
      <Link href="/admin/parttime">알바 근무</Link>
      <Link href="/admin/contracts">전자계약서</Link>
      <Link href="/admin/employees">직원·계약서</Link>
      <Link href="/admin/settings">설정</Link>
      <span className="sp" />
      <form action={logout}><button className="btn sm ghost">로그아웃</button></form>
    </nav>
  );
}
