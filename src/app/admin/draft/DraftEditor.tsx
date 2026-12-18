'use client';
import { Fragment, useMemo, useRef, useState } from 'react';
import { calcRow, daysIn, kDate, kPeriod, NAESIN, SPECIAL, MEAL, taxSheetAoa, won, type Draft, type DraftRow, type LocalInfo } from '@/lib/draft';

const num = (v: string) => Number(v.replace(/[^\d]/g, '')) || 0;
const inp: React.CSSProperties = { border: '1px solid #d1d6db', borderRadius: 8, padding: '6px 8px', background: '#fff', font: 'inherit', fontSize: 13 };
const money: React.CSSProperties = { ...inp, width: 94, textAlign: 'right', fontVariantNumeric: 'tabular-nums' };

function Money({ value, onChange, disabled, title }: { value: number; onChange: (n: number) => void; disabled?: boolean; title?: string }) {
  return <input style={money} inputMode="numeric" value={value ? won(value) : ''} placeholder="0" disabled={disabled} title={title} onChange={(e) => onChange(num(e.target.value))} />;
}

/** 원장님 컴퓨터의 급여대장 엑셀에서 주민번호·계좌를 읽는다 (브라우저 안에서만, 서버로 보내지 않음) */
async function readLocal(file: File) {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const map = new Map<string, LocalInfo>();
  const s = (v: unknown) => (v == null ? '' : String(v).trim());
  for (const name of wb.SheetNames) {
    const g = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, defval: null, raw: false });
    const hi = g.findIndex((r) => r && r.some((c) => s(c) === '이름') && r.some((c) => s(c).includes('주민')));
    if (hi < 0) continue;
    const h = g[hi].map(s);
    const cN = h.indexOf('이름'), cR = h.findIndex((x) => x.includes('주민')), cA = h.indexOf('계좌번호'), cB = h.findIndex((x) => x.includes('급여') && x.includes('계좌'));
    for (const r of g.slice(hi + 1)) {
      const nm = s(r?.[cN]).replace(/\s/g, ''), rrn = s(r?.[cR]);
      if (!nm || !/^\d{6}-?\d{7}$/.test(rrn)) continue;
      const key = `${nm}|${rrn.slice(0, 6)}`;
      const cur = map.get(key) ?? {};
      const full = rrn.includes('-') ? rrn : `${rrn.slice(0, 6)}-${rrn.slice(6)}`;
      map.set(key, { rrn: cur.rrn ?? full, account: cur.account || (cA >= 0 ? s(r[cA]) : '') || undefined, bank: cur.bank || (cB >= 0 ? s(r[cB]) : '') || undefined });
    }
  }
  return map;
}

/** 근로는 근로끼리, 사업은 사업끼리 (엑셀 순서와 같게) */
function insertRow(rs: DraftRow[], row: DraftRow) {
  if (row.type === '사업') return [...rs, row];
  const at = rs.findIndex((r) => r.type === '사업');
  return at < 0 ? [...rs, row] : [...rs.slice(0, at), row, ...rs.slice(at)];
}

