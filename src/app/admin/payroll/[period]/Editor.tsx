'use client';
import { Fragment, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { PayItem, Payroll, Slip } from '@/lib/types';
import Payslip from '@/components/Payslip';
import Issues from './Issues';

const W = (n: number) => n.toLocaleString('ko-KR');
const total = (xs: PayItem[]) => xs.reduce((a, b) => a + (Number(b.amount) || 0), 0);

export default function Editor({ initial }: { initial: Payroll }) {
  const router = useRouter();
  const [slips, setSlips] = useState<Slip[]>(initial.slips);
  const [payDate, setPayDate] = useState(initial.payDate);
  const [open, setOpen] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const status = initial.status;

  const fixed = useMemo(() => slips.map((s) => { const g = total(s.pay), d = total(s.ded); return { ...s, gross: g, dedTotal: d, net: g - d }; }), [slips]);
  const sum = fixed.reduce((a, s) => a + s.net, 0);
  const warnCount = fixed.filter((s) => s.warnings.length).length;
  const openIssues = (initial.issues ?? []).filter((i) => !i.resolvedAt);
  const openFor = (key: string) => openIssues.filter((i) => i.employeeKey === key);
  const paid = new Map<string, number>();
  for (const t of initial.transfers ?? []) {
    const txt = t.text.replace(/\s/g, '');
    const n = [...fixed].map((s) => s.name).sort((a, b) => b.length - a.length).find((nm) => txt.includes(nm));
    if (n) paid.set(n, (paid.get(n) ?? 0) + t.amount);
  }

  function edit(i: number, kind: 'pay' | 'ded', j: number, k: keyof PayItem, v: string) {
    setDirty(true);
    setSlips((ss) => ss.map((s, si) => si !== i ? s : { ...s, [kind]: s[kind].map((it, ij) => ij !== j ? it : { ...it, [k]: k === 'amount' ? Number(v.replace(/[^\d-]/g, '')) || 0 : v }) }));
  }
  function addRow(i: number, kind: 'pay' | 'ded') { setDirty(true); setSlips((ss) => ss.map((s, si) => si !== i ? s : { ...s, [kind]: [...s[kind], { label: '', amount: 0 }] })); }
  function delRow(i: number, kind: 'pay' | 'ded', j: number) { setDirty(true); setSlips((ss) => ss.map((s, si) => si !== i ? s : { ...s, [kind]: s[kind].filter((_, ij) => ij !== j) })); }
  function clearWarn(i: number) { setDirty(true); setSlips((ss) => ss.map((s, si) => si !== i ? s : { ...s, warnings: [] })); }

  async function send(action: 'save' | 'publish' | 'unpublish') {
    if (action === 'publish' && !confirm(`${initial.period.replace('-', '년 ')}월 명세서 ${fixed.length}장을 직원들에게 공개할까요?`)) return;
    setBusy(true); setMsg('');
    const r = await fetch(`/api/admin/payroll/${initial.period}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slips: fixed, payDate, action }) });
    setBusy(false);
    if (!r.ok) { const j = await r.json().catch(() => ({})); setMsg(j.error ?? '저장하지 못했어요. 다시 시도해 주세요.'); if (r.status === 409) { setDirty(false); router.refresh(); } return; }
    setDirty(false);
    setMsg(action === 'publish' ? '직원들에게 공개했어요.' : action === 'unpublish' ? '공개를 멈췄어요.' : '저장했어요.');
    router.refresh();
  }

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1 className="page">{initial.period.replace('-', '년 ')}월 명세서</h1>
          <span className={`badge ${status === 'published' ? 'ok' : 'draft'}`}>{status === 'published' ? '직원 공개 중' : '확인 전 (비공개)'}</span>{' '}
          <span className="muted">{fixed.length}명 · 실지급 합계 {W(sum)}원</span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <label className="muted">지급일 <input type="date" value={payDate} onChange={(e) => { setPayDate(e.target.value); setDirty(true); }} style={{ border: '1px solid #d1d6db', borderRadius: 8, padding: 6 }} /></label>
          <button className="btn sm ghost" disabled={busy || !dirty} onClick={() => send('save')}>저장</button>
          {status === 'published'
            ? <><button className="btn sm" disabled={busy || openIssues.length > 0} onClick={() => send('publish')}>{dirty ? '수정 내용 공개' : '다시 공개'}</button><button className="btn sm danger" disabled={busy} onClick={() => send('unpublish')}>공개 멈추기</button></>
            : <button className="btn sm" disabled={busy || openIssues.length > 0} title={openIssues.length ? '대조 결과의 차이를 먼저 정리해 주세요' : ''} onClick={() => send('publish')}>직원에게 공개</button>}
        </div>
      </div>
      {msg && <div className="okmsg" style={{ marginTop: 10 }}>{msg}</div>}
      {initial.warnings.map((w, i) => <div key={i} className="warn">{w}</div>)}
      <Issues pr={initial} dirty={dirty} />
      {warnCount > 0 && <div className="warn" style={{ marginTop: 10 }}>명세서 읽기 확인이 필요한 사람이 {warnCount}명 있어요. 노란 줄을 눌러 확인해 주세요.</div>}
      <div className="card" style={{ padding: 0, overflow: 'auto' }}>
        <table className="t">
          <thead><tr><th>이름</th><th className="hide-sm">구분</th><th className="n hide-sm">지급 합계</th><th className="n hide-sm">공제 합계</th><th className="n">실지급액</th><th className="n">이체</th><th className="hide-sm">확인</th></tr></thead>
          <tbody>
            {fixed.map((s, i) => (
              <Fragment key={s.employeeKey}>
                <tr onClick={() => setOpen(open === i ? null : i)} style={{ cursor: 'pointer', background: s.warnings.length || openFor(s.employeeKey).length ? '#fffaf0' : undefined }}>
                  <td className="nm"><b>{s.name}</b>{(s.warnings.length > 0 || openFor(s.employeeKey).length > 0) && <span className="dot-warn" title="확인 필요" />}<div className="muted sm">{s.role}<span className="show-sm"> · {s.type === '근로' ? '4대보험' : '3.3%'}</span></div></td>
                  <td className="hide-sm">{s.type === '근로' ? '4대보험' : '3.3%'}</td>
                  <td className="n hide-sm">{W(s.gross)}</td><td className="n hide-sm">{W(s.dedTotal)}</td><td className="n"><b>{W(s.net)}</b></td>
                  <td className="n">{initial.transfers ? (paid.has(s.name) ? (paid.get(s.name) === s.net ? <span style={{ color: 'var(--ok)' }}>차이 없음</span> : <span style={{ color: '#c53030' }}>{W(Math.abs(paid.get(s.name)! - s.net))}원 {paid.get(s.name)! > s.net ? '더' : '덜'} 입금<div className="muted sm">실제 이체 {W(paid.get(s.name)!)}</div></span>) : <span style={{ color: '#c53030' }}>이체 없음</span>) : <span className="muted">-</span>}</td>
                  <td className="hide-sm">{s.warnings.length || openFor(s.employeeKey).length ? <span className="badge warn">확인 필요</span> : <span className="muted">{open === i ? '닫기' : '보기'}</span>}</td>
                </tr>
                {open === i && (
                  <tr><td colSpan={7} style={{ background: '#f8f9fb' }}>
                    {s.warnings.map((w, k) => <div key={k} className="warn">{w}</div>)}
                    {s.warnings.length > 0 && <button className="btn sm ghost" onClick={() => clearWarn(i)}>확인했어요</button>}
                    <div className="grid2" style={{ marginTop: 10 }}>
                      <div>
                        {(['pay', 'ded'] as const).map((kind) => (
                          <div key={kind} style={{ marginBottom: 14 }}>
                            <b style={{ fontSize: 14 }}>{kind === 'pay' ? '지급 항목' : '공제 항목'}</b>
                            {s[kind].map((it, j) => (
                              <div key={j} style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                                <input value={it.label} onChange={(e) => edit(i, kind, j, 'label', e.target.value)} placeholder="항목 이름" style={{ flex: 1, border: '1px solid #d1d6db', borderRadius: 8, padding: 7 }} />
                                <input value={String(it.amount)} onChange={(e) => edit(i, kind, j, 'amount', e.target.value)} inputMode="numeric" style={{ width: 120, textAlign: 'right', border: '1px solid #d1d6db', borderRadius: 8, padding: 7 }} />
                                <button className="btn sm danger" onClick={() => delRow(i, kind, j)} aria-label="삭제">×</button>
                              </div>
                            ))}
                            <button className="btn sm ghost" style={{ marginTop: 6 }} onClick={() => addRow(i, kind)}>+ 줄 추가</button>
                          </div>
                        ))}
                        <p className="muted">금액을 고치면 합계와 실지급액이 자동으로 다시 계산돼요.</p>
                      </div>
                      <Payslip slip={s} period={initial.period} payDate={payDate} />
                    </div>
                  </td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
