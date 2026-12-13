'use client';
import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { deleteEntry, saveEntry, submitSheet, withdrawSheet } from '@/app/actions/work';
import {
  calcPay, dateLabel, daysInMonth, entryFlags, hoursText, hShort, nextPeriod, periodLabel, prevPeriod, sortEntries, STATUS_LABEL,
  TASKS, TIME_OPTIONS, toMin, todayKST, weekday, won, workMinutes, type SheetStatus, type WorkEntry,
} from '@/lib/timesheet';

export type Preset = { label: string; day: string; start: string; end: string; breakMin: number };

type Props = {
  period: string;
  entries: WorkEntry[];
  prevEntries: WorkEntry[];
  status: SheetStatus;
  editable: boolean;
  returnMemo?: string;
  wage: number | null;
  wageSource: 'contract' | 'manual' | null;
  presets: Preset[];
  canPrev: boolean;
  canNext: boolean;
};

type Draft = { id?: string; date: string; start: string; end: string; breakMin: number; task: string };
const BREAKS = [{ v: 0, l: '없음' }, { v: 30, l: '30분' }, { v: 60, l: '1시간' }];
const WD = ['월', '화', '수', '목', '금', '토', '일'];
const withValue = (opts: string[], v: string) => (opts.includes(v) ? opts : [...opts, v].sort((a, b) => toMin(a) - toMin(b)));

