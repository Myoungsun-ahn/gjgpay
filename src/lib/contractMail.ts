import 'server-only';
import { isEmail, mailConfigured, sendMail } from './mail';
import { getSettings } from './settings';
import type { Employee, SignRequest } from './types';

type Kind = 'request' | 'signed' | 'resend';

/** 계약서를 이메일로 보내고 결과를 req.mails 에 기록한다 (실패해도 예외를 던지지 않음). */
export async function mailContract(emp: Employee, req: SignRequest, pdf: Buffer, kind: Kind, opts: { signUrl?: string; toAdmin?: boolean; toEmployee?: boolean } = {}) {
  const s = await getSettings();
  const to: string[] = [];
  if (opts.toEmployee !== false && isEmail(emp.email)) to.push(emp.email!);
  if (opts.toAdmin && isEmail(s.adminEmail)) to.push(s.adminEmail!);
  const at = new Date().toISOString();
  if (!mailConfigured() || to.length === 0) {
    const error = !mailConfigured() ? '이메일 발송 설정 전' : '받을 이메일 없음';
    (req.mails ??= []).push({ at, to, kind, error });
    return { ok: false, error };
  }
  const title = req.form?.title ?? req.name.replace(/\.pdf$/i, '');
  const signed = req.status === 'signed';
  const subject = signed ? `[규장각] ${emp.name} 님 ${title} (서명 완료본)` : `[규장각] ${emp.name} 님 ${title} 서명 요청`;
  const lines = signed
    ? [`${emp.name} 님, 전자서명을 마친 ${title}를 보내 드립니다.`, '첨부한 PDF를 보관해 주세요. 마지막 장에 서명 일시와 확인 정보가 들어 있습니다.']
    : [`${emp.name} 님, ${title}를 보내 드립니다.`, '첨부한 PDF로 내용을 먼저 확인하실 수 있습니다.', ...(opts.signUrl ? ['', '아래 링크에서 로그인(아이디: 생년월일 6자리)한 뒤 서명해 주세요.', opts.signUrl] : [])];
  const filename = signed ? `${title}_서명완료.pdf` : `${title}.pdf`;
  try {
    const sent = await sendMail({ to, subject, text: [...lines, '', '규장각주식회사'].join('\n'), attachments: [{ filename, content: pdf }] });
    (req.mails ??= []).push({ at, to: sent, kind });
    return { ok: true, to: sent };
  } catch (e) {
    const error = e instanceof Error ? e.message.slice(0, 200) : '발송 실패';
    (req.mails ??= []).push({ at, to, kind, error });
    return { ok: false, error };
  }
}
