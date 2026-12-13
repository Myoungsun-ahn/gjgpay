'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { adminDeleteEntry, adminSaveEntry, sendToPayroll, setSheetStatus } from '@/app/actions/parttime';
import { dateLabel, hoursText, hShort, periodLabel, STATUS_LABEL, TASKS, TIME_OPTIONS, workMinutes, won, type PayCalc, type SheetStatus, type WorkEntry } from '@/lib/timesheet';

type Props = {
  empId: string; name: string; period: string; entries: WorkEntry[]; status: SheetStatus; submittedAt?: string; returnMemo?: string;
  flags: string[]; wage: number | null; wageSource: 'contract' | 'manual' | null; contractName?: string; contractSigned?: boolean; calc: PayCalc;
};
type Row = { id?: string; date: string; start: string; end: string; breakMin: number; task: string };
const kdt = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(5, 16).replace('-', '/').replace('T', ' ');
const opts = (v: string) => (TIME_OPTIONS.includes(v) ? TIME_OPTIONS : [...TIME_OPTIONS, v].sort());

export default function SheetPanel(p: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [edit, setEdit] = useState<Row | null>(null);
  const [err, setErr] = useState('');
  const [memo, setMemo] = useState('');
  const run = (fn: () => Promise<{ ok?: true; error?: string }>, after?: () => void) => {
    setErr('');
    start(async () => { const r = await fn(); if (r.error) { setErr(r.error); return; } after?.(); router.refresh(); });
  };
  const editor = (r: Row) => (
    <div className="pt-edit">
      <input type="date" value={r.date} min={`${p.period}-01`} max={`${p.period}-31`} onChange={(e) => setEdit({ ...r, date: e.target.value })} />
      <select value={r.start} onChange={(e) => setEdit({ ...r, start: e.target.value })}>{opts(r.start).map((t) => <option key={t}>{t}</option>)}</select>~
      <select value={r.end} onChange={(e) => setEdit({ ...r, end: e.target.value })}>{opts(r.end).map((t) => <option key={t}>{t}</option>)}</select>
      휴게 <select value={r.breakMin} onChange={(e) => setEdit({ ...r, breakMin: Number(e.target.value) })}>{[0, 10, 20, 30, 40, 60, 90, 120].map((m) => <option key={m} value={m}>{m}분</option>)}</select>
      <select value={r.task} onChange={(e) => setEdit({ ...r, task: e.target.value })}>{[...new Set([r.task, ...TASKS])].map((t) => <option key={t}>{t}</option>)}</select>
      <b>{hShort(workMinutes(r))}</b>
      <button className="btn sm" disabled={pending} onClick={() => run(() => adminSaveEntry(p.empId, p.period, r), () => setEdit(null))}>저장</button>
      <button className="btn sm ghost" onClick={() => setEdit(null)}>취소</button>
    </div>
  );

  return (
    <div className="pt-det">
      <div>
        <h3 style={{ margin: '0 0 4px', fontSize: 15 }}>{p.name} · {periodLabel(p.period)} 근무
          {' '}<span className={`badge ${p.status === 'approved' ? 'ok' : p.status === 'submitted' ? 'blue' : ''}`}>{STATUS_LABEL[p.status]}</span></h3>
        <p className="muted" style={{ margin: '0 0 6px' }}>
          {p.submittedAt && p.status !== 'draft' ? `제출 ${kdt(p.submittedAt)} · ` : ''}
          {p.wageSource === 'contract' ? `시급 출처: ${p.contractName ?? '조교 근로계약서'}${p.contractSigned ? '' : ' (서명 전)'}` : p.wageSource === 'manual' ? '시급 출처: 원장님이 직접 넣은 시급' : '시급이 없어요. 아래에서 넣거나 ③ 조교 계약서를 만들어 주세요.'}
        </p>
        {p.returnMemo && p.status === 'draft' && <div className="warn">돌려보낸 사유: {p.returnMemo}</div>}
        {err && <div className="err">{err}</div>}
        {p.entries.length === 0 && <p className="muted">기록이 없어요.</p>}
        {p.entries.map((e) => edit?.id === e.id ? <div key={e.id}>{editor(edit)}</div> : (
          <div key={e.id} className="pt-edit" style={{ justifyContent: 'space-between' }}>
            <span>{dateLabel(e.date)} {e.start}~{e.end} · 휴게 {e.breakMin}분 · {e.task}</span>
            <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <b>{hShort(workMinutes(e))}</b>
              <button className="btn sm ghost" onClick={() => setEdit({ ...e })}>고치기</button>
              <button className="btn sm danger" disabled={pending} onClick={() => { if (confirm(`${dateLabel(e.date)} 기록을 지울까요?`)) run(() => adminDeleteEntry(p.empId, p.period, e.id)); }}>지우기</button>
            </span>
          </div>
        ))}
        {edit && !edit.id && editor(edit)}
        {!edit && <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => setEdit({ date: `${p.period}-01`, start: '17:30', end: '22:30', breakMin: 0, task: '조교' })}>+ 근무 추가</button>}
        {p.flags.length > 0 && (
          <div style={{ marginTop: 10 }}>{p.flags.map((f) => <div key={f} className="warn" style={{ margin: '4px 0' }}>{f}</div>)}</div>
        )}
      </div>
      <div>
        <h3 style={{ margin: '0 0 6px', fontSize: 15 }}>계산</h3>
        <ul className="wk-sum">
          <li><span>{hoursText(p.calc.minutes)} × {p.wage ? `${won(p.wage)}원` : '시급 없음'}</span><b>{won(p.calc.basePay)}원</b></li>
          {p.calc.weeks.filter((w) => w.minutes).map((w) => (
            <li key={w.label}><span>{w.label} {hShort(w.minutes)}{w.countsHere ? '' : ' (다음 달에 주휴 판단)'}</span><b>{w.holidayPay ? `주휴 ${won(w.holidayPay)}원` : '-'}</b></li>
          ))}
          <li><span>주휴수당 합계</span><b>{won(p.calc.holidayPay)}원</b></li>
          <li><span>사업소득세 3%</span><b className="minus">−{won(p.calc.incomeTax)}원</b></li>
          <li><span>지방소득세 0.3%</span><b className="minus">−{won(p.calc.localTax)}원</b></li>
          <li className="net"><span>실지급</span><b>{won(p.calc.net)}원</b></li>
        </ul>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10, justifyContent: 'flex-end' }}>
          {p.status !== 'approved' && <button className="btn sm" disabled={pending || !p.entries.length} onClick={() => run(() => setSheetStatus(p.empId, p.period, 'approve'))}>확인 완료</button>}
          {p.status === 'approved' && <button className="btn sm ghost" disabled={pending} onClick={() => run(() => setSheetStatus(p.empId, p.period, 'reopen'))}>확인 취소</button>}
        </div>
        {p.status !== 'draft' && (
          <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
            <input value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="돌려보낼 때 남길 말 (예: 12/2 시각 확인)" style={{ flex: 1, border: '1px solid #d1d6db', borderRadius: 8, padding: '6px 8px', fontSize: 13 }} />
            <button className="btn sm ghost" disabled={pending} onClick={() => run(() => setSheetStatus(p.empId, p.period, 'return', memo), () => setMemo(''))}>돌려보내기</button>
          </div>
        )}
      </div>
    </div>
  );
}

export function SendButton({ period, approved, published }: { period: string; approved: number; published: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  return (
    <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      {msg && <span className={msg.ok ? 'okmsg' : 'err'} style={{ margin: 0, padding: '6px 10px' }}>{msg.t}{msg.ok && <> <a href={`/admin/payroll/${period}`}>명세서 보기 →</a></>}</span>}
      <button className="btn sm" disabled={pending || approved === 0} title={published ? '이미 공개한 달이에요' : ''}
        onClick={() => {
          if (!confirm(`확인 완료된 ${approved}명의 알바 급여를 ${periodLabel(period)} 명세서에 넣을까요? (직원에게는 명세서를 공개할 때 보여요)`)) return;
          start(async () => { const r = await sendToPayroll(period); setMsg(r.error ? { ok: false, t: r.error } : { ok: true, t: r.message ?? '넣었어요.' }); router.refresh(); });
        }}>확인된 {approved}명 → 명세서에 넣기</button>
    </span>
  );
}
