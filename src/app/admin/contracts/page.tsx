import Link from 'next/link';
import { headers } from 'next/headers';
import { randomUUID } from 'crypto';
import { requireStaffReady } from '@/lib/auth';
import { canManage, checkState } from '@/lib/parttime';
import { getEmployees } from '@/lib/data';
import { getSettings } from '@/lib/settings';
import { mailConfigured } from '@/lib/mail';
import { getMailLog } from '@/lib/mailStore';
import { bounceSourceName, runBounceCheck, BOUNCE_INTERVAL_MS } from '@/lib/bounceCheck';
import { historyRows, latestByRecipient, legacyRows, PROBLEM, STATUS_LABEL, STATUS_TONE, type HistoryRow, type MailStatus, type Recipient } from '@/lib/mailLog';
import { cancelSignRequest } from '@/app/actions/admin';
import { checkBouncesNow, markDelivered, resendContract, updateEmployeeEmail } from '@/app/actions/contracts';
import SignLink from '../employees/SignLink';
import ConfirmButton from '../employees/ConfirmButton';
import SubmitOnce from './SubmitOnce';

export const dynamic = 'force-dynamic';
const kdt = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ').replace(/-/g, '.');
const kdts = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 19).replace('T', ' ').replace(/-/g, '.');
const WHO: Record<Recipient, string> = { employee: '직원', admin: '보관용' };
const KIND: Record<string, string> = { request: '서명 요청', signed: '서명 직후 자동', resend: '다시 보내기' };

type Filter = 'all' | 'problem' | 'bounced' | 'failed' | 'pending';
const FILTERS: { key: Filter; label: string; alert?: boolean }[] = [
  { key: 'all', label: '전체' },
  { key: 'problem', label: '이메일 문제', alert: true },
  { key: 'bounced', label: '반송', alert: true },
  { key: 'failed', label: '발송 실패·주소 오류', alert: true },
  { key: 'pending', label: '서명 기다리는 중' },
];

function Badge({ s, legacy }: { s: MailStatus; legacy?: boolean }) {
  return <span className={`badge ${STATUS_TONE[s]}`}>{STATUS_LABEL[s]}{legacy && s === 'accepted' ? ' (이전 기록)' : ''}</span>;
}

