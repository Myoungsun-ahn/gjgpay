import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { deleteFile } from '@/lib/store';
import { saveDraft } from '@/lib/drafts';
import type { DraftRow } from '@/lib/draft';

export const runtime = 'nodejs';

async function guard(ctx: { params: Promise<{ period: string }> }) {
  const s = await getSession();
  if (s?.role !== 'admin') return { err: NextResponse.json({ error: '권한이 없어요.' }, { status: 401 }) };
  const { period } = await ctx.params;
  if (!/^\d{4}-\d{2}$/.test(period)) return { err: NextResponse.json({ error: '귀속월이 맞지 않아요.' }, { status: 400 }) };
  return { period };
}

const n = (v: unknown) => { const x = Math.round(Number(v)); return Number.isFinite(x) ? x : 0; };
const t = (v: unknown, max = 60) => String(v ?? '').trim().slice(0, max);
const d = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

/** 정리본 저장 */
export async function PUT(req: Request, ctx: { params: Promise<{ period: string }> }) {
  const g = await guard(ctx);
  if (g.err) return g.err;
  const body = await req.json().catch(() => null) as { rows?: DraftRow[]; seededFrom?: string } | null;
  if (!body || !Array.isArray(body.rows)) return NextResponse.json({ error: '저장할 내용이 없어요.' }, { status: 400 });
  const rows: DraftRow[] = [];
  for (const r of body.rows) {
    const name = t(r.name, 30), birth6 = t(r.birth6, 6);
    if (!name || !/^\d{6}$/.test(birth6)) return NextResponse.json({ error: `이름과 생년월일 6자리를 확인해 주세요. (${name || '이름 없음'})` }, { status: 400 });
    rows.push({
      key: t(r.key, 40) || `new-${birth6}-${name}`, empId: r.empId ? t(r.empId, 20) : undefined, name, birth6,
      type: r.type === '근로' ? '근로' : '사업', role: t(r.role, 20), joinDate: t(r.joinDate, 40) || undefined,
      monthly: n(r.monthly), meal: n(r.meal ?? (r as { mealCar?: unknown }).mealCar), start: d(r.start), end: d(r.end), naesin: n(r.naesin), special: n(r.special),
      extras: (Array.isArray(r.extras) ? r.extras : []).slice(0, 6).map((x) => ({ label: t(x?.label, 30), amount: n(x?.amount) })).filter((x) => x.label || x.amount),
      include: r.include !== false, from: r.from === 'parttime' ? 'parttime' : undefined, memo: t(r.memo, 100) || undefined,
    });
  }
  await saveDraft({ period: g.period!, rows, seededFrom: t(body.seededFrom, 40) || undefined });
  return NextResponse.json({ ok: true });
}

/** 정리본 지우기 (지난달 기준으로 다시 시작) */
export async function DELETE(_: Request, ctx: { params: Promise<{ period: string }> }) {
  const g = await guard(ctx);
  if (g.err) return g.err;
  await deleteFile(`data/drafts/${g.period}.json`).catch(() => {});
  return NextResponse.json({ ok: true });
}
