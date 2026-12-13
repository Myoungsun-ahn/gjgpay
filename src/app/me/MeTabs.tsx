import Link from 'next/link';

/** 알바생에게만 보이는 위쪽 탭: 근무 기록 / 급여명세서 */
export default function MeTabs({ on }: { on: 'work' | 'slip' }) {
  return (
    <div className="wk-tabs noprint">
      <Link href="/me/work" className={on === 'work' ? 'on' : ''}>근무 기록</Link>
      <Link href="/me" className={on === 'slip' ? 'on' : ''}>급여명세서·계약서</Link>
    </div>
  );
}
