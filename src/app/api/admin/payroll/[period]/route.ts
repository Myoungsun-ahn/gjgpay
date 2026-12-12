import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { ensureEmployees, getPayroll, savePayroll } from '@/lib/data';
import { recalc } from '@/lib/build';
import { openIssues, reconcileTransfers } from '@/lib/issues';
import type { Slip } from '@/lib/types';

export const runtime = 'nodejs';

export async function PUT(req: Request, ctx: { params: Promise<{ period: string }> }) {
  const s = await getSession();
  if (s?.role !== 'admin') return NextResponse.json({ error: '권한이 없어요.' }, { status: 401 });
  const { period } = await ctx.params;
  const pr = await getPayroll(period);
  if (!pr) return NextResponse.json({ error: '없는 달이에요.' }, { status: 404 });
  const body = (await req.json()) as { slips?: Slip[]; payDate?: string; action?: 'save' | 'publish' | 'unpublish' };
  if (body.slips) {
    pr.slips = body.slips.map((x) => recalc({
      ...x,
      pay: x.pay.filter((p) => p.label.trim() || p.amount).map((p) => ({ ...p, amount: Math.round(Number(p.amount) || 0) })),
      ded: x.ded.filter((p) => p.label.trim() || p.amount).map((p) => ({ ...p, amount: Math.round(Number(p.amount) || 0) })),
    }));
  }
  reconcileTransfers(pr);
  if (body.payDate && /^\d{4}-\d{2}-\d{2}$/.test(body.payDate)) pr.payDate = body.payDate;
  if (body.action === 'publish') {
    const open = openIssues(pr).length;
    if (open) { await savePayroll(pr); return NextResponse.json({ error: `확인이 필요한 차이 ${open}건을 먼저 정리해 주세요.` }, { status: 409 }); }
    await ensureEmployees(pr.slips);
    pr.status = 'published'; pr.publishedAt = new Date().toISOString();
    pr.warnings = pr.warnings.filter((w) => !w.includes('이미 공개했던 달'));
  }
  if (body.action === 'unpublish') pr.status = 'draft';
  await savePayroll(pr);
  return NextResponse.json({ ok: true, status: pr.status });
}
