'use client';
import { useState } from 'react';
import Link from 'next/link';
import { CONTRACT_TEMPLATES, TEMPLATE_LABELS, TEMPLATE_ORDER, WEEKDAYS, blockingWarnings, context, initialValues, missingFields, num, parseSchedule,
  render, scheduleHours, toBlocks, visibleFields, type Block, type ScheduleRow, type TplField, type Values } from '@/lib/contractTemplates';
import SignLink from '../../employees/SignLink';

type Emp = { id: string; name: string; birth6: string; loginId: string; mustChange: boolean; firstPw?: string; role: string; type: string; partTime?: boolean; joinDate: string; email: string; address: string; phone: string };
type Result = { id: string; title: string; signUrl: string; mail: { ok: boolean; error?: string; to?: string[] } | null };
type Tid = (typeof TEMPLATE_ORDER)[number];

const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
// 파트타이머 조교는 급여를 3.3%로 신고해도 ③ 조교 계약서가 기본 (3.3% 신고 때문에 ④ 업무위탁이 골라지던 문제)
const isConsign = (t: Tid) => t === 'consignment' || t === 'consignmentFixed';
const guess = (e?: Emp): Tid => !e ? 'regular' : /학습관/.test(e.role) ? 'studyHall' : e.partTime || /조교|알바/.test(e.role) ? 'assistant' : e.type === '사업' ? 'consignment' : 'regular';
const GROUP: Record<string, string> = { empName: '직원 정보', empBirth: '직원 정보', empAddress: '직원 정보', empPhone: '직원 정보', empEmail: '직원 정보', contractDate: '계약', companyAddress: '계약', workplace: '계약' };

