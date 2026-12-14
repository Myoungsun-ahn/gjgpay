import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireEmployee } from '@/lib/auth';
import { getEmployees } from '@/lib/data';
import { getSheet, isPartTime, payFor } from '@/lib/parttime';
import { prevPeriod, todayKST, toMin } from '@/lib/timesheet';
import { logout } from '@/app/actions/auth';
import MeTabs from '../MeTabs';
import WorkClient, { type Preset } from './WorkClient';

export const dynamic = 'force-dynamic';

export default async function WorkPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const s = await requireEmployee();
  if (s.mustChange) redirect('/password');
  const emp = (await getEmployees()).find((e) => e.id === s.id);
  if (!emp) redirect('/');
  if (!isPartTime(emp)) redirect('/me');
  const cur = todayKST().slice(0, 7);
  const sp = await searchParams;
  const period = sp.p && /^\d{4}-\d{2}$/.test(sp.p) && sp.p <= cur && sp.p >= '2026-01' ? sp.p : cur;
  const { sheet, wage } = await payFor(emp, period);
  const prev = await getSheet(prevPeriod(period), emp.id);
  const editable = period === cur || period === prevPeriod(cur);
  // 무급 휴게 (원장님 결정 2026-12-13): 계약서 근무표의 휴게를 기본으로 넣고, 쉰 시간은 급여에서 뺀다
  const presets: Preset[] = wage.schedule.filter((r) => r.day && r.start && r.end).map((r) => {
    const br = r.breakStart && r.breakEnd ? Math.max(0, toMin(r.breakEnd) - toMin(r.breakStart)) : 0;
    return { day: r.day, start: r.start, end: r.end, breakMin: br, label: `${r.day.slice(0, 1)} ${r.start}~${r.end}${br ? ` (휴게 ${br}분)` : ''}` };
  });
  return (
    <main className="wrap" style={{ paddingBottom: 90 }}>
      <div className="topbar">
        <img className="logo" src="/logo.png" alt="규장각" />
        <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span className="muted">{emp.name} 님</span>
          <form action={logout}><button className="btn sm ghost">로그아웃</button></form>
        </span>
      </div>
      <MeTabs on="work" />
      {(emp.signRequests ?? []).filter((r) => r.status === 'pending').map((r) => (
        <Link key={r.id} href={`/sign/${r.id}`} className="warn" style={{ display: 'block', textDecoration: 'none' }}>서명할 근로계약서가 있어요: <b>{r.name}</b> → 눌러서 확인하고 서명하기</Link>
      ))}
      <WorkClient period={period} entries={sheet.entries} prevEntries={prev.entries} status={sheet.status} editable={editable}
        returnMemo={sheet.returnMemo} wage={wage.wage} wageSource={wage.source} presets={presets}
        canPrev={period > '2026-01'} canNext={period < cur} />
    </main>
  );
}