export default async function Contracts({ searchParams }: { searchParams: Promise<{ f?: string; msg?: string; err?: string; fix?: string; fixFor?: string }> }) {
  const { role } = await requireStaffReady();
  const sp = await searchParams;
  const filter = (FILTERS.some((x) => x.key === sp.f) ? sp.f : 'all') as Filter;
  const isAdmin = role === 'admin';
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('x-forwarded-host') ?? h.get('host')}`;
  // 화면을 열 때 5분이 지났으면 반송 확인을 한 번 돈다 (자동 스케줄러가 없을 때의 보조 수단)
  const src = bounceSourceName();
  if (src) {
    const lc = (await getMailLog()).lastCheck;
    if (!lc || Date.now() - Date.parse(lc.at) >= BOUNCE_INTERVAL_MS) await Promise.race([runBounceCheck().catch(() => null), new Promise((r) => setTimeout(r, 8000))]);
  }
  const [emps, set, log] = await Promise.all([getEmployees(), getSettings(), getMailLog()]);
  const mailOn = mailConfigured();

  // 실장님 계정에는 파트타이머 조교 계약서만 보여요
  const all = emps.filter((e) => canManage(role, e)).flatMap((e) => (e.signRequests ?? []).filter((r) => r.status !== 'cancelled').map((r) => {
    const attempts = log.attempts.filter((a) => a.reqId === r.id && (isAdmin || a.recipient === 'employee'));
    const legacy = legacyRows(r.id, r.mails, e.email, set.adminEmail, log.legacy).filter((x) => isAdmin || x.recipient === 'employee');
    const latest = latestByRecipient(attempts, legacy);
    const hist = historyRows(attempts, legacy);
    const states = Object.values(latest).map((x) => x!.status);
    return { e, r, latest, hist, bad: states.some((s) => PROBLEM.includes(s)), bounced: states.includes('bounced'), failed: states.some((s) => s === 'failed' || s === 'invalid') };
  })).sort((a, b) => b.r.createdAt.localeCompare(a.r.createdAt));
  const pick = (f: Filter) => all.filter((x) => f === 'all' || (f === 'problem' && x.bad) || (f === 'bounced' && x.bounced) || (f === 'failed' && x.failed) || (f === 'pending' && x.r.status === 'pending'));
  const rows = pick(filter);
  const fixEmp = sp.fixFor ? emps.find((e) => e.id === sp.fixFor) : undefined;

  const statusLine = (who: Recipient, x: HistoryRow | undefined, addr: string | undefined) => (
    <div className="ml-line" key={who}>
      <span className="who">{WHO[who]}</span>
      {x ? <Badge s={x.status} legacy={x.legacy} /> : <Badge s="unsent" />}
      <span className="to">{x?.to || addr || '주소 없음'}</span>
      {x && <span className="muted sm">{kdt(x.attempt?.updatedAt ?? x.at)}</span>}
    </div>
  );

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <h1 className="page">{isAdmin ? '전자계약서' : '파트타이머 조교 계약서'}</h1>
        <Link className="btn" href="/admin/contracts/new">+ 새 계약서 만들기</Link>
      </div>
      {sp.msg && <div className="okmsg" role="status">{sp.msg}</div>}
      {sp.err && <div className="err" role="alert">{sp.err}
        {sp.fix && fixEmp && <form action={updateEmployeeEmail} style={{ marginTop: 6 }}>
          <input type="hidden" name="id" value={fixEmp.id} /><input type="hidden" name="email" value={sp.fix} /><input type="hidden" name="f" value={filter} />
          <SubmitOnce className="btn sm" pendingText="고치는 중…">{sp.fix} 로 고치기</SubmitOnce></form>}
      </div>}
      {!mailOn && <div className="warn" style={{ marginBottom: 12 }}>이메일 발송 설정이 아직 안 되어 있어요. 계약서 만들기와 카톡 서명 링크는 지금 바로 쓸 수 있고, 이메일은 설정 후 자동으로 나가요.</div>}
      {mailOn && isAdmin && !set.adminEmail && <div className="warn" style={{ marginBottom: 12 }}>원장님 보관용 이메일이 없어요. <Link href="/admin/settings">설정</Link>에서 등록하면 서명 완료본을 받아 보실 수 있어요.</div>}

      <div className="ml-checkbar">
        <span>
          {src
            ? <>반송 자동 확인: 5분 간격 ({src === 'mock' ? '시험용' : 'Gmail'}) · 마지막 확인 {log.lastCheck ? `${kdt(log.lastCheck.at)}${log.lastCheck.ok ? '' : ` (실패: ${log.lastCheck.error})`}` : '아직 없음'}</>
            : <><b>반송 자동 확인이 꺼져 있어요.</b> 지금은 Gmail(SMTP) 서버가 받아 갔는지까지만 알 수 있고, 반송은 표시되지 않아요.</>}
        </span>
        {src && <form action={checkBouncesNow}><input type="hidden" name="f" value={filter} /><SubmitOnce className="btn sm ghost" pendingText="확인 중…">지금 반송 확인</SubmitOnce></form>}
      </div>

      <nav className="ml-tabs" aria-label="계약서 거르기">
        {FILTERS.map((f) => <Link key={f.key} href={f.key === 'all' ? '/admin/contracts' : `/admin/contracts?f=${f.key}`} className={`${filter === f.key ? 'on' : ''} ${f.alert && pick(f.key).length ? 'alert' : ''}`}>{f.label}<span className="c">{pick(f.key).length}</span></Link>)}
      </nav>

      <div className="card" style={{ padding: 0, overflow: 'auto' }}>
        <table className="t">
          <thead><tr><th>직원</th><th>계약서</th><th>서명 상태</th><th>이메일 상태</th><th>PDF</th><th>보내기</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className="muted">{filter === 'all' ? '아직 만든 계약서가 없어요.' : '해당하는 계약서가 없어요.'}</td></tr>}
            {rows.map(({ e, r, latest, hist, bad }) => {
              const tokenE = randomUUID(), probs = Object.values(latest).filter((x) => x && PROBLEM.includes(x.status)) as HistoryRow[];
              return (
                <tr key={r.id} id={`c-${r.id}`} className={bad ? 'mail-bad' : ''}>
                  <td className="nm"><b>{e.name}</b><div className="muted sm">{e.email ?? '이메일 없음'}</div>
                    {!isAdmin && checkState(e, today).some((c) => c.status !== 'ok') && <Link className="badge red" href={`/admin/parttime?e=${e.id}#checks`}>범죄경력 조회 필요</Link>}
                    <details className="ml-edit"><summary>이메일 주소 고치기</summary>
                      <form action={updateEmployeeEmail} style={{ display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
                        <input type="hidden" name="id" value={e.id} /><input type="hidden" name="req" value={r.id} /><input type="hidden" name="f" value={filter} />
                        <input name="email" type="email" defaultValue={e.email ?? ''} required aria-label={`${e.name} 이메일`} />
                        <SubmitOnce className="btn sm ghost" pendingText="확인 중…">확인 후 저장</SubmitOnce>
                      </form>
                    </details>
                  </td>
                  <td style={{ minWidth: 180 }}>{r.form?.title ?? r.name}<div className="muted sm">만든 날 {kdt(r.createdAt)}{r.form ? '' : ' · 파일 업로드'}</div></td>
                  <td>{r.status === 'signed'
                    ? <><span className="badge ok">서명 완료<br />{kdt(r.signedAt!)}</span><br /><span className={`badge ${r.cctv ? 'ok' : 'warn'}`}>{r.cctv?.agree ? 'CCTV 동의 서명' : r.cctv ? 'CCTV 안내 확인' : 'CCTV 확인 전'}</span></>
                    : <span className="badge warn">서명 기다리는 중</span>}</td>
                  <td style={{ minWidth: 230 }}>
                    {r.status !== 'signed' ? <span className="muted sm">서명이 끝나면 최종본을 보내요</span> : <>
                      {statusLine('employee', latest.employee, e.email)}
                      {isAdmin && statusLine('admin', latest.admin, set.adminEmail)}
                      {probs.map((x) => (
                        <div className="ml-alert" key={x.key} role="alert">
                          <b>{x.status === 'bounced' ? '⚠ 이메일이 반송됐어요' : x.status === 'delayed' ? '이메일 전달이 늦어지고 있어요' : x.status === 'invalid' ? '⚠ 주소 오류로 보내지 않았어요' : '⚠ 이메일을 보내지 못했어요'}</b> ({WHO[x.recipient as Recipient]} {x.to})
                          <br />{x.attempt?.bounce ? `${kdts(x.attempt.bounce.at)} · ` : ''}사유: {x.note ?? '알 수 없음'}
                          {x.status !== 'delayed' && <><br />주소를 확인해 고친 뒤 &apos;다시 보내기&apos;를 눌러 주세요. 계약서 서명은 그대로 유효해요.</>}
                        </div>
                      ))}
                    </>}
                    {hist.length > 0 && <details className="ml-hist"><summary>발송 이력 {hist.length}건</summary>
                      <ol className="ml-list">
                        {hist.map((x) => (
                          <li key={x.key}>
                            <div className="ml-head"><Badge s={x.status} legacy={x.legacy} /> <b>{kdts(x.at)}</b> · {KIND[x.kind] ?? x.kind}{x.attempt?.by && x.attempt.by !== 'system' ? ` · ${x.attempt.by === 'admin' ? '원장님' : '실장님'}` : ''}</div>
                            <div>{x.recipient === '?' ? '' : `${WHO[x.recipient]} `}{x.to || '-'}</div>
                            {x.note && <div className="muted">{x.note}</div>}
                            {x.attempt && <>
                              {x.attempt.events.length > 1 && <div className="muted">{x.attempt.events.map((ev) => `${kdts(ev.at).slice(11)} ${STATUS_LABEL[ev.status]}`).join(' → ')}</div>}
                              {x.attempt.messageId && <div><code>Message-ID {x.attempt.messageId}</code></div>}
                              {x.attempt.pdf?.sha256 && <div><code>PDF SHA-256 {x.attempt.pdf.sha256.slice(0, 16)}… {x.attempt.pdf.expectedSha256 ? (x.attempt.pdf.expectedSha256 === x.attempt.pdf.sha256 ? '(서명본 원본과 같음)' : '(원본과 다름!)') : ''}</code></div>}
                              {['accepted', 'unconfirmed', 'delayed'].includes(x.status) && (isAdmin || x.recipient === 'employee') &&
                                <form action={markDelivered} style={{ marginTop: 4 }}><input type="hidden" name="attempt" value={x.attempt.id} /><input type="hidden" name="req" value={r.id} /><input type="hidden" name="f" value={filter} />
                                  <SubmitOnce className="btn sm ghost" pendingText="저장 중…" confirmMsg="받는 사람이 이메일을 받았다고 확인해 주었나요?">받음 확인</SubmitOnce></form>}
                            </>}
                          </li>
                        ))}
                      </ol>
                    </details>}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {r.status === 'signed' && r.signedFile
                      ? <a className="btn sm" href={`/api/contract/${e.id}/${encodeURIComponent(r.signedFile)}?dl=1`}>서명본 받기</a>
                      : <a className="btn sm ghost" href={`/api/sign/${r.id}/file?dl=1`}>PDF 받기</a>}
                  </td>
                  <td style={{ minWidth: 220 }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {r.status === 'pending' && <SignLink url={`${origin}/sign/${r.id}`} name={e.name} phone={e.phone} loginId={e.loginId} firstLogin={e.mustChange} firstPw={e.firstPw} />}
                      {r.status === 'signed' && <form action={resendContract} className="ml-send">
                        <input type="hidden" name="id" value={e.id} /><input type="hidden" name="req" value={r.id} /><input type="hidden" name="token" value={tokenE} /><input type="hidden" name="f" value={filter} />
                        {isAdmin
                          ? <select name="target" defaultValue={latest.admin && PROBLEM.includes(latest.admin.status) && !(latest.employee && PROBLEM.includes(latest.employee.status)) ? 'admin' : 'employee'} aria-label="받는 사람">
                              <option value="employee">직원에게</option><option value="admin">보관용(원장님)</option><option value="both">둘 다</option>
                            </select>
                          : <input type="hidden" name="target" value="employee" />}
                        <SubmitOnce disabled={!mailOn} className={`btn sm ${bad ? '' : 'ghost'}`}>{hist.length ? '다시 보내기' : '최종본 보내기'}</SubmitOnce>
                      </form>}
                      {r.status === 'pending' && <form action={cancelSignRequest}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="req" value={r.id} /><ConfirmButton msg="이 계약서 서명 요청을 취소할까요? 보낸 링크는 더 이상 열리지 않아요." className="btn sm ghost">취소</ConfirmButton></form>}
                    </div>
                    {r.status === 'signed' && <div className="muted sm" style={{ marginTop: 4 }}>저장된 서명본 PDF를 그대로 다시 보내요 (재서명 없음)</div>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted" style={{ marginTop: 10, lineHeight: 1.6 }}>
        &apos;SMTP 서버 접수&apos;는 Gmail이 메일을 받아 간 것이고, 상대 메일함 도착을 뜻하지 않아요. 15분 동안 반송이 없으면 &apos;전달 미확인&apos;으로 바뀌어요.
        &apos;전달 확인&apos;은 직원이 받았다고 알려 준 뒤 &apos;받음 확인&apos;을 누른 경우에만 표시돼요. 이메일 반송은 계약서 서명 상태에 영향을 주지 않아요.
      </p>
    </>
  );
}