export default function ContractBuilder({ emps, initialEmp, settings, mailOn, only }: { emps: Emp[]; initialEmp: string; settings: { workplace: string; companyAddress: string }; mailOn: boolean; only?: Tid }) {
  const first = emps.find((e) => e.id === initialEmp);
  const pick = (e?: Emp): Tid => only ?? guess(e);
  const [empId, setEmpId] = useState(first?.id ?? '');
  const [tid, setTid] = useState<Tid>(pick(first));
  const [vals, setVals] = useState<Values>(() => (first ? initialValues(pick(first), first, settings, today()) : {}));
  const [pre, setPre] = useState<boolean[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [res, setRes] = useState<Result | null>(null);
  const emp = emps.find((e) => e.id === empId);
  const tpl = CONTRACT_TEMPLATES[tid];

  const reset = (e: Emp | undefined, t: Tid) => {
    // 이미 입력한 공통 값(주소·연락처 등)은 종류를 바꿔도 유지
    const keep = e && e.id === empId ? vals : {};
    const base = e ? initialValues(t, e, settings, today()) : {};
    const next: Values = { ...base };
    for (const k of Object.keys(base)) if (keep[k] !== undefined && keep[k] !== '') next[k] = keep[k];
    setVals(next); setPre([]); setErr(''); setRes(null);
  };
  const pickEmp = (id: string) => { const e = emps.find((x) => x.id === id); const t = pick(e); setEmpId(id); setTid(t); reset(e && { ...e, id: '' }, t); };
  const pickTpl = (t: Tid) => { setTid(t); reset(emp, t); };
  const set = (k: string, x: string) => setVals((o) => ({ ...o, [k]: x }));

  const doc = emp ? render(tid, vals) : null;
  const ctx = context(tid, vals);
  const miss = emp ? missingFields(tid, vals, { skipSelf: true, skipBirth: !emp.birth6 }) : [];
  const block = doc ? blockingWarnings(doc.warnings) : [];
  const preOk = !tpl.preconditions?.length || (pre.length === tpl.preconditions.length && pre.every(Boolean));
  const fields = emp ? visibleFields(tid, vals).filter((f) => f.key !== 'empName' && f.key !== 'empBirth' && f.source !== 'self') : [];
  const groups = [...new Set(fields.map((f) => GROUP[f.key] ?? '계약 내용'))].sort((a, b) => (a === '계약 내용' ? -1 : b === '계약 내용' ? 1 : 0));

  async function save() {
    if (!emp) return setErr('직원을 먼저 골라 주세요.');
    if (!preOk) return setErr('업무위탁계약 확인 사항을 모두 체크해 주세요. 하나라도 아니면 ②나 ③ 근로계약서를 써야 해요.');
    if (miss.length) return setErr(`빈 항목이 있어요: ${miss.join(', ')}`);
    if (block.length) return setErr(block.join(' '));
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/admin/contracts', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ empId: emp.id, template: tid, values: vals, preconditions: pre }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || '저장하지 못했어요.');
      setRes(j); window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { setErr(e instanceof Error ? e.message : '저장하지 못했어요.'); }
    finally { setBusy(false); }
  }

  if (res && emp) return (
    <div className="card" style={{ maxWidth: 640 }}>
      <div className="okmsg">계약서를 만들었어요.</div>
      <p style={{ fontWeight: 600 }}>{res.title}.pdf</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        <a className="btn sm" href={`/api/sign/${res.id}/file?dl=1`}>PDF 받기</a>
        <a className="btn sm ghost" href={`/api/sign/${res.id}/file`} target="_blank">PDF 열어 보기</a>
      </div>
      <p style={{ fontSize: 14, marginBottom: 6 }}>{emp.name} 님에게 서명 링크를 카톡이나 문자로 보내 주세요. 링크 없이 사이트에 로그인만 해도 서명 화면이 바로 열려요. 서명하면 서명이 들어간 최종 계약서가 보관되고, 직원과 원장님 이메일로 최종본이 가요.</p>
      <SignLink url={res.signUrl} name={emp.name} phone={String(vals.empPhone ?? '') || emp.phone} loginId={emp.loginId} firstLogin={emp.mustChange} firstPw={emp.firstPw} />
      <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
        <Link className="btn sm ghost" href="/admin/contracts">계약서 목록</Link>
        <button className="btn sm ghost" onClick={() => reset(emp && { ...emp, id: '' }, tid)}>새로 만들기</button>
      </div>
    </div>
  );

  return (
    <div className="cb">
      <div className="cb-form">
        <div className="card">
          <div className="cb-step">1. 직원 선택</div>
          <select className="cb-sel" value={empId} onChange={(e) => pickEmp(e.target.value)}>
            <option value="">직원을 골라 주세요</option>
            {emps.map((e) => <option key={e.id} value={e.id}>{e.name} · {e.role} · {e.type === '근로' ? '4대보험' : '3.3%'}</option>)}
          </select>
        </div>
        {emp && <>
          <div className="card">
            <div className="cb-step">2. 계약서 종류</div>
            {TEMPLATE_ORDER.filter((t) => !only || t === only).map((t) => (
              <label key={t} className={`tpl${t === tid ? ' on' : ''}`}>
                <input type="radio" name="tpl" checked={t === tid} onChange={() => pickTpl(t)} />
                <span><b>{TEMPLATE_LABELS[t]}</b><span className="muted sm">{CONTRACT_TEMPLATES[t].subtitle}</span></span>
              </label>
            ))}
            {emp.partTime && tid !== 'assistant' && tid !== 'studyHall' && <div className="warn" style={{ marginTop: 8 }}>{emp.name} 님은 파트타이머 조교예요. 파트타이머 조교는 ③ 시간제 조교(관리형 학습관은 ⑥) 근로계약서를 써야 해요. ④·⑤ 업무위탁계약서는 독립 사업자인 강사용이라, 파트타이머 조교에게 쓰면 '가짜 3.3%'로 볼 수 있어요.</div>}
            {!emp.partTime && emp.type === '사업' && !isConsign(tid) && <div className="warn" style={{ marginTop: 8 }}>이 분은 지금 3.3%(사업소득)로 신고 중이에요. 근로계약서를 쓰면 4대보험 직원으로 바꿔 신고해야 해요.</div>}
            {emp.type === '근로' && isConsign(tid) && <div className="warn" style={{ marginTop: 8 }}>이 분은 지금 4대보험(근로)으로 신고 중이에요.</div>}
          </div>
          {tpl.preconditions?.length ? (
            <div className="card">
              <div className="cb-step">업무위탁 확인 (모두 맞아야 저장돼요)</div>
              {tpl.preconditions.map((p, i) => (
                <label key={p} className="cb-check"><input type="checkbox" checked={!!pre[i]} onChange={(e) => setPre((o) => { const n = [...o]; n[i] = e.target.checked; return n; })} /> {p}</label>
              ))}
              <div className="muted sm">하나라도 아니면 근로자로 볼 수 있어서 ② 비율제 강사나 ③ 조교 근로계약서를 써야 해요.</div>
            </div>
          ) : null}
          <div className="card">
            <div className="cb-step">3. 계약 내용</div>
            <div className="muted sm" style={{ marginBottom: 8 }}>{emp.name} · 생년월일 {vals.empBirth || '모름 (직원이 서명 전에 주민등록번호를 적으면 자동으로 들어가요)'}</div>
            {groups.map((g) => (
              <fieldset key={g} className="cb-group"><legend>{g}</legend>
                <div className="cb-fields">
                  {fields.filter((f) => (GROUP[f.key] ?? '계약 내용') === g).map((f) => (
                    <FieldInput key={f.key} f={f} value={vals[f.key] ?? ''} onChange={(x) => set(f.key, x)}
                      note={f.key === 'leaveAllowance' && tid === 'regular' && ctx.legalMinLeaveAllowance ? `법정 최소 월 ${Number(ctx.legalMinLeaveAllowance).toLocaleString('ko-KR')}원 이상` : f.key === 'schedule' ? `주 ${Number(ctx.weeklyHours ?? 0)}시간` : undefined} />
                  ))}
                </div>
              </fieldset>
            ))}
            <div className="muted sm" style={{ marginBottom: 8 }}>직원의 주소·연락처·이메일은 직원이 서명하기 전에 직접 입력해요. 저장하면 서명 링크가 나와요. 카톡으로 보내 주세요. 양쪽 서명이 끝난 최종 계약서는 직원이 입력한 이메일로 자동 발송돼요.</div>
            {doc?.warnings.map((w) => <div key={w} className={block.includes(w) ? 'err' : 'warn'} style={{ marginBottom: 8 }}>{w}{block.includes(w) ? ' 법 위반이라 저장할 수 없어요.' : ''}</div>)}
            {err && <div className="err" style={{ marginBottom: 8 }}>{err}</div>}
            <button className="btn" style={{ width: '100%' }} disabled={busy} onClick={save}>{busy ? '만드는 중…' : '저장하고 계약서 만들기'}</button>
          </div>
        </>}
      </div>
      {doc && <div className="cb-prev"><div className="muted sm" style={{ marginBottom: 6 }}>미리 보기 (저장하면 이 내용으로 PDF가 만들어져요)</div><Preview blocks={toBlocks(doc)} /></div>}
    </div>
  );
}

function FieldInput({ f, value, onChange, note }: { f: TplField; value: string; onChange: (v: string) => void; note?: string }) {
  const hint = [note, f.help].filter(Boolean).join(' · ');
  if (f.type === 'checkbox') return <label className="cb-check full"><input type="checkbox" checked={value === '1'} onChange={(e) => onChange(e.target.checked ? '1' : '')} /> {f.label}</label>;
  if (f.type === 'schedule') return <div className="full" style={{ marginBottom: 12 }}><span className="cb-label">{f.label} *</span><Schedule value={value} onChange={onChange} />{hint && <div className="muted sm">{hint}</div>}</div>;
  const wide = f.type === 'text' || f.type === 'email';
  const list = f.suggestions?.length ? `sug-${f.key}` : undefined;
  return (
    <label className={`field${wide ? ' full' : ''}`}>
      <span>{f.label}{f.required && ' *'}</span>
      {f.type === 'select'
        ? <select value={value} onChange={(e) => onChange(e.target.value)}>{f.options!.map((o, i) => <option key={o} value={o}>{f.optionLabels?.[i] ?? o}</option>)}</select>
        : f.type === 'money'
          ? <input inputMode="numeric" value={value ? num(value).toLocaleString('ko-KR') : ''} onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ''))} placeholder="0" />
          : <input list={list} type={f.type === 'date' ? 'date' : f.type === 'time' ? 'time' : f.type === 'email' ? 'email' : 'text'} inputMode={f.type === 'number' || f.type === 'percent' ? 'decimal' : undefined} value={value} onChange={(e) => onChange(e.target.value)} />}
      {list && <datalist id={list}>{f.suggestions!.map((s) => <option key={s} value={s} />)}</datalist>}
      {hint && <em className="muted sm" style={{ fontStyle: 'normal', display: 'block', marginTop: 4 }}>{hint}</em>}
    </label>
  );
}

