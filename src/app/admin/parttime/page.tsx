import Link from 'next/link';
import { requireStaffReady } from '@/lib/auth';
import { getEmployees, getPayroll } from '@/lib/data';
import { CHECK_REQUEST_TEXT, checkExempt, checkState, isPartTime, payFor } from '@/lib/parttime';
import CopyText from '@/components/CopyText';
import { hShort, nextPeriod, periodLabel, prevPeriod, sheetFlags, sortEntries, STATUS_LABEL, todayKST, won } from '@/lib/timesheet';
import { addPartTimer, setAccount, setChecks, setPartTime, setWage } from '@/app/actions/parttime';
import ConfirmButton from '../employees/ConfirmButton';
import SheetPanel, { SendButton } from './SheetPanel';
import ResignControls, { ResignBadge } from '../employees/ResignControls';

export const dynamic = 'force-dynamic';

export default async function PartTimePage({ searchParams }: { searchParams: Promise<{ p?: string; e?: string }> }) {
  const { role } = await requireStaffReady();
  const isAdmin = role === 'admin';
  const sp = await searchParams;
  const today = todayKST();
  const cur = today.slice(0, 7);
  const period = sp.p && /^\d{4}-\d{2}$/.test(sp.p) ? sp.p : cur;
  const all = await getEmployees();
  const pts = all.filter((e) => isPartTime(e)).sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'ko'));
  // 실장님 계정에는 파트타이머 조교가 아닌 직원은 이름도 보이지 않아요
  const others = isAdmin ? all.filter((e) => e.active && !isPartTime(e)).sort((a, b) => a.name.localeCompare(b.name, 'ko')) : [];
  const rows = await Promise.all(pts.map(async (e) => {
    const r = await payFor(e, period);
    return { e, ...r, flags: sheetFlags(period, r.sheet.entries, r.calc) };
  }));
  const active = rows.filter((r) => r.e.active);
  const count = (s: string) => active.filter((r) => r.sheet.status === s && (s !== 'draft' || r.sheet.entries.length)).length;
  const empty = active.filter((r) => !r.sheet.entries.length).length;
  const sumMin = active.reduce((s, r) => s + r.calc.minutes, 0);
  const sumGross = active.reduce((s, r) => s + (r.wage.wage ? r.calc.gross : 0), 0);
  const approved = active.filter((r) => r.sheet.status === 'approved');
  const pr = isAdmin ? await getPayroll(period) : null;
  const checkTodo = pts.filter((e) => e.active).map((e) => ({ e, c: checkState(e, today).filter((x) => x.status !== 'ok') })).filter((x) => x.c.length);
  const sel = rows.find((r) => r.e.id === sp.e);
  const q = (p: string, e?: string) => `/admin/parttime?p=${p}${e ? `&e=${e}` : ''}`;

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1 className="page">파트타이머 조교 근무 · {periodLabel(period)}</h1>
          <span className="muted">파트타이머 조교가 휴대폰으로 넣은 근무 기록이에요. 시급은 각자의 ③ 시간제 조교 · ⑥ 관리형 학습관 근로계약서에서 가져와요.{!isAdmin && ' 확인 완료한 급여는 원장님이 명세서에 넣어요.'}</span>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <CopyText text={CHECK_REQUEST_TEXT} label="범죄경력 조회 안내 문구 복사 (카톡용)" />
          <a className="btn sm ghost" href={`/api/admin/parttime/${period}`}>엑셀로 내려받기</a>
          {isAdmin && <SendButton period={period} approved={approved.length} published={pr?.status === 'published'} />}
        </div>
      </div>
      <div className="chips">
        <Link className="chip" href={q(prevPeriod(period))}>‹ {periodLabel(prevPeriod(period))}</Link>
        <span className="chip on">{periodLabel(period)}</span>
        {period < cur && <Link className="chip" href={q(nextPeriod(period))}>{periodLabel(nextPeriod(period))} ›</Link>}
      </div>

      {checkTodo.length > 0 && (
        <div className="warn" style={{ marginBottom: 12 }}>
          <b>범죄경력 조회를 해 주세요.</b> 학원은 채용 전에 성범죄 경력과 아동학대 범죄전력을 꼭 조회해야 하고, 안 하면 과태료가 나와요. 1년이 지나면 다시 조회해 두는 게 좋아요.
          <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {checkTodo.map(({ e, c }) => <Link key={e.id} className="badge red" href={q(period, e.id) + '#checks'}>{e.name}: {c.map((x) => `${x.label} ${x.status === 'missing' ? '안 함' : '1년 지남'}`).join(', ')}</Link>)}
          </div>
          <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <CopyText text={CHECK_REQUEST_TEXT} label="조회 안내 카톡 문구 복사" className="btn sm" />
            <span className="muted sm">파트타이머 조교에게 보내면 본인이 crims.police.go.kr에서 신청·승인해요.</span>
          </div>
        </div>
      )}

      <div className="pt-stats">
        <div className="stat"><p>파트타이머 조교</p><b>{active.length}명</b></div>
        <div className="stat"><p>제출 · 확인 완료</p><b>{count('submitted')} · {count('approved')}명</b> <span className="muted">작성 중 {count('draft')} · 기록 없음 {empty}</span></div>
        <div className="stat"><p>총 근무시간</p><b>{hShort(sumMin)}</b></div>
        <div className="stat"><p>파트타이머 조교 급여 합계 (세전)</p><b>{won(sumGross)}원</b></div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'auto' }}>
        <table className="t">
          <thead><tr><th>이름</th><th className="n">시급</th><th className="n">근무일</th><th className="n">시간</th><th className="n">주휴수당</th><th className="n">급여(세전)</th><th>상태</th><th>급여 계좌</th><th>범죄경력 조회</th><th>확인할 것</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={10} className="muted">아직 파트타이머 조교가 없어요. 아래에서 추가하거나, ③ 시간제 조교 계약서를 만들면 자동으로 들어와요.</td></tr>}
            {rows.map((r) => (
              <tr key={r.e.id} className={sel?.e.id === r.e.id ? 'sel' : ''} style={{ opacity: r.e.active ? 1 : 0.5 }}>
                <td><Link href={q(period, r.e.id)}><b>{r.e.name}</b></Link><ResignBadge e={r.e} /></td>
                <td className="n">{r.wage.wage ? <>{won(r.wage.wage)}{r.wage.source === 'manual' && <span className="muted"> 직접</span>}</> : <span className="badge red">시급 없음</span>}</td>
                <td className="n">{r.calc.days || '-'}</td>
                <td className="n">{r.calc.minutes ? hShort(r.calc.minutes) : '-'}</td>
                <td className="n">{r.calc.minutes ? won(r.calc.holidayPay) : '-'}</td>
                <td className="n">{r.calc.minutes && r.wage.wage ? won(r.calc.gross) : '-'}</td>
                <td>{!r.sheet.entries.length ? <span className="badge">기록 없음</span>
                  : <span className={`badge ${r.sheet.status === 'approved' ? 'ok' : r.sheet.status === 'submitted' ? 'blue' : ''}`}>{STATUS_LABEL[r.sheet.status]}</span>}
                  {r.sheet.sentAt && r.sheet.status === 'approved' && <span className="muted"> · 명세서 반영</span>}</td>
                <td style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{r.e.account ? <>{r.e.bank} {r.e.account}</> : <span className="badge warn">계좌 없음</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{checkExempt(r.e) ? <span className="muted">-</span> : (() => { const c = checkState(r.e, today); const bad = c.filter((x) => x.status !== 'ok');
                  return bad.length ? <span className="badge red">{bad.some((x) => x.status === 'missing') ? '조회 안 함' : '다시 조회'}</span> : <span className="badge ok">조회 완료</span>; })()}</td>
                <td style={{ maxWidth: 300 }}>{r.flags.slice(0, 2).map((f) => <span key={f} className={`badge ${/이른|겹|퇴근|오지/.test(f) ? 'red' : 'warn'}`} style={{ margin: '0 4px 4px 0' }}>{f}</span>)}
                  {r.flags.length > 2 && <span className="muted">외 {r.flags.length - 2}건</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {sel && (
        <div className="card">
          <SheetPanel key={`${sel.e.id}-${period}`} empId={sel.e.id} name={sel.e.name} period={period} entries={sortEntries(sel.sheet.entries)}
            status={sel.sheet.status} submittedAt={sel.sheet.submittedAt} returnMemo={sel.sheet.returnMemo} flags={sel.flags}
            wage={sel.wage.wage} wageSource={sel.wage.source} contractName={sel.wage.contractName} contractSigned={sel.wage.contractSigned} calc={sel.calc} />
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
            <form action={setWage} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input type="hidden" name="id" value={sel.e.id} />
              <span className="muted">{sel.wage.source === 'contract' ? '계약서 시급이 우선이에요. 계약서가 없는 달에 쓸 시급:' : '계약서가 없어서 쓸 시급:'}</span>
              <input name="wage" defaultValue={sel.e.hourlyWage ?? ''} placeholder="예: 10320" inputMode="numeric" style={{ width: 110, border: '1px solid #d1d6db', borderRadius: 8, padding: '6px 8px' }} />
              <button className="btn sm ghost">시급 저장</button>
            </form>
            <span style={{ flex: 1 }} />
            {sel.e.active && <Link className="btn sm ghost" href={`/admin/contracts/new?emp=${sel.e.id}`}>③ 계약서 쓰기</Link>}
            <ResignControls e={sel.e} isAdmin={isAdmin} />
            {isAdmin && <form action={setPartTime}><input type="hidden" name="id" value={sel.e.id} /><input type="hidden" name="on" value="0" />
              <ConfirmButton msg={`${sel.e.name} 님을 파트타이머 조교 목록에서 뺄까요? (근무 기록은 지워지지 않아요)`} className="btn sm ghost">파트타이머 조교 목록에서 빼기</ConfirmButton></form>}
          </div>
          <div className="grid2" style={{ marginTop: 12 }}>
            <form action={setAccount} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input type="hidden" name="id" value={sel.e.id} />
              <span className="muted">급여 계좌</span>
              <input name="bank" defaultValue={sel.e.bank ?? ''} placeholder="은행" style={{ width: 90, border: '1px solid #d1d6db', borderRadius: 8, padding: '6px 8px' }} />
              <input name="account" defaultValue={sel.e.account ?? ''} placeholder="계좌번호" inputMode="numeric" style={{ width: 160, border: '1px solid #d1d6db', borderRadius: 8, padding: '6px 8px' }} />
              <button className="btn sm ghost">계좌 저장</button>
            </form>
            {!checkExempt(sel.e) && <form id="checks" action={setChecks} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input type="hidden" name="id" value={sel.e.id} />
              <span className="muted">범죄경력 조회한 날</span>
              {checkState(sel.e, today).map((c) => (
                <label key={c.key} style={{ display: 'inline-flex', gap: 4, alignItems: 'center', fontSize: 13 }}>
                  {c.label}
                  <input type="date" name={c.key} defaultValue={c.date ?? ''} max={today} style={{ border: '1px solid #d1d6db', borderRadius: 8, padding: '4px 6px' }} />
                  {c.status !== 'ok' && <span className="badge red">{c.status === 'missing' ? '안 함' : '1년 지남'}</span>}
                </label>
              ))}
              <button className="btn sm ghost">조회 기록 저장</button>
              <CopyText text={CHECK_REQUEST_TEXT} label="안내 문구 복사" />
            </form>}
          </div>
        </div>
      )}

      <div className="grid2" style={{ marginTop: 12 }}>
        <form action={addPartTimer} className="card" style={{ marginTop: 0 }}>
          <b>새 파트타이머 조교 추가</b>
          <p className="muted" style={{ margin: '4px 0 10px' }}>아이디는 생년월일 6자리, 처음 비밀번호는 1234567이에요. 추가한 뒤 이름을 눌러 ③ 조교 계약서를 쓰면 시급이 자동으로 들어가요. 채용 전에 범죄경력 조회도 꼭 해 주세요.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input name="name" placeholder="이름" required style={{ flex: '1 1 90px', border: '1px solid #d1d6db', borderRadius: 10, padding: 10 }} />
            <input name="birth6" placeholder="생년월일 6자리" pattern="\d{6}" inputMode="numeric" required style={{ flex: '1 1 120px', border: '1px solid #d1d6db', borderRadius: 10, padding: 10 }} />
            <input name="wage" placeholder="시급 (계약서 없을 때)" inputMode="numeric" style={{ flex: '1 1 130px', border: '1px solid #d1d6db', borderRadius: 10, padding: 10 }} />
            <button className="btn sm">추가</button>
          </div>
        </form>
        {others.length > 0 && (
          <form action={setPartTime} className="card" style={{ marginTop: 0 }}>
            <b>이미 있는 직원을 파트타이머 조교로 표시</b>
            <p className="muted" style={{ margin: '4px 0 10px' }}>표시하면 그 직원 휴대폰에 '근무 기록' 탭이 생겨요.</p>
            <input type="hidden" name="on" value="1" />
            <div style={{ display: 'flex', gap: 8 }}>
              <select name="id" style={{ flex: 1, border: '1px solid #d1d6db', borderRadius: 10, padding: 10, background: '#fff' }}>
                {others.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.role})</option>)}
              </select>
              <button className="btn sm ghost">파트타이머 조교로 표시</button>
            </div>
          </form>
        )}
      </div>
    </>
  );
}