export default function WorkClient(p: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const wage = p.wage ?? 0;
  const entries = useMemo(() => sortEntries(p.entries), [p.entries]);
  const calc = useMemo(() => calcPay(p.period, entries, wage, p.prevEntries), [p.period, entries, wage, p.prevEntries]);
  const byDate = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of entries) m.set(e.date, (m.get(e.date) ?? 0) + workMinutes(e));
    return m;
  }, [entries]);
  const today = todayKST();
  const canEdit = p.editable && p.status === 'draft';

  const presetsFor = (date: string) => {
    const wd = weekday(date);
    const same = p.presets.filter((x) => x.day.startsWith(wd));
    const others = p.presets.filter((x) => !x.day.startsWith(wd));
    const seen = new Set<string>();
    return [...same, ...others].filter((x) => { const k = `${x.start}-${x.end}-${x.breakMin}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 4);
  };

  function openNew(date?: string) {
    if (!canEdit) return;
    const d = date ?? (today.startsWith(p.period) ? today : `${p.period}-01`);
    const pr = presetsFor(d).find((x) => x.day.startsWith(weekday(d)));
    setErr('');
    setDraft({ date: d, start: pr?.start ?? '17:30', end: pr?.end ?? '22:30', breakMin: pr?.breakMin ?? 0, task: '조교' });
  }
  function openEdit(e: WorkEntry) {
    if (!canEdit) return;
    setErr('');
    setDraft({ id: e.id, date: e.date, start: e.start, end: e.end, breakMin: e.breakMin, task: e.task });
  }
  function run(fn: () => Promise<{ ok?: true; error?: string }>, ok: string, close = true) {
    setErr(''); setMsg('');
    start(async () => {
      const r = await fn();
      if (r.error) { setErr(r.error); return; }
      if (close) setDraft(null);
      setMsg(ok);
      router.refresh();
    });
  }

  // 달력
  const first = new Date(`${p.period}-01T00:00:00Z`);
  const lead = (first.getUTCDay() + 6) % 7;
  const n = daysInMonth(p.period);
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => `${p.period}-${String(i + 1).padStart(2, '0')}`)];
  while (cells.length % 7) cells.push(null);

  const dm = draft ? workMinutes(draft) : 0;
  const dflags = draft ? entryFlags({ ...draft, id: '' }) : [];

  return (
    <>
      <div className="wk-hero">
        <p>{periodLabel(p.period)} 예상 급여 (세전)</p>
        <h2>{p.wage ? won(calc.gross) : '-'}<small>원</small></h2>
        <div className="s">
          <span>{calc.days}일 · {hoursText(calc.minutes)}</span>
          {p.wage ? <span>× 시급 {won(p.wage)}원</span> : null}
          <span className="pill">{p.wageSource === 'contract' ? '근로계약서 기준' : p.wageSource === 'manual' ? '원장님이 정한 시급' : '시급이 아직 없어요'}</span>
        </div>
      </div>

      {p.returnMemo && p.status === 'draft' && <div className="warn" style={{ marginTop: 10 }}>원장님이 돌려보냈어요: <b>{p.returnMemo}</b><br />고친 뒤 다시 제출해 주세요.</div>}
      {p.status === 'submitted' && <div className="okmsg" style={{ marginTop: 10 }}>제출했어요. 원장님이 확인하면 급여명세서로 나와요.</div>}
      {p.status === 'approved' && <div className="okmsg" style={{ marginTop: 10 }}>원장님이 확인했어요. 고칠 게 있으면 원장님께 말씀해 주세요.</div>}
      {!p.wage && <div className="warn" style={{ marginTop: 10 }}>아직 시급이 정해지지 않았어요. 근무 시간은 그대로 적어 두시면 시급이 정해진 뒤 자동으로 계산돼요.</div>}
      {msg && !err && !draft && p.status === 'draft' && <div className="okmsg" style={{ marginTop: 10 }}>{msg}</div>}
      {err && !draft && <div className="err" style={{ marginTop: 10 }}>{err}</div>}

      <div className="card">
        <div className="wk-calhead">
          {p.canPrev ? <Link href={`/me/work?p=${prevPeriod(p.period)}`} aria-label="지난달">‹</Link> : <span className="off">‹</span>}
          <b>{periodLabel(p.period)}</b>
          {p.canNext ? <Link href={`/me/work?p=${nextPeriod(p.period)}`} aria-label="다음 달">›</Link> : <span className="off">›</span>}
          <span className="sp" />
          <span className={`badge ${p.status === 'approved' ? 'ok' : p.status === 'submitted' ? 'blue' : ''}`}>{STATUS_LABEL[p.status]}</span>
        </div>
        <div className="wk-cal">
          {WD.map((d) => <div key={d} className="h">{d}</div>)}
          {cells.map((d, i) => d === null ? <div key={i} className="d x" /> : (
            <button key={d} type="button" disabled={!canEdit} onClick={() => openNew(d)}
              className={`d ${byDate.has(d) ? 'w' : ''} ${d === today ? 't' : ''}`}>
              {Number(d.slice(8))}{byDate.has(d) && <i>{hShort(byDate.get(d)!)}</i>}
            </button>
          ))}
        </div>
        {canEdit && <p className="muted" style={{ margin: '8px 0 0' }}>날짜를 누르면 그날 근무를 넣을 수 있어요.</p>}
      </div>

      {entries.length > 0 && (
        <div className="card wk-list">
          {entries.map((e) => {
            const m = workMinutes(e);
            return (
              <button key={e.id} type="button" className="wk-row" onClick={() => openEdit(e)} disabled={!canEdit}>
                <span>{dateLabel(e.date)} {e.start}~{e.end}{e.breakMin ? <em> · 휴게 {e.breakMin}분</em> : null}{e.task !== '조교' ? <em> · {e.task}</em> : null}</span>
                <b>{hShort(m)}{p.wage ? ` · ${won(Math.floor((m / 60) * wage))}원` : ''}</b>
              </button>
            );
          })}
        </div>
      )}

      <div className="card">
        <b>{periodLabel(p.period)} 근무 요약</b>
        <ul className="wk-sum">
          {calc.weeks.map((w) => (
            <li key={w.label}><span>{w.label} ({Number(w.from.slice(5, 7))}/{Number(w.from.slice(8))}~{Number(w.to.slice(5, 7))}/{Number(w.to.slice(8))})</span>
              <b className={w.minutes ? '' : 'muted'}>{w.minutes ? `${w.days}일 · ${hShort(w.minutes)}` : '-'}</b></li>
          ))}
        </ul>
        <ul className="wk-sum total">
          <li><span>근무시간 합계</span><b>{hoursText(calc.minutes)}</b></li>
          <li><span>시급 {p.wageSource === 'contract' ? '(근로계약서)' : ''}</span><b>{p.wage ? `${won(p.wage)}원` : '-'}</b></li>
          <li><span>근무수당</span><b>{won(calc.basePay)}원</b></li>
          <li><span>주휴수당 <em>{calc.holidayPay ? '주 15시간 이상 근무한 주' : '주 15시간 미만'}</em></span><b>{won(calc.holidayPay)}원</b></li>
          <li><span>세금 3.3% (소득세 3% + 지방세 0.3%)</span><b className="minus">−{won(calc.incomeTax + calc.localTax)}원</b></li>
          <li className="net"><span>예상 실수령액</span><b>{won(calc.net)}원</b></li>
        </ul>
        <p className="muted" style={{ margin: '8px 0 0' }}>원장님이 확인하면 급여명세서에서 확정돼요.</p>
      </div>

      {p.editable && p.status === 'draft' && entries.length > 0 && (
        <button className="btn" style={{ width: '100%', marginTop: 12 }} disabled={pending}
          onClick={() => { if (confirm(`${periodLabel(p.period)} 근무 ${calc.days}일, ${hoursText(calc.minutes)}을 원장님께 제출할까요?`)) run(() => submitSheet(p.period), '제출했어요.', false); }}>
          {periodLabel(p.period).slice(6)} 근무 제출하기
        </button>
      )}
      {p.status === 'submitted' && p.editable && (
        <button className="btn ghost" style={{ width: '100%', marginTop: 12 }} disabled={pending} onClick={() => run(() => withdrawSheet(p.period), '제출을 취소했어요. 고친 뒤 다시 제출해 주세요.', false)}>제출 취소하고 고치기</button>
      )}

      {canEdit && <button type="button" className="wk-fab" onClick={() => openNew()}>＋ 근무 입력</button>}

      {draft && (
        <>
          <div className="wk-dim" onClick={() => !pending && setDraft(null)} />
          <div className="wk-sheet" role="dialog" aria-label="근무 입력">
            <div className="grab" />
            <div className="wk-calhead" style={{ marginBottom: 10 }}>
              <b style={{ fontSize: 16 }}>{draft.id ? '근무 고치기' : '근무 입력'}</b><span className="sp" />
              <button type="button" className="btn sm ghost" onClick={() => setDraft(null)}>닫기</button>
            </div>
            {err && <div className="err">{err}</div>}
            <label className="field"><span>날짜</span>
              <input type="date" value={draft.date} min={`${p.period}-01`} max={`${p.period}-${String(n).padStart(2, '0')}`} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            </label>
            {presetsFor(draft.date).length > 0 && (
              <div className="field"><span>계약서 근무표에서 고르기</span>
                <div className="wk-seg multi">
                  {presetsFor(draft.date).map((x) => (
                    <button type="button" key={x.label} className={draft.start === x.start && draft.end === x.end ? 'on' : ''}
                      onClick={() => setDraft({ ...draft, start: x.start, end: x.end, breakMin: x.breakMin })}>{x.label}</button>
                  ))}
                </div>
              </div>
            )}
            <div className="wk-g2">
              <label className="field"><span>출근</span>
                <select value={draft.start} onChange={(e) => {
                  const st = e.target.value;
                  const end = toMin(draft.end) > toMin(st) ? draft.end : TIME_OPTIONS.find((t) => toMin(t) >= toMin(st) + 60) ?? '24:00';
                  setDraft({ ...draft, start: st, end });
                }}>{withValue(TIME_OPTIONS, draft.start).map((t) => <option key={t}>{t}</option>)}</select></label>
              <label className="field"><span>퇴근</span>
                <select value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })}>{withValue(TIME_OPTIONS, draft.end).filter((t) => toMin(t) > toMin(draft.start)).map((t) => <option key={t}>{t}</option>)}</select></label>
            </div>
            <div className="field"><span>휴게시간 (근무 중간에 쉰 시간, 급여에서 빠져요)</span>
              <div className="wk-seg">{BREAKS.map((b) => <button type="button" key={b.v} className={draft.breakMin === b.v ? 'on' : ''} onClick={() => setDraft({ ...draft, breakMin: b.v })}>{b.l}</button>)}</div>
            </div>
            <label className="field"><span>업무</span>
              <select value={draft.task} onChange={(e) => setDraft({ ...draft, task: e.target.value })}>{TASKS.map((t) => <option key={t}>{t}</option>)}</select></label>
            <div className="wk-calc">근무 <b>{hoursText(dm)}</b>{p.wage ? <> × {won(wage)}원 = <b>{won(Math.floor((dm / 60) * wage))}원</b></> : null}</div>
            {dflags.some((f) => f.includes('휴게')) && <div className="warn">4시간 이상 일하면 근무 중간에 30분(8시간 이상이면 1시간) 쉬어야 해요. 쉰 시간을 골라 주세요.</div>}
            {dflags.filter((f) => !f.includes('휴게')).map((f) => <div key={f} className="warn">{f}. 시각이 맞는지 한 번 더 봐 주세요.</div>)}
            <button className="btn" style={{ width: '100%', marginTop: 8 }} disabled={pending || dm <= 0}
              onClick={() => run(() => saveEntry(p.period, draft), '저장했어요.')}>{pending ? '저장 중…' : '저장'}</button>
            {draft.id && <button className="btn danger" style={{ width: '100%', marginTop: 8 }} disabled={pending}
              onClick={() => { if (confirm('이 근무 기록을 지울까요?')) run(() => deleteEntry(p.period, draft.id!), '지웠어요.'); }}>지우기</button>}
          </div>
        </>
      )}
    </>
  );
}
