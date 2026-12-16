import Link from 'next/link';
import { headers } from 'next/headers';
import { requireStaffReady } from '@/lib/auth';
import { canManage, checkState } from '@/lib/parttime';
import { getEmployees } from '@/lib/data';
import { getSettings } from '@/lib/settings';
import { mailConfigured } from '@/lib/mail';
import { cancelSignRequest } from '@/app/actions/admin';
import { resendContract } from '@/app/actions/contracts';
import SignLink from '../employees/SignLink';
import ConfirmButton from '../employees/ConfirmButton';

export const dynamic = 'force-dynamic';
const kdt = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ').replace(/-/g, '.');

export default async function Contracts() {
  const { role } = await requireStaffReady();
  const isAdmin = role === 'admin';
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('x-forwarded-host') ?? h.get('host')}`;
  const [emps, set] = await Promise.all([getEmployees(), getSettings()]);
  // 실장님 계정에는 파트타이머 조교 계약서만 보여요
  const rows = emps.filter((e) => canManage(role, e)).flatMap((e) => (e.signRequests ?? []).filter((r) => r.status !== 'cancelled').map((r) => ({ e, r })))
    .sort((a, b) => b.r.createdAt.localeCompare(a.r.createdAt));
  const mailOn = mailConfigured();
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <h1 className="page">{isAdmin ? '전자계약서' : '파트타이머 조교 계약서'}</h1>
        <Link className="btn" href="/admin/contracts/new">+ 새 계약서 만들기</Link>
      </div>
      {!mailOn && <div className="warn" style={{ marginBottom: 12 }}>이메일 발송 설정이 아직 안 되어 있어요. 계약서 만들기와 카톡 서명 링크는 지금 바로 쓸 수 있고, 이메일은 설정 후 자동으로 나가요.</div>}
      {mailOn && isAdmin && !set.adminEmail && <div className="warn" style={{ marginBottom: 12 }}>원장님 보관용 이메일이 없어요. <Link href="/admin/settings">설정</Link>에서 등록하면 서명 완료본을 받아 보실 수 있어요.</div>}
      <div className="card" style={{ padding: 0, overflow: 'auto' }}>
        <table className="t">
          <thead><tr><th>직원</th><th>계약서</th><th>상태</th><th>PDF</th><th>보내기</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="muted">아직 만든 계약서가 없어요.</td></tr>}
            {rows.map(({ e, r }) => {
              const last = r.mails?.at(-1);
              return (
                <tr key={r.id}>
                  <td className="nm"><b>{e.name}</b><div className="muted sm">{e.email ?? '이메일 없음'}</div>
                    {!isAdmin && checkState(e, today).some((c) => c.status !== 'ok') && <Link className="badge red" href={`/admin/parttime?e=${e.id}#checks`}>범죄경력 조회 필요</Link>}</td>
                  <td style={{ minWidth: 200 }}>{r.form?.title ?? r.name}<div className="muted sm">만든 날 {kdt(r.createdAt)}{r.form ? '' : ' · 파일 업로드'}</div></td>
                  <td>{r.status === 'signed' ? <><span className="badge ok">서명 완료<br />{kdt(r.signedAt!)}</span>{r.status === 'signed' && <><br /><span className={`badge ${r.cctv ? 'ok' : 'warn'}`}>{r.cctv?.agree ? 'CCTV 동의 서명' : r.cctv ? 'CCTV 안내 확인' : 'CCTV 확인 전'}</span></>}</> : <span className="badge warn">서명 기다리는 중</span>}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {r.status === 'signed' && r.signedFile
                      ? <a className="btn sm" href={`/api/contract/${e.id}/${encodeURIComponent(r.signedFile)}?dl=1`}>서명본 받기</a>
                      : <a className="btn sm ghost" href={`/api/sign/${r.id}/file?dl=1`}>PDF 받기</a>}
                  </td>
                  <td style={{ minWidth: 220 }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {r.status === 'pending' && <SignLink url={`${origin}/sign/${r.id}`} name={e.name} phone={e.phone} />}
                      {r.status === 'signed' && <form action={resendContract}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="req" value={r.id} />{isAdmin && <input type="hidden" name="admin" value="1" />}
                        <button className="btn sm ghost" disabled={!mailOn || (!e.email && !(isAdmin && set.adminEmail))}>최종본 이메일 보내기</button></form>}
                      {r.status === 'pending' && <form action={cancelSignRequest}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="req" value={r.id} /><ConfirmButton msg="이 계약서 서명 요청을 취소할까요? 보낸 링크는 더 이상 열리지 않아요." className="btn sm ghost">취소</ConfirmButton></form>}
                    </div>
                    {last && <div className="muted sm" style={{ marginTop: 4 }}>{last.error ? `메일 못 보냄 (${last.error})` : `메일 보냄 ${kdt(last.at)} → ${last.to.join(', ')}`}</div>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
