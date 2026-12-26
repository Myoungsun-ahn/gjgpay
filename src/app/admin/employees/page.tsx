import { requireAdmin } from '@/lib/auth';
import { getEmployees } from '@/lib/data';
import { headers } from 'next/headers';
import { cancelSignRequest, createSignRequest, deleteContract, resetPassword, uploadContract } from '@/app/actions/admin';
import SignLink from './SignLink';
import ConfirmButton from './ConfirmButton';
import ResignControls, { ResignBadge } from './ResignControls';
import { getSettings } from '@/lib/settings';
import { displayRrn } from '@/lib/rrn';

export const dynamic = 'force-dynamic';

export default async function Employees() {
  await requireAdmin();
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('x-forwarded-host') ?? h.get('host')}`;
  const kdt = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(5, 16).replace('-', '.').replace('T', ' ');
  const rrnMode = (await getSettings()).rrnDisplay ?? 'full';
  const emps = (await getEmployees()).sort((a, b) => Number(b.active) - Number(a.active) || a.type.localeCompare(b.type) || a.name.localeCompare(b.name, 'ko'));
  return (
    <>
      <h1 className="page">직원·계약서</h1>
      <p className="muted">근로계약서 PDF를 "서명 링크 만들기"로 올리면 카톡으로 보낼 링크가 생겨요. 직원이 로그인해서 서명하면 서명된 계약서가 자동으로 보관돼요.<br />직원 계정은 명세서를 처음 공개할 때 자동으로 만들어져요. 아이디는 생년월일 6자리, 처음 비밀번호는 1234567이에요.</p>
      <div className="card" style={{ padding: 0, overflow: 'auto' }}>
        <table className="t">
          <thead><tr><th>이름</th><th>구분</th><th>아이디</th><th>비밀번호</th><th>근로계약서</th><th /></tr></thead>
          <tbody>
            {emps.length === 0 && <tr><td colSpan={6} className="muted">아직 직원 계정이 없어요. 명세서를 공개하면 생겨요.</td></tr>}
            {emps.map((e) => (
              <tr key={e.id} style={{ opacity: e.active ? 1 : 0.5 }}>
                <td><b>{e.name}</b><ResignBadge e={e} /><br /><span className="muted">{e.role}</span><br /><span className="muted sm" style={{ fontVariantNumeric: 'tabular-nums' }}>{displayRrn(e, rrnMode) ?? '주민번호 아직 없음'}</span>{e.phone && <><br /><span className="muted sm">{e.phone}</span></>}</td>
                <td>{e.type === '근로' ? '4대보험' : '3.3%'}</td>
                <td style={{ fontVariantNumeric: 'tabular-nums' }}>{e.loginId}</td>
                <td>{e.mustChange ? <span className="badge warn">처음 비번 사용 중</span> : <span className="badge ok">변경 완료</span>}</td>
                <td style={{ minWidth: 240 }}>
                  {e.contracts.map((c) => (
                    <div key={c.file} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 4 }}>
                      <a href={`/api/contract/${e.id}/${encodeURIComponent(c.file)}`} target="_blank">{c.name}</a>
                      <form action={deleteContract}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="file" value={c.file} /><ConfirmButton msg={`${c.name} 파일을 지울까요?`} className="btn sm danger">지우기</ConfirmButton></form>
                    </div>
                  ))}
                  <form action={uploadContract} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <input type="hidden" name="id" value={e.id} />
                    <input type="file" name="files" accept=".pdf,image/*" multiple required style={{ fontSize: 12, maxWidth: 170 }} />
                    <button className="btn sm ghost">올리기</button>
                  </form>
                  <div className="sign-box">
                    <b style={{ fontSize: 13 }}>전자서명 받기</b>
                    {(e.signRequests ?? []).filter((r) => r.status !== 'cancelled').map((r) => (
                      <div key={r.id} style={{ marginTop: 6 }}>
                        <div style={{ fontSize: 13 }}>{r.name} · {r.status === 'signed' ? <span className="badge ok">서명 완료 {kdt(r.signedAt!)}</span> : <span className="badge warn">서명 기다리는 중</span>}</div>
                        {r.status === 'pending' && (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                            <SignLink url={`${origin}/sign/${r.id}`} name={e.name} phone={e.phone} loginId={e.loginId} firstLogin={e.mustChange} firstPw={e.firstPw} />
                            <form action={cancelSignRequest} style={{ display: 'inline' }}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="req" value={r.id} /><ConfirmButton msg="이 서명 요청을 취소할까요? 보낸 링크는 더 이상 열리지 않아요." className="btn sm ghost">취소</ConfirmButton></form>
                          </div>
                        )}
                      </div>
                    ))}
                    <form action={createSignRequest} style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 6 }}>
                      <input type="hidden" name="id" value={e.id} />
                      <input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png" required style={{ fontSize: 12, maxWidth: 170 }} />
                      <button className="btn sm">서명 링크 만들기</button>
                    </form>
                  </div>
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <form action={resetPassword} style={{ display: 'inline' }}><input type="hidden" name="id" value={e.id} /><ConfirmButton msg={`${e.name} 님 비밀번호를 1234567로 초기화할까요?`} className="btn sm ghost">비번 초기화</ConfirmButton></form>{' '}
                  <ResignControls e={e} isAdmin />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
