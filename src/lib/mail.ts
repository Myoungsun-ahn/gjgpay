import 'server-only';
import nodemailer from 'nodemailer';

// Gmail 등 SMTP로 보낸다. Vercel 환경변수 SMTP_USER, SMTP_PASS(앱 비밀번호)가 있어야 동작.
export const mailConfigured = () => !!(process.env.SMTP_USER && process.env.SMTP_PASS);
export const isEmail = (s?: string) => !!s && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

export async function sendMail(m: { to: string[]; subject: string; text: string; attachments?: { filename: string; content: Buffer }[] }) {
  if (!mailConfigured()) throw new Error('이메일 발송 설정이 아직 안 되어 있어요.');
  const to = [...new Set(m.to.filter(isEmail).map((x) => x.trim()))];
  if (to.length === 0) throw new Error('받는 사람 이메일이 없어요.');
  const port = Number(process.env.SMTP_PORT || 465);
  const t = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com', port, secure: port === 465,
    auth: { user: process.env.SMTP_USER!, pass: process.env.SMTP_PASS!.replace(/\s/g, '') },
  });
  await t.sendMail({ from: { name: process.env.MAIL_FROM_NAME || '규장각', address: process.env.SMTP_USER! }, to, subject: m.subject, text: m.text, attachments: m.attachments });
  return to;
}
