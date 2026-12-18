import { NextResponse } from 'next/server';
import { getStaff } from '@/lib/auth';
import { runBounceCheck } from '@/lib/bounceCheck';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// 5분마다 부르는 반송 확인 (Vercel Cron 또는 GitHub Actions 등 외부 스케줄러).
// Authorization: Bearer <CRON_SECRET> 이 맞아야 하고, 원장님·실장님 로그인으로도 부를 수 있다.
async function allowed(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') === `Bearer ${secret}`) return true;
  return !!(await getStaff());
}

export async function GET(req: Request) {
  if (!(await allowed(req))) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const force = new URL(req.url).searchParams.get('force') === '1';
  return NextResponse.json(await runBounceCheck({ force }));
}
