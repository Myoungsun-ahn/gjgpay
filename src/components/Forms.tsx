'use client';
import { useActionState } from 'react';
import { login, changePassword, type FormState } from '@/app/actions/auth';

export function LoginForm({ next }: { next?: string }) {
  const [st, act, pending] = useActionState<FormState, FormData>(login, undefined);
  return (
    <form action={act} className="card">
      {st?.error && <div className="err">{st.error}</div>}
      {next && <input type="hidden" name="next" value={next} />}
      {next && <div className="okmsg">근로계약서 서명을 위해 로그인해 주세요.</div>}
      <label className="field"><span>아이디 (생년월일 6자리)</span><input name="id" inputMode="text" autoComplete="username" placeholder="예: 900101" required /></label>
      <label className="field"><span>비밀번호</span><input name="pw" type="password" autoComplete="current-password" required /></label>
      <button className="btn" style={{ width: '100%' }} disabled={pending}>{pending ? '확인 중…' : '로그인'}</button>
      <p className="muted" style={{ marginTop: 12 }}>처음 로그인하시면 비밀번호를 새로 정하게 돼요. 비밀번호를 잊으셨으면 원장님께 초기화를 요청해 주세요.</p>
    </form>
  );
}

export function PasswordForm({ first, next }: { first: boolean; next?: string }) {
  const [st, act, pending] = useActionState<FormState, FormData>(changePassword, undefined);
  return (
    <form action={act} className="card">
      {next && <input type="hidden" name="next" value={next} />}
      {first && <div className="okmsg">처음 로그인하셨어요. 본인만 아는 새 비밀번호로 바꿔 주세요.</div>}
      {st?.error && <div className="err">{st.error}</div>}
      <label className="field"><span>지금 비밀번호</span><input name="cur" type="password" autoComplete="current-password" required /></label>
      <label className="field"><span>새 비밀번호 (6자 이상)</span><input name="pw" type="password" autoComplete="new-password" minLength={6} required /></label>
      <label className="field"><span>새 비밀번호 확인</span><input name="pw2" type="password" autoComplete="new-password" minLength={6} required /></label>
      <button className="btn" style={{ width: '100%' }} disabled={pending}>{pending ? '저장 중…' : '비밀번호 바꾸기'}</button>
    </form>
  );
}

export function PrintButton({ label = 'PDF로 저장 / 인쇄' }: { label?: string }) {
  return <button type="button" className="btn sm ghost" onClick={() => window.print()}>{label}</button>;
}
