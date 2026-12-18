import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireEmployee } from '@/lib/auth';
import { getEmployees, slipsFor } from '@/lib/data';
import { logout } from '@/app/actions/auth';
import Payslip from '@/components/Payslip';
import { PrintButton } from '@/components/Forms';
import { isPartTime } from '@/lib/parttime';
import MeTabs from './MeTabs';
import { getSettings } from '@/lib/settings';
import { displayRrn } from '@/lib/rrn';

export const dynamic = 'force-dynamic';

export default async function Me({ searchParams }: { searchParams: Promise<{ p?: string; changed?: string }> }) {
  const s = await requireEmployee();
  if (s.mustChange) redirect('/password');
  const emp = (await getEmployees()).find((e) => e.id === s.id);
  if (!emp) redirect('/');
  const sp = await searchParams;
  const slips = await slipsFor(emp);
  const rrn = displayRrn(emp, (await getSettings()).rrnDisplay ?? 'full');
  const cur = slips.find((x) => x.period === sp.p) ?? slips[0];
  return (
    <main className="wrap">
      <div className="topbar noprint">
        <img className="logo" src="/logo.png" alt="규장각" />
        <form action={logout}><button className="btn sm ghost">로그아웃</button></form>
      </div>
      {isPartTime(emp) && <MeTabs on="slip" />}
      {sp.changed && <div className="okmsg noprint">비밀번호를 바꿨어요.</div>}
      {(emp.signRequests ?? []).filter((r) => r.status === 'pending').map((r) => (
        <Link key={r.id} href={`/sign/${r.id}`} className="warn noprint" style={{ display: 'block', textDecoration: 'none' }}>서명할 근로계약서가 있어요: <b>{r.name}</b> → 눌러서 확인하고 서명하기</Link>
      ))}
      {slips.length > 1 && (
        <div className="chips noprint">
          {slips.map((x) => <Link key={x.period} className={`chip ${x === cur ? 'on' : ''}`} href={`/me?p=${x.period}`}>{x.period.replace('-', '년 ')}월</Link>)}
        </div>
      )}
      {cur ? <div style={{ marginTop: 10 }}><Payslip slip={cur.slip} period={cur.period} payDate={cur.payDate} rrn={rrn} /></div>
        : <div className="card">아직 올라온 명세서가 없어요.</div>}
      <div className="card noprint">
        <h3 style={{ margin: '0 0 6px', fontSize: 15 }}>근로계약서</h3>
        {(emp.signRequests ?? []).filter((r) => r.status === 'pending').map((r) => (
          <div key={r.id} className="row" style={{ alignItems: 'center' }}><span>{r.name.replace(/\.pdf$/i, '')} <span className="badge warn">서명 전</span></span><Link className="btn sm" href={`/sign/${r.id}`}>서명하기</Link></div>
        ))}
        {emp.contracts.length === 0 ? ((emp.signRequests ?? []).some((r) => r.status === 'pending') ? null : <p className="muted" style={{ margin: 0 }}>보관된 계약서가 없어요.</p>) :
          <div className="list">{emp.contracts.map((c) => (
            <a key={c.file} className="row" href={`/api/contract/${emp.id}/${encodeURIComponent(c.file)}`} target="_blank">
              <span>{c.name}</span><span className="muted">{c.uploadedAt.slice(0, 10)}</span></a>))}</div>}
      </div>
      <div className="noprint" style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 16 }}>
        {cur && <PrintButton />}
        <Link className="btn sm ghost" href="/password">비밀번호 바꾸기</Link>
      </div>
    </main>
  );
}
