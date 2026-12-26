'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** 서명 전에 직원이 직접 입력: 주소·연락처·이메일·주민등록번호 (급여 계좌가 들어가는 계약서는 계좌도) */
export default function InfoForm({ id, name, initial, hasRrn, askBank }: { id: string; name: string; initial: { address: string; phone: string; email: string; bank: string; account: string }; hasRrn: boolean; askBank: boolean }) {
  const router = useRouter();
  const [v, setV] = useState({ ...initial, rrn: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((o) => ({ ...o, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr('');
    const r = await fetch(`/api/sign/${id}/info`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(v) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setBusy(false); setErr(j.error ?? '저장하지 못했어요. 다시 해 주세요.'); return; }
    if (j.suggestion && !confirm(`이메일이 ${j.suggestion} 아닌가요? 맞게 적었으면 확인을 눌러 주세요.`)) { setBusy(false); return; }
    router.refresh();
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2 style={{ margin: '0 0 4px', fontSize: 18 }}>{name} 선생님, 서명 전에 내 정보를 적어 주세요</h2>
      <p className="muted sm" style={{ margin: '0 0 12px' }}>적은 내용이 계약서에 들어가요. 저장하면 계약서를 보여 드리고 서명할 수 있어요.</p>
      <label className="field"><span>주소</span><input value={v.address} onChange={set('address')} placeholder="예: 수원시 팔달구 ○○로 12, 101동 202호" required autoComplete="street-address" /></label>
      <label className="field"><span>연락처</span><input value={v.phone} onChange={set('phone')} placeholder="010-1234-5678" inputMode="tel" required autoComplete="tel" /></label>
      <label className="field"><span>이메일 (서명이 끝난 계약서를 받을 주소)</span><input value={v.email} onChange={set('email')} type="email" placeholder="name@example.com" required autoComplete="email" /></label>
      {askBank && <>
        <label className="field"><span>급여 받을 은행</span><input value={v.bank} onChange={set('bank')} placeholder="예: 국민은행" required maxLength={20} /></label>
        <label className="field"><span>계좌번호 (본인 명의)</span><input value={v.account} onChange={set('account')} placeholder="숫자와 - 만" inputMode="numeric" required autoComplete="off" maxLength={30} /></label>
      </>}
      <label className="field"><span>주민등록번호{hasRrn ? ' (이미 받았어요. 바꿀 때만 적어 주세요)' : ''}</span>
        <input value={v.rrn} onChange={set('rrn')} placeholder="900315-1234567" inputMode="numeric" required={!hasRrn} autoComplete="off" maxLength={14} /></label>
      <p className="muted sm" style={{ margin: '0 0 12px' }}>주민등록번호는 소득세법에 따른 급여 신고와 원천징수(지급명세서 제출)에 쓰여요. 암호화해서 보관하고, 학원 관리자만 볼 수 있어요.</p>
      {err && <div className="err" style={{ marginBottom: 8 }}>{err}</div>}
      <button className="btn" style={{ width: '100%' }} disabled={busy}>{busy ? '계약서에 넣는 중…' : '저장하고 계약서 보기'}</button>
    </form>
  );
}
