import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { getEmployees, getPayroll } from '@/lib/data';
import { getSettings } from '@/lib/settings';
import { displayRrn } from '@/lib/rrn';
import Editor from './Editor';

export const dynamic = 'force-dynamic';

export default async function PayrollPage({ params }: { params: Promise<{ period: string }> }) {
  await requireAdmin();
  const { period } = await params;
  const pr = await getPayroll(period);
  if (!pr) notFound();
  const mode = (await getSettings()).rrnDisplay ?? 'full';
  const rrn: Record<string, string> = {};
  for (const e of await getEmployees()) { const d = displayRrn(e, mode); if (d) rrn[`${e.name}|${e.birth6}`] = d; }
  return <Editor key={pr.updatedAt} initial={pr} rrn={rrn} />;
}
