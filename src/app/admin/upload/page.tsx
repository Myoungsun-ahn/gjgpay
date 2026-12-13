import { requireAdmin } from '@/lib/auth';
import UploadForm from './UploadForm';

export default async function UploadPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const d = new Date(Date.now() + 9 * 3600e3);
  const prev = new Date(d.getFullYear(), d.getMonth() - (d.getDate() < 20 ? 1 : 0), 1);
  const period = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
  const p = sp.p && /^\d{4}-\d{2}$/.test(sp.p) ? sp.p : period;
  return (
    <>
      <h1 className="page">이번 달 자료 올리기</h1>
      <p className="muted">파일을 올리면 내용을 먼저 보여드려요. 확인하고 &quot;직원에게 공개&quot;를 눌러야 직원들이 볼 수 있어요.</p>
      <UploadForm defaultPeriod={p} />
    </>
  );
}
