'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Issue, Payroll } from '@/lib/types';

const W = (n: number) => n.toLocaleString('ko-KR');

function IssueCard({ period, is, locked }: { period: string; is: Issue; locked: boolean }) {
  const router = useRouter();
  const [choice, setChoice] = useState(is.choice ?? '');
  const [label, setLabel] = useState(is.label ?? is.defaultLabel ?? '');
  const [memo, setMemo] = useState(is.memo ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const adds = is.options.find((o) => o.key === choice)?.adds;
  async function send(c: string | null) {
    setBusy(true); setErr('');
    const r = await fetch(`/api/admin/payroll/${period}/resolve`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: is.id, choice: c, label, memo }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setErr(j.error ?? '저장하지 못했어요.'); return; }
    router.refresh();
  }
  if (is.resolvedAt) {
    const opt = is.options.find((o) => o.key === is.choice);
    return (
      <div className="issue done">
        <div><b>{is.name}</b> · {is.title} <span className="badge ok">정리됨</span></div>
        <div className="muted">{opt?.label}{is.label ? ` (항목 이름: ${is.label})` : ''}{is.memo ? ` · 메모: ${is.memo}` : ''}</div>
        <button className="btn sm ghost" disabled={busy || locked} onClick={() => send(null)}>다시 고르기</button>
      </div>
    );
  }
  return (
    <div className="issue">
      <div><b>{is.name}</b> · {is.title}</div>
      <div className="muted" style={{ margin: '4px 0 8px' }}>{is.detail}</div>
      <div style={{ fontSize: 14, marginBottom: 6 }}>어떻게 처리할까요?</div>
      {is.options.map((o) => (
        <label key={o.key} className="opt"><input type="radio" name={is.id} checked={choice === o.key} onChange={() => setChoice(o.key)} /> <span>{o.label}</span></label>
      ))}
      {adds && (
        <label className="opt"><span style={{ minWidth: 90 }}>{adds === 'pay' ? '지급' : '공제'} 항목 이름</span>
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="예: 10월분 미신고분" /></label>
      )}
      <label className="opt"><span style={{ minWidth: 90 }}>메모 (선택)</span><input value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="예: 12월에 추가 이체 예정" /></label>
      {err && <div className="err">{err}</div>}
      <button className="btn sm" disabled={busy || !choice || locked} onClick={() => send(choice)}>{busy ? '저장 중…' : '이렇게 처리'}</button>
      {is.diff !== undefined && is.diff !== 0 && <span className="muted" style={{ marginLeft: 8 }}>차이 {is.diff > 0 ? '+' : ''}{W(is.diff)}원</span>}
    </div>
  );
}

export default function Issues({ pr, dirty }: { pr: Payroll; dirty: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const issues = pr.issues ?? [];
  const open = issues.filter((i) => !i.resolvedAt);
  const done = issues.filter((i) => i.resolvedAt);
  const [showDone, setShowDone] = useState(false);
  const tSum = (pr.transfers ?? []).reduce((a, t) => a + t.amount, 0);

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    setBusy(true); setErr('');
    const fd = new FormData(); fd.set('transfer', f);
    const r = await fetch(`/api/admin/payroll/${pr.period}/transfer`, { method: 'POST', body: fd });
    const j = await r.json().catch(() => ({}));
    setBusy(false); e.target.value = '';
    if (!r.ok) { setErr(j.error ?? '파일을 읽지 못했어요.'); return; }
    router.refresh();
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <div>
          <b style={{ fontSize: 16 }}>대조 결과</b>{' '}
          {open.length ? <span className="badge warn">확인 필요 {open.length}건</span> : <span className="badge ok">차이 없음</span>}
          <div className="muted" style={{ marginTop: 4 }}>
            {pr.transfers ? `급여 이체: ${pr.transferFile ?? '파일'} · ${pr.transfers.length}건 · 합계 ${W(tSum)}원` : '급여 이체 파일을 아직 올리지 않았어요.'}
          </div>
        </div>
        <label className="btn sm ghost" style={{ cursor: 'pointer' }}>
          {busy ? '읽는 중…' : pr.transfers ? '급여 이체 파일 다시 올리기' : '급여 이체 파일 올리기'}
          <input type="file" accept=".xlsx,.xls,.csv" onChange={upload} disabled={busy || dirty} style={{ display: 'none' }} />
        </label>
      </div>
      {err && <div className="err" style={{ marginTop: 8 }}>{err}</div>}
      {dirty && <div className="warn">고친 내용을 먼저 저장하면 대조와 선택을 할 수 있어요.</div>}
      {open.length > 0 && <p className="muted">아래 차이를 하나씩 골라 주세요. 모두 정리해야 직원에게 공개할 수 있어요.</p>}
      {open.map((is) => <IssueCard key={is.id} period={pr.period} is={is} locked={dirty} />)}
      {done.length > 0 && <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => setShowDone(!showDone)}>{showDone ? '정리한 항목 닫기' : `정리한 항목 ${done.length}건 보기`}</button>}
      {showDone && done.map((is) => <IssueCard key={is.id} period={pr.period} is={is} locked={dirty} />)}
    </div>
  );
}
