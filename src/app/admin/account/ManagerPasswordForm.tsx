'use client';
import { useActionState } from 'react';
import Link from 'next/link';
import { changeManagerPassword, type FormState } from '@/app/actions/auth';

export default function ManagerPasswordForm({ first }: { first: boolean }) {
  const [st, act, pending] = useActionState<FormState, FormData>(changeManagerPassword, undefined);
  return (
    <form action={act} className="card">
      {first && !st?.ok && <div className="okmsg">원장님이 정해 준 임시 비밀번호예요. 본인만 아는 비밀번호로 바꿔 주세요.</div>}
      {st?.error && <div className="err">{st.error}</div>}
      {st?.ok && <div className="okmsg">{st.ok} <Link href="/admin/parttime">파트타이머 조교 근무로 가기 →</Link></div>}
      <label className="field"><span>지금 비밀번호</span><input name="cur" type="password" autoComplete="current-password" required /></label>
      <label className="field"><span>새 비밀번호 (8자 이상)</span><input name="pw" type="password" autoComplete="new-password" minLength={8} required /></label>
      <label className="field"><span>새 비밀번호 확인</span><input name="pw2" type="password" autoComplete="new-password" minLength={8} required /></label>
      <button className="btn" style={{ width: '100%' }} disabled={pending}>{pending ? '저장 중…' : '비밀번호 바꾸기'}</button>
    </form>
  );
}
