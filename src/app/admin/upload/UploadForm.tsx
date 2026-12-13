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
      
      <label className="field"><span>① 급여/사업소득 지급대장 엑셀 (원장님 엑셀)</span><input type="file" name="excel" accept=".xlsx,.xls" /></label>
      <p className="muted" style={{ marginTop: -4 }}>비워 두면 <a href="/admin/draft">급여 정리</a>에서 저장한 이 달 정리본을 그대로 써요.</p>
      <label className="field"><span>② 세무사 급여대장 PDF (4대보험 직원)</span><input type="file" name="pdf" accept=".pdf" /></label>
      <label className="field"><span>③ 세무사 사업소득지급대장 PDF (3.3% 강사)</span><input type="file" name="pdf" accept=".pdf" /></label>
      <label className="field"><span>④ 급여 이체 내역 (은행 엑셀/CSV, 실제 보낸 금액과 대조)</span><input type="file" name="transfer" accept=".xlsx,.xls,.csv" /></label>
      <p className="muted" style={{ marginTop: -4 }}>PDF는 어느 칸에 올려도 종류를 알아서 구분해요. 이체 내역은 나중에 명세서 화면에서 올려도 돼요.</p>
      <button className="btn" disabled={busy}>{busy ? '읽는 중…' : '올리고 내용 확인하기'}</button>
    </form>
  );
}
