'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function UploadForm({ defaultPeriod }: { defaultPeriod: string }) {
  const router = useRouter();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr(''); setBusy(true);
    const fd = new FormData(e.currentTarget);
    const r = await fetch('/api/admin/import', { method: 'POST', body: fd });
    const j = await r.json().catch(() => ({ error: '서버 오류' }));
    setBusy(false);
    if (!r.ok) { setErr(j.error ?? '오류가 났어요.'); return; }
    router.push(`/admin/payroll/${j.period}`);
  }
  return (
    <form onSubmit={submit} className="card" style={{ maxWidth: 560 }}>
      {err && <div className="err">{err}</div>}
      <label className="field"><span>귀속월</span><input type="month" name="period" defaultValue={defaultPeriod} required /></label>
      <label className="field"><span>지급일 (비우면 PDF에 적힌 날짜)</span><input type="date" name="payDate" /></label>
      <label className="field"><span>① 급여/사업소득 지급대장 엑셀 (원장님 엑셀, 필수)</span><input type="file" name="excel" accept=".xlsx,.xls" required /></label>
      <label className="field"><span>② 세무사 급여대장 PDF (4대보험 직원 공제 내역)</span><input type="file" name="pdf" accept=".pdf" /></label>
      <button className="btn" disabled={busy}>{busy ? '읽는 중…' : '올리고 내용 확인하기'}</button>
    </form>
  );
}
