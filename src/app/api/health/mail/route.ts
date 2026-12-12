import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { mailConfigured } from '@/lib/mail';

export const runtime = 'nodejs';

/** 메일 서버 로그인만 확인 (메일은 보내지 않음, 계정 정보는 돌려주지 않음) */
export async function GET() {
  if (!mailConfigured()) return NextResponse.json({ configured: false });
  const port = Number(process.env.SMTP_PORT || 465);
  try {
    const t = nodemailer.createTransport({ host: process.env.SMTP_HOST || 'smtp.gmail.com', port, secure: port === 465, auth: { user: process.env.SMTP_USER!, pass: process.env.SMTP_PASS!.replace(/\s/g, '') } });
    await t.verify();
    return NextResponse.json({ configured: true, login: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ configured: true, login: false, error: /535|Username and Password|BadCredentials/i.test(msg) ? '아이디 또는 앱 비밀번호가 맞지 않아요' : msg.slice(0, 120) });
  }
}
