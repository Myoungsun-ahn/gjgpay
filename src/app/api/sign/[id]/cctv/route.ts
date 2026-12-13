import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getEmployees, saveEmployees } from '@/lib/data';

export const runtime = 'nodejs';

/** 서명을 마친 뒤 팝업에서 받는 CCTV 영상정보 수집·이용 동의 (선택). 동의하지 않아도 계약은 그대로 유효. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const s = await getSession();
  if (!s || s.role !== 'employee' || s.mustChange) return NextResponse.json({ error: '본인 계정으로 로그인해 주세요.' }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { agree?: unknown } | null;
  if (typeof body?.agree !== 'boolean') return NextResponse.json({ error: '동의 여부를 골라 주세요.' }, { status: 400 });
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === s.id);
  const r = e?.signRequests?.find((x) => x.id === id);
  if (!e || !r || r.status !== 'signed') return NextResponse.json({ error: '서명한 계약서를 찾지 못했어요.' }, { status: 404 });
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';
  r.cctv = { agree: body.agree, at: new Date().toISOString(), ip };
  await saveEmployees(emps);
  return NextResponse.json({ ok: true });
}
