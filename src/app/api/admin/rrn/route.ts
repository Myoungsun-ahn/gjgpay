import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getEmployees } from '@/lib/data';
import { decryptRrn, formatRrn } from '@/lib/rrn';
import { readJSON, writeJSON } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 세무사 양식 엑셀용: 원장님(관리자)만, 이름|생년월일 → 주민등록번호 전체. 꺼낸 기록을 남긴다. */
export async function GET(req: Request) {
  const s = await getSession();
  if (!s || s.role !== 'admin') return NextResponse.json({ error: '원장님 계정으로만 볼 수 있어요.' }, { status: 403 });
  const out: Record<string, string> = {};
  for (const e of await getEmployees()) { const d = decryptRrn(e.rrn?.enc); if (d) out[`${e.name.replace(/\s/g, '')}|${e.birth6}`] = formatRrn(d); }
  const why = new URL(req.url).searchParams.get('for') ?? '';
  const log = await readJSON<{ at: string; for: string; count: number }[]>('data/rrn-access-log.json', []);
  log.push({ at: new Date().toISOString(), for: why.slice(0, 40), count: Object.keys(out).length });
  await writeJSON('data/rrn-access-log.json', log.slice(-500));
  return NextResponse.json({ rrn: out }, { headers: { 'cache-control': 'no-store' } });
}
