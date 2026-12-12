import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getPayroll, savePayroll } from '@/lib/data';
import { parseTransferFile } from '@/lib/parseTransfer';
import { reconcileTransfers } from '@/lib/issues';

export const runtime = 'nodejs';

export async function POST(req: Request, ctx: { params: Promise<{ period: string }> }) {
  const s = await getSession();
  if (s?.role !== 'admin') return NextResponse.json({ error: '권한이 없어요.' }, { status: 401 });
  const { period } = await ctx.params;
  const pr = await getPayroll(period);
  if (!pr) return NextResponse.json({ error: '없는 달이에요.' }, { status: 404 });
  try {
    const f = (await req.formData()).get('transfer');
    if (!(f instanceof File) || f.size === 0) return NextResponse.json({ error: '이체 파일을 골라 주세요.' }, { status: 400 });
    pr.transfers = parseTransferFile(await f.arrayBuffer(), f.name, pr.slips.map((s) => s.name));
    pr.transferFile = f.name;
    pr.warnings = pr.warnings.filter((w) => !w.includes('급여 이체 파일을 올리면'));
    reconcileTransfers(pr);
    await savePayroll(pr);
    return NextResponse.json({ ok: true, rows: pr.transfers.length });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : '파일을 읽지 못했어요.' }, { status: 400 });
  }
}