export default function DraftEditor({ initial, saved: savedInit, payroll }: { initial: Draft; saved: boolean; payroll: 'draft' | 'published' | null }) {
  const period = initial.period;
  const days = daysIn(period);
  const first = `${period}-01`, last = `${period}-${String(days).padStart(2, '0')}`;
  const [rows, setRows] = useState<DraftRow[]>(initial.rows);
  const [saved, setSaved] = useState(savedInit);
  const [dirty, setDirty] = useState(!savedInit);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const [local, setLocal] = useState<{ name: string; map: Map<string, LocalInfo> } | null>(null);
  const [adding, setAdding] = useState(false);
  const [openDates, setOpenDates] = useState<Set<string>>(new Set());
  const fileRef = useRef<HTMLInputElement>(null);

  const calcs = useMemo(() => rows.map((r) => calcRow(period, r)), [rows, period]);
  const on = rows.map((r, i) => ({ r, c: calcs[i] })).filter((x) => x.r.include);
  const sum = (f: (x: { r: DraftRow; c: ReturnType<typeof calcRow> }) => number) => on.reduce((a, x) => a + f(x), 0);
  const totals = { all: sum((x) => x.c.total), naesin: sum((x) => x.r.naesin), special: sum((x) => x.r.special), prorated: on.filter((x) => x.c.prorated).length };

  function set(i: number, patch: Partial<DraftRow>) { setDirty(true); setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r))); }
  function setExtra(i: number, j: number, patch: Partial<{ label: string; amount: number }>) {
    setDirty(true); setRows((rs) => rs.map((r, k) => (k === i ? { ...r, extras: r.extras.map((x, m) => (m === j ? { ...x, ...patch } : x)) } : r)));
  }

  async function save() {
    setBusy(true); setMsg({});
    const r = await fetch(`/api/admin/draft/${period}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rows, seededFrom: initial.seededFrom }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setMsg({ err: j.error ?? '저장하지 못했어요.' }); return false; }
    setDirty(false); setSaved(true); setMsg({ ok: '저장했어요.' });
    return true;
  }

  async function reset() {
    if (!confirm('이 달 정리 내용을 지우고 지난달 기준으로 다시 불러올까요?')) return;
    setBusy(true);
    await fetch(`/api/admin/draft/${period}`, { method: 'DELETE' });
    window.location.reload();
  }

  async function download() {
    const bad = on.filter((x) => x.c.problems.length);
    if (bad.length && !confirm(`확인이 필요한 사람이 ${bad.length}명 있어요 (${bad.map((x) => x.r.name).join(', ')}). 그래도 내려받을까요?`)) return;
    if (dirty && !(await save())) return;
    const XLSX = await import('xlsx');
    // 주민번호: 직원이 서명할 때 입력해 사이트에 암호화 보관된 번호 → 없으면 원장님 컴퓨터 엑셀(선택)에서
    const site: Record<string, string> = await fetch(`/api/admin/rrn?for=draft-${period}`).then((r) => (r.ok ? r.json() : { rrn: {} })).then((j) => j.rrn ?? {}).catch(() => ({}));
    const lookup = (r: DraftRow): LocalInfo | undefined => {
      const k = `${r.name.replace(/\s/g, '')}|${r.birth6}`;
      const li = local?.map.get(k);
      return site[k] ? { ...li, rrn: site[k] } : li;
    };
    const { aoa, pairs } = taxSheetAoa({ period, rows }, lookup);
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const nCols = aoa[2].length;
    const col = (c: number) => XLSX.utils.encode_col(c);
    const firstRow = 4, lastRow = aoa.length; // 엑셀 줄 번호 (1부터)
    // 월급여 신고 = 기본급 + 금액 칸 (원장님 엑셀처럼 수식)
    const amtCols = [8, ...Array.from({ length: pairs }, (_, k) => 10 + k * 2)];
    for (let r = firstRow; r <= lastRow; r++) {
      const cell = ws[`H${r}`];
      if (cell) { cell.f = `SUM(${amtCols.map((c) => `${col(c)}${r}`).join(',')})`; }
      for (const c of [7, ...amtCols]) { const x = ws[`${col(c)}${r}`]; if (x && x.t === 'n') x.z = '#,##0'; }
    }
    const tr = lastRow + 2;
    XLSX.utils.sheet_add_aoa(ws, [['', '', '', '', '', '', '인건비총계', { t: 'n', v: totals.all, f: `SUM(H${firstRow}:H${lastRow})`, z: '#,##0' } as unknown as number]], { origin: `A${tr}` });
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 5 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: nCols - 3 } }];
    const widths = [8, 6, 9, 16, 9, 13, 8, 13, 12, ...Array.from({ length: pairs }, () => [12, 11]).flat(), 25, 40];
    ws['!cols'] = widths.map((w) => ({ wch: w }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, kPeriod(period));
    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const url = URL.createObjectURL(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${kPeriod(period)}_급여대장_규장각주.xlsx`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    const missing = on.filter((x) => !lookup(x.r)?.rrn).map((x) => x.r.name);
    setMsg({ ok: missing.length
      ? `내려받았어요. 주민번호 뒷자리가 빈 사람 ${missing.length}명: ${missing.join(', ')} (엑셀에서 직접 채워 주세요)`
      : '내려받았어요. 주민번호·계좌까지 모두 채웠어요.' });
  }

  async function pickLocal(f?: File) {
    if (!f) return;
    setMsg({ ok: `${f.name} 읽는 중…` });
    try { const map = await readLocal(f); setLocal({ name: f.name, map }); setMsg({ ok: `${f.name}에서 ${map.size}명의 주민번호·계좌를 읽었어요. (이 컴퓨터 안에서만 읽고, 사이트에는 올리지 않아요)` }); }
    catch { setMsg({ err: '엑셀 파일을 읽지 못했어요.' }); }
    if (fileRef.current) fileRef.current.value = '';
  }

  function addPerson(fd: FormData) {
    const name = String(fd.get('name') ?? '').trim(), birth6 = String(fd.get('birth6') ?? '').trim();
    if (!name || !/^\d{6}$/.test(birth6)) { setMsg({ err: '이름과 생년월일 6자리를 넣어 주세요.' }); return; }
    if (rows.some((r) => r.name === name && r.birth6 === birth6)) { setMsg({ err: `${name} 님은 이미 목록에 있어요.` }); return; }
    const type = fd.get('type') === '근로' ? '근로' as const : '사업' as const;
    const start = String(fd.get('start') ?? '') || undefined;
    setDirty(true);
    setRows((rs) => insertRow(rs, {
      key: `new-${birth6}-${name}`, name, birth6, type, role: String(fd.get('role') ?? '').trim() || '강사',
      joinDate: start ? kDate(start) : undefined, start: start && start >= first && start <= last ? start : undefined,
      monthly: num(String(fd.get('monthly') ?? '')), meal: type === '근로' ? num(String(fd.get('meal') ?? '')) : 0,
      naesin: 0, special: 0, extras: [], include: true,
    }));
    setAdding(false); setMsg({ ok: `${name} 님을 넣었어요. 저장을 눌러 주세요.` });
  }

  return (
    <>
      <div className="pt-stats">
        <div className="stat"><p>이번 달 인원</p><b>{on.length}명</b> <span className="muted">근로 {on.filter((x) => x.r.type === '근로').length} · 사업 {on.filter((x) => x.r.type === '사업').length}</span></div>
        <div className="stat"><p>인건비 총계 (월급여 신고 합계)</p><b>{won(totals.all)}원</b></div>
        <div className="stat"><p>{NAESIN} · {SPECIAL}</p><b>{won(totals.naesin)} · {won(totals.special)}원</b></div>
        <div className="stat"><p>일할 계산</p><b>{totals.prorated}명</b> <span className="muted">{days}일 기준</span></div>
      </div>

      {msg.err && <div className="err" style={{ marginTop: 12 }}>{msg.err}</div>}
      {msg.ok && <div className="okmsg" style={{ marginTop: 12 }}>{msg.ok}</div>}

      <div className="card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className="btn sm" onClick={save} disabled={busy || !dirty}>{busy ? '저장 중…' : dirty ? '저장' : '저장됨'}</button>
        <button className="btn sm" onClick={download} disabled={busy} style={{ background: '#1f7a4d' }}>세무사 양식 엑셀 내려받기</button>
        <label className="btn sm ghost" style={{ cursor: 'pointer' }}>
          {local ? `주민번호: ${local.name}` : '주민번호·계좌 채울 엑셀 고르기 (선택)'}
          <input ref={fileRef} type="file" accept=".xlsx,.xls" hidden onChange={(e) => pickLocal(e.target.files?.[0])} />
        </label>
        <span style={{ flex: 1 }} />
        {saved && <button className="btn sm ghost" onClick={reset} disabled={busy}>지난달 기준으로 다시 불러오기</button>}
      </div>
      <p className="muted" style={{ margin: '6px 2px 0' }}>
        주민번호는 직원이 계약서에 서명할 때 입력한 번호(암호화 보관)로 자동으로 채워요. 아직 입력하지 않은 직원이나 계좌번호는 원장님 컴퓨터의 급여대장 엑셀(26년_급여대장_규장각주.xlsx)을 고르면 그 안의 값으로 채워요. 엑셀 파일은 이 화면 안에서만 읽고 어디에도 올리지 않아요.
        {initial.seededFrom && !saved && <><br />처음 여는 달이라 <b>{initial.seededFrom}</b> 기준으로 채웠어요. 수당은 0원에서 시작해요.</>}
      </p>

      <div className="card" style={{ padding: 0, overflow: 'auto' }}>
        <table className="t" style={{ fontSize: 13 }}>
          <thead>
            <tr>
              <th /><th>이름 · 구분</th><th className="n">월급여<br /><span className="muted">한 달 전체</span></th><th className="n">그중<br /><span className="muted">{MEAL}</span></th><th>근무 기간</th>
              <th className="n">월기본급여</th><th className="n">{NAESIN}<br /><span className="muted">내신기간 추가근무</span></th><th className="n">{SPECIAL}<br /><span className="muted">방학 특강</span></th><th>다른 항목</th><th className="n">월급여 신고</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const c = calcs[i];
              return (
                <Fragment key={r.key}>
                  <tr style={{ opacity: r.include ? 1 : 0.45, verticalAlign: 'top' }}>
                    <td><input type="checkbox" checked={r.include} title="이번 달 명단에 넣기" onChange={(e) => set(i, { include: e.target.checked })} /></td>
                    <td style={{ minWidth: 140 }}>
                      <b>{r.name}</b> <span className="muted">{r.birth6}</span>
                      <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                        <input style={{ ...inp, width: 70 }} value={r.role} onChange={(e) => set(i, { role: e.target.value })} title="직책 (엑셀 NO 칸)" />
                        <select style={inp} value={r.type} onChange={(e) => set(i, { type: e.target.value as DraftRow['type'] })}>
                          <option value="근로">근로</option><option value="사업">사업</option>
                        </select>
                      </div>
                      {r.from === 'parttime' && <span className="badge blue" style={{ marginTop: 4 }}>파트타이머 조교 근무 기록</span>}
                    </td>
                    <td className="n"><Money value={r.monthly} onChange={(n) => set(i, { monthly: n })} disabled={r.from === 'parttime'} title={r.from === 'parttime' ? '파트타이머 조교 근무 기록에서 계산한 금액이에요' : undefined} /></td>
                    <td className="n">{r.type === '근로' ? <Money value={r.meal} onChange={(n) => set(i, { meal: n })} /> : <span className="muted">-</span>}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {r.from === 'parttime' ? <span className="muted">근무 기록대로</span>
                        : !r.start && !r.end && !openDates.has(r.key)
                          ? <button className="btn sm ghost" style={{ padding: '4px 8px' }} title="중간 입사·퇴사면 눌러서 날짜를 넣어요" onClick={() => setOpenDates((s) => new Set(s).add(r.key))}>한 달 전체 ✎</button>
                          : <>
                            <input type="date" style={inp} min={first} max={last} value={r.start ?? ''} onChange={(e) => set(i, { start: e.target.value || undefined, joinDate: e.target.value && !r.joinDate ? kDate(e.target.value) : r.joinDate })} title="중간 입사면 첫 근무일" />
                            <div className="muted" style={{ fontSize: 11 }}>~ 마지막 근무일</div>
                            <input type="date" style={inp} min={first} max={last} value={r.end ?? ''} onChange={(e) => set(i, { end: e.target.value || undefined })} title="중간 퇴사면 마지막 근무일" />
                          </>}
                    </td>
                    <td className="n" style={{ fontVariantNumeric: 'tabular-nums' }}>{won(c.base)}{c.meal ? <div className="muted">+ {MEAL} {won(c.meal)}</div> : null}</td>
                    <td className="n"><Money value={r.naesin} onChange={(n) => set(i, { naesin: n })} /></td>
                    <td className="n"><Money value={r.special} onChange={(n) => set(i, { special: n })} /></td>
                    <td style={{ minWidth: 110 }}>
                      {r.extras.map((x, j) => (
                        <div key={j} style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
                          <input style={{ ...inp, width: 96 }} placeholder="항목 이름" value={x.label} onChange={(e) => setExtra(i, j, { label: e.target.value })} />
                          <Money value={x.amount} onChange={(n) => setExtra(i, j, { amount: n })} />
                          <button className="btn sm ghost" style={{ padding: '4px 8px' }} onClick={() => set(i, { extras: r.extras.filter((_, m) => m !== j) })}>×</button>
                        </div>
                      ))}
                      <button className="btn sm ghost" style={{ padding: '4px 8px' }} onClick={() => set(i, { extras: [...r.extras, { label: '', amount: 0 }] })}>+ 항목</button>
                    </td>
                    <td className="n" style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{won(c.total)}</td>
                  </tr>
                  {(c.note || (r.include && c.problems.length > 0)) && (
                    <tr style={{ opacity: r.include ? 1 : 0.45 }}>
                      <td />
                      <td colSpan={9} style={{ paddingTop: 0, borderTop: 'none' }}>
                        {c.note && <span className="badge blue" style={{ marginRight: 6 }}>일할 계산</span>}
                        {c.note && <span className="muted">{c.note} → 기본급 {won(c.base)}원{c.meal ? `, ${MEAL} ${won(c.meal)}원` : ''} (10원 미만 버림)</span>}
                        {r.include && c.problems.map((p) => <span key={p} className="badge warn" style={{ marginLeft: 6 }}>{p}</span>)}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="card">
        {!adding ? <button className="btn sm ghost" onClick={() => setAdding(true)}>+ 새로 들어온 사람 넣기</button> : (
          <form action={addPerson}>
            <b>새로 들어온 사람</b>
            <p className="muted" style={{ margin: '4px 0 10px' }}>입사일이 이 달 중간이면 월급을 자동으로 일할 계산해요. 직원 계정은 명세서를 공개할 때 만들어져요.</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input name="name" placeholder="이름" required style={{ ...inp, width: 90 }} />
              <input name="birth6" placeholder="생년월일 6자리" pattern="\d{6}" inputMode="numeric" required style={{ ...inp, width: 120 }} />
              <select name="type" style={inp} defaultValue="근로"><option value="근로">근로 (4대보험)</option><option value="사업">사업 (3.3%)</option></select>
              <input name="role" placeholder="직책 (강사)" style={{ ...inp, width: 90 }} />
              <label className="muted">입사일 <input name="start" type="date" style={inp} /></label>
              <input name="monthly" placeholder="월급여 (한 달 전체)" inputMode="numeric" style={{ ...inp, width: 140 }} />
              <input name="meal" placeholder="그중 식대" inputMode="numeric" defaultValue="200,000" style={{ ...inp, width: 120 }} />
              <button className="btn sm">넣기</button>
              <button type="button" className="btn sm ghost" onClick={() => setAdding(false)}>닫기</button>
            </div>
          </form>
        )}
      </div>

      <div className="card muted" style={{ lineHeight: 1.7 }}>
        <b style={{ color: 'var(--ink)' }}>다음 순서</b><br />
        1. 위 엑셀을 세무사에게 보내요.<br />
        2. 세무사 급여대장·사업소득지급대장 PDF를 받으면 <a href={`/admin/upload?p=${period}`}>자료 올리기</a>에서 PDF만 올리면 돼요. ① 엑셀 칸을 비워 두면 이 정리본을 그대로 써요.
        {payroll && <><br />이 달 명세서는 이미 {payroll === 'published' ? '공개 중' : '만들어져 있어요 (비공개)'}. 다시 올리면 새 내용으로 바뀌어요.</>}
      </div>
    </>
  );
}
