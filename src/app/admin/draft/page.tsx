import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { getDraft, refreshPartTime, seedDraft } from '@/lib/drafts';
import { getPayroll } from '@/lib/data';
import { nextPeriod, periodLabel, prevPeriod } from '@/lib/timesheet';
import DraftEditor from './DraftEditor';

export const dynamic = 'force-dynamic';

function defaultPeriod() {
  const d = new Date(Date.now() + 9 * 3600e3);
  const p = new Date(d.getFullYear(), d.getMonth() - (d.getDate() < 20 ? 1 : 0), 1);
  return `${p.getFullYear()}-${String(p.getMonth() + 1).padStart(2, '0')}`;
}

export default async function DraftPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const period = sp.p && /^\d{4}-\d{2}$/.test(sp.p) ? sp.p : defaultPeriod();
  const saved = await getDraft(period);
  const draft = await refreshPartTime(saved ?? await seedDraft(period));
  const pr = await getPayroll(period);
  const q = (p: string) => `/admin/draft?p=${p}`;
  return (
    <div style={{ width: 'min(1360px, calc(100vw - 36px))', position: 'relative', left: '50%', transform: 'translateX(-50%)' }}>
      <h1 className="page">급여 정리 · {periodLabel(period)}</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        세무사에게 보내기 전에 이번 달 급여를 정리하는 곳이에요. 중간 입사·퇴사는 근무 기간만 넣으면 월급을 날짜 수로 나눠 자동 계산해요.
        정리가 끝나면 <b>세무사 양식 엑셀</b>로 내려받아 보내세요.
      </p>
      <div className="chips">
        <Link className="chip" href={q(prevPeriod(period))}>‹ {periodLabel(prevPeriod(period))}</Link>
        <span className="chip on">{periodLabel(period)}</span>
        <Link className="chip" href={q(nextPeriod(period))}>{periodLabel(nextPeriod(period))} ›</Link>
      </div>
      <DraftEditor key={period} initial={draft} saved={!!saved} payroll={pr ? pr.status : null} />
    </div>
  );
}
