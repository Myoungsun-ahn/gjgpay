import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getPayroll, savePayroll } from '@/lib/data';
import { resolveIssue } from '@/lib/issues';

export const runtime = 'nodejs';

export async function POST(req: Request, ctx: { params: Promise<{ period: string }> }) {
  const s = await getSession();
  if (s?.role !== 'admin') return NextResponse.json({ error: '권한이 없어요.' }, { status: 401 });
  const { period } = await ctx.params;
  const pr = await getPayroll(period);
  if (!pr) return NextResponse.json({ error: '없는 달이에요.' }, { status: 404 });
  const b = (await req.json()) as { id?: string; choice?: string | null; label?: string; memo?: string };
  try {
    if (!b.id) throw new Error('항목을 골라 주세요.');
    resolveIssue(pr, b.id, b.choice ?? null, b.label, b.memo);
    await savePayroll(pr);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : '저장하지 못했어요.' }, { status: 400 });
  }
}