function Schedule({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const rows = parseSchedule(value);
  const put = (r: ScheduleRow[]) => onChange(JSON.stringify(r));
  const up = (i: number, k: keyof ScheduleRow, x: string) => put(rows.map((r, j) => (j === i ? { ...r, [k]: x } : r)));
  return (
    <div className="sched">
      <div className="sched-h"><span>요일</span><span>시작</span><span>끝</span><span>휴게 시작</span><span>휴게 끝</span><span>시간</span></div>
      {rows.map((r, i) => (
        <div key={i} className="sched-r">
          <select value={r.day} onChange={(e) => up(i, 'day', e.target.value)}>{WEEKDAYS.map((d) => <option key={d} value={d}>{d.slice(0, 1)}</option>)}</select>
          <input type="time" value={r.start} onChange={(e) => up(i, 'start', e.target.value)} />
          <input type="time" value={r.end} onChange={(e) => up(i, 'end', e.target.value)} />
          <input type="time" value={r.breakStart} onChange={(e) => up(i, 'breakStart', e.target.value)} />
          <input type="time" value={r.breakEnd} onChange={(e) => up(i, 'breakEnd', e.target.value)} />
          <button type="button" className="btn sm ghost" title="빼기" onClick={() => put(rows.filter((_, j) => j !== i))}>{scheduleHours(r)}h ✕</button>
        </div>
      ))}
      {rows.length < 7 && <button type="button" className="btn sm ghost" onClick={() => put([...rows, { day: WEEKDAYS[rows.length] ?? '월요일', start: '18:00', end: '22:00', breakStart: '20:00', breakEnd: '20:30' }])}>+ 요일 추가</button>}
    </div>
  );
}

function Preview({ blocks }: { blocks: Block[] }) {
  return (
    <div className="doc">
      {blocks.map((b, i) => {
        switch (b.k) {
          case 'title': return <div key={i}><h2>{b.t}</h2>{b.sub && <p className="sub">({b.sub})</p>}</div>;
          case 'h': return <h3 key={i}>{b.t}</h3>;
          case 'p': return <p key={i}>{b.t}</p>;
          case 'ol': return <div key={i} className="ol">{b.items.map((x, j) => <div key={j}><span>{b.labels[j]}</span>{x}</div>)}</div>;
          case 'table': return <table key={i}><tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, k) => (j === 0 ? <th key={k}>{c}</th> : <td key={k}>{c}</td>))}</tr>)}</tbody></table>;
          case 'date': return <p key={i} className="date">{b.t}</p>;
          case 'confirm': return <div key={i} className="party"><div>{b.lines.map((l) => <div key={l}>{l}</div>)}</div><span className="sig">(CCTV 동의 서명)</span></div>;
          case 'parties': return <div key={i}>{b.parties.map((p) => <div key={p.label} className="party"><b>{p.label}</b><div>{p.lines.map((l) => <div key={l}>{l}</div>)}</div><span className="sig">(서명)</span></div>)}</div>;
        }
      })}
    </div>
  );
}
