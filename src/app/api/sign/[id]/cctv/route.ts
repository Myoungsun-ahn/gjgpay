import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getEmployees, saveEmployees } from '@/lib/data';

export const runtime = 'nodejs';

/** 서명을 마친 뒤 팝업에서 받는 CCTV 운영 안내 확인 (고지 확인, 동의·거부를 묻지 않음) */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const s = await getSession();
  if (!s || s.role !== 'employee' || s.mustChange) return NextResponse.json({ error: '본인 계정으로 로그인해 주세요.' }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { ack?: unknown } | null;
  if (body?.ack !== true) return NextResponse.json({ error: '안내 확인을 눌러 주세요.' }, { status: 400 });
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === s.id);
  const r = e?.signRequests?.find((x) => x.id === id);
  if (!e || !r || r.status !== 'signed') return NextResponse.json({ error: '서명한 계약서를 찾지 못했어요.' }, { status: 404 });
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';
  r.cctv = { ack: true, at: new Date().toISOString(), ip };
  await saveEmployees(emps);
  return NextResponse.json({ ok: true });
}
