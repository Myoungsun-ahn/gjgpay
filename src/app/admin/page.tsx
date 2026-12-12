import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { getEmployees, getPayroll, listPeriods } from '@/lib/data';

export const dynamic = 'force-dynamic';
const W = (n: number) => n.toLocaleString('ko-KR');

export default async function AdminHome() {
  await requireAdmin();
  const periods = await listPeriods();
  const rows = await Promise.all(periods.map(async (p) => ({ p, pr: (await getPayroll(p))! })));
  const emps = (await getEmployees()).filter((e) => e.active);
  const notChanged = emps.filter((e) => e.mustChange);
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <h1 className="page">월별 명세서</h1>
        <Link className="btn" href="/admin/upload">+ 이번 달 자료 올리기</Link>
      </div>
      <div className="card" style={{ padding: 0, overflow: 'auto' }}>
        <table className="t">
          <thead><tr><th>귀속월</th><th>지급일</th><th>상태</th><th className="n">인원</th><th className="n">실지급 합계</th><th>확인 필요</th><th /></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={7} className="muted">아직 올린 자료가 없어요. 오른쪽 위 버튼으로 시작하세요.</td></tr>}
            {rows.map(({ p, pr }) => {
              const w = pr.warnings.length + pr.slips.filter((s) => s.warnings.length).length;
              return (
                <tr key={p}>
                  <td>{p.replace('-', '년 ')}월</td><td>{pr.payDate}</td>
                  <td>{pr.status === 'published' ? <span className="badge ok">직원 공개 중</span> : <span className="badge draft">확인 전 (비공개)</span>}</td>
                  <td className="n">{pr.slips.length}</td><td className="n">{W(pr.slips.reduce((a, s) => a + s.net, 0))}</td>
                  <td>{w ? <span className="badge warn">{w}건</span> : <span className="muted">없음</span>}</td>
                  <td><Link href={`/admin/payroll/${p}`}>열기 →</Link></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="card">
        <b>직원 계정</b> <span className="muted">· 활성 {emps.length}명</span>
        {notChanged.length > 0 ? (
          <div className="warn" style={{ marginTop: 10 }}>아직 처음 비밀번호(1234567)를 쓰고 있는 직원 {notChanged.length}명: {notChanged.map((e) => e.name).join(', ')}</div>
        ) : emps.length > 0 && <p className="muted">모든 직원이 비밀번호를 바꿨어요.</p>}
      </div>
    </>
  );
}
