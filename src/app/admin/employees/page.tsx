import { requireAdmin } from '@/lib/auth';
import { getEmployees } from '@/lib/data';
import { deleteContract, resetPassword, toggleActive, uploadContract } from '@/app/actions/admin';
import ConfirmButton from './ConfirmButton';

export const dynamic = 'force-dynamic';

export default async function Employees() {
  await requireAdmin();
  const emps = (await getEmployees()).sort((a, b) => Number(b.active) - Number(a.active) || a.type.localeCompare(b.type) || a.name.localeCompare(b.name, 'ko'));
  return (
    <>
      <h1 className="page">직원·계약서</h1>
      <p className="muted">직원 계정은 명세서를 처음 공개할 때 자동으로 만들어져요. 아이디는 생년월일 6자리, 처음 비밀번호는 1234567이에요.</p>
      <div className="card" style={{ padding: 0, overflow: 'auto' }}>
        <table className="t">
          <thead><tr><th>이름</th><th>구분</th><th>아이디</th><th>비밀번호</th><th>근로계약서</th><th /></tr></thead>
          <tbody>
            {emps.length === 0 && <tr><td colSpan={6} className="muted">아직 직원 계정이 없어요. 명세서를 공개하면 생겨요.</td></tr>}
            {emps.map((e) => (
              <tr key={e.id} style={{ opacity: e.active ? 1 : 0.5 }}>
                <td><b>{e.name}</b><br /><span className="muted">{e.role}</span></td>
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
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <form action={resetPassword} style={{ display: 'inline' }}><input type="hidden" name="id" value={e.id} /><ConfirmButton msg={`${e.name} 님 비밀번호를 1234567로 초기화할까요?`} className="btn sm ghost">비번 초기화</ConfirmButton></form>{' '}
                  <form action={toggleActive} style={{ display: 'inline' }}><input type="hidden" name="id" value={e.id} /><ConfirmButton msg={e.active ? `${e.name} 님 로그인을 막을까요? (퇴사 등)` : `${e.name} 님 로그인을 다시 허용할까요?`} className="btn sm ghost">{e.active ? '로그인 막기' : '다시 허용'}</ConfirmButton></form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
