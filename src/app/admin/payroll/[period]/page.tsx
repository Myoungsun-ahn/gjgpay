import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { getPayroll } from '@/lib/data';
import Editor from './Editor';

export const dynamic = 'force-dynamic';

export default async function PayrollPage({ params }: { params: Promise<{ period: string }> }) {
  await requireAdmin();
  const { period } = await params;
  const pr = await getPayroll(period);
  if (!pr) notFound();
  return <Editor key={pr.updatedAt} initial={pr} />;
}
