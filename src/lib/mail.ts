import 'server-only';
import nodemailer from 'nodemailer';
import { promises as fs } from 'fs';
import path from 'path';
import { EMAIL_RE } from './emailCheck';

// Gmail 등 SMTP로 보낸다. Vercel 환경변수 SMTP_USER, SMTP_PASS(앱 비밀번호)가 있어야 동작.
// MAIL_TRANSPORT=mock 이면 실제로 보내지 않고 .data/mock-outbox/ 에 .eml 로 저장한다 (테스트용).
export const mailMock = () => process.env.MAIL_TRANSPORT === 'mock';
export const mailConfigured = () => mailMock() || !!(process.env.SMTP_USER && process.env.SMTP_PASS);
export const isEmail = (s?: string) => !!s && EMAIL_RE.test(s.trim());
const sender = () => process.env.SMTP_USER || 'mock-sender@gjgpay.local';

/** 발송 시도마다 고유 Message-ID (반송 메일과 연결하는 열쇠) */
export const newMessageId = (attemptId: string) => `<${attemptId}.${Date.now().toString(36)}@${process.env.MAIL_MSGID_DOMAIN || 'gjgpay.vercel.app'}>`;

export type SendResult = { to: string[]; messageId: string; response: string; accepted: string[]; rejected: string[] };

export async function sendMail(m: { to: string[]; subject: string; text: string; attachments?: { filename: string; content: Buffer }[]; messageId?: string }): Promise<SendResult> {
  if (!mailConfigured()) throw new Error('이메일 발송 설정이 아직 안 되어 있어요.');
  const to = [...new Set(m.to.filter(isEmail).map((x) => x.trim()))];
  if (to.length === 0) throw new Error('받는 사람 이메일이 없어요.');
  const msg = { from: { name: process.env.MAIL_FROM_NAME || '규장각', address: sender() }, to, subject: m.subject, text: m.text, attachments: m.attachments, ...(m.messageId ? { messageId: m.messageId } : {}) };
  if (mailMock()) {
    // 테스트: 주소에 smtp-fail 이 들어 있으면 SMTP 서버가 거부한 것처럼
    if (to.some((x) => x.includes('smtp-fail'))) throw Object.assign(new Error('550 5.7.1 Mock SMTP rejected recipient'), { responseCode: 550 });
    const t = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' });
    const info = await t.sendMail(msg);
    const dir = path.join(process.cwd(), '.data', 'mock-outbox');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, `${Date.now()}-${info.messageId.replace(/[<>@/]/g, '_')}.eml`), info.message as Buffer);
    return { to, messageId: info.messageId, response: '250 2.0.0 OK (mock)', accepted: to, rejected: [] };
  }
  const port = Number(process.env.SMTP_PORT || 465);
  const t = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com', port, secure: port === 465,
    auth: { user: process.env.SMTP_USER!, pass: process.env.SMTP_PASS!.replace(/\s/g, '') },
  });
  const info = await t.sendMail(msg);
  const acc = (info.accepted ?? []).map(String), rej = (info.rejected ?? []).map(String);
  if (acc.length === 0) throw new Error(`SMTP 서버가 받는 사람을 거부했어요: ${rej.join(', ')} ${info.response ?? ''}`.trim());
  return { to, messageId: info.messageId, response: String(info.response ?? ''), accepted: acc, rejected: rej };
}
