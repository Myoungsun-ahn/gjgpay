import 'server-only';
import { createHash, randomUUID } from 'crypto';
import { mailConfigured, newMessageId, sendMail } from './mail';
import { checkEmailAddress } from './emailCheck';
import { getSettings } from './settings';
import { getMailLog, updateMailLog } from './mailStore';
import { setStatus, type MailAttempt, type MailKind, type Recipient } from './mailLog';
import type { Employee, SignRequest } from './types';

const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

export type MailOpts = {
  toEmployee?: boolean;
  toAdmin?: boolean;
  /** 보낸 사람 (system: 서명 직후 자동, admin/manager: 재발송) */
  by?: string;
  /** 저장된 서명 완료본 경로 (기록용) */
  pdfFile?: string;
  /** 서명할 때 기록한 서명본 SHA-256. 다르면 보내지 않는다 */
  expectedSha256?: string;
  /** 중복 클릭 방지 토큰 */
  token?: string;
};
export type MailResult = { recipient: Recipient; to: string; status: MailAttempt['status']; error?: string; attemptId: string };

/**
 * 서명 완료 계약서를 받는 사람마다 따로 보낸다 (직원용·관리자 보관용 상태를 따로 관리).
 * 첨부는 넘겨받은 PDF 바이트 그대로 (다시 만들거나 덮어쓰지 않음). 실패해도 예외를 던지지 않는다.
 */
export async function mailContract(emp: Employee, req: SignRequest, pdf: Buffer, kind: MailKind, opts: MailOpts = {}): Promise<{ ok: boolean; results: MailResult[]; employeeTo?: string }> {
  const s = await getSettings();
  const now = () => new Date().toISOString();
  const wanted: { recipient: Recipient; to: string }[] = [];
  if (opts.toEmployee !== false) wanted.push({ recipient: 'employee', to: (emp.email ?? '').trim() });
  if (opts.toAdmin) wanted.push({ recipient: 'admin', to: (s.adminEmail ?? '').trim() });

  const hash = sha256(pdf);
  const hashBad = !!opts.expectedSha256 && opts.expectedSha256 !== hash;
  const title = req.form?.title ?? req.name.replace(/\.pdf$/i, '');
  const at0 = now();

  // 1) 주소 검사 후 시도 기록을 먼저 남긴다 (발송 대기)
  const attempts: MailAttempt[] = [];
  for (const w of wanted) {
    const id = randomUUID().replace(/-/g, '').slice(0, 20);
    const a: MailAttempt = { id, reqId: req.id, empId: emp.id, recipient: w.recipient, to: w.to, kind, status: 'queued', createdAt: at0, updatedAt: at0, by: opts.by ?? 'system', events: [],
      pdf: { file: opts.pdfFile ?? req.signedFile ?? '', sha256: hash, size: pdf.length, ...(opts.expectedSha256 ? { expectedSha256: opts.expectedSha256 } : {}) }, ...(opts.token ? { token: opts.token } : {}) };
    if (!mailConfigured()) { setStatus(a, 'unsent', at0, '이메일 발송 설정 전'); a.error = '이메일 발송 설정 전'; }
    else if (!w.to) { setStatus(a, 'unsent', at0, w.recipient === 'employee' ? '직원 이메일 없음' : '원장님 보관용 이메일 없음'); a.error = a.events.at(-1)!.note; }
    else if (hashBad) { setStatus(a, 'failed', at0, 'PDF 원본 확인 실패'); a.error = '저장된 서명본의 SHA-256 이 서명 때 기록과 달라 보내지 않았어요.'; }
    else {
      const c = await checkEmailAddress(w.to);
      a.check = { status: c.status, code: c.code, message: c.message };
      if (c.status === 'invalid') { setStatus(a, 'invalid', at0, c.message); a.error = c.message; }
      else { a.messageId = newMessageId(id); setStatus(a, 'queued', at0, c.status === 'temp' ? c.message : undefined); }
    }
    attempts.push(a);
  }
  await updateMailLog((l) => {
    if (opts.token) { l.usedTokens.push(opts.token); if (l.usedTokens.length > 300) l.usedTokens.splice(0, l.usedTokens.length - 300); }
    l.attempts.push(...attempts);
  });

  // 2) 거의 동시에 두 번 눌린 경우: 같은 계약서·같은 받는 사람으로 먼저 대기 중인 시도가 있으면 이쪽은 보내지 않는다
  const fresh = await getMailLog();
  for (const a of attempts.filter((x) => x.status === 'queued')) {
    const earlier = fresh.attempts.find((o) => o.id !== a.id && o.reqId === a.reqId && o.recipient === a.recipient && o.status === 'queued'
      && Date.parse(a.createdAt) - Date.parse(o.createdAt) < 120_000 && (o.createdAt < a.createdAt || (o.createdAt === a.createdAt && o.id < a.id)));
    if (earlier) { setStatus(a, 'failed', now(), '중복 발송 방지: 같은 메일이 이미 발송 중'); a.error = '같은 메일이 이미 발송 중이라 건너뛰었어요.'; }
  }

  // 3) 받는 사람마다 따로 SMTP 발송
  const lines = [`${emp.name} 님, 전자서명을 마친 ${title}를 보내 드립니다.`, '첨부한 PDF를 보관해 주세요. 마지막 장에 서명 일시와 확인 정보가 들어 있습니다.'];
  if (kind === 'resend') lines.push('', '(이전에 보내 드린 서명 완료본과 같은 파일을 다시 보내 드립니다.)');
  for (const a of attempts.filter((x) => x.status === 'queued')) {
    try {
      const r = await sendMail({ to: [a.to], subject: `[규장각] ${emp.name} 님 ${title} (서명 완료본)`, text: [...lines, '', '규장각주식회사'].join('\n'),
        attachments: [{ filename: `${title}_서명완료.pdf`, content: pdf }], messageId: a.messageId });
      a.messageId = r.messageId || a.messageId; a.smtpResponse = r.response.slice(0, 200);
      setStatus(a, 'accepted', now(), 'SMTP 서버가 받음 (상대 메일함 도착은 아직 모름)');
    } catch (e) {
      a.error = e instanceof Error ? e.message.slice(0, 300) : '발송 실패';
      setStatus(a, 'failed', now(), a.error);
    }
  }
  await updateMailLog((l) => { for (const a of attempts) { const i = l.attempts.findIndex((x) => x.id === a.id); if (i >= 0) l.attempts[i] = a; else l.attempts.push(a); } });

  const results = attempts.map((a) => ({ recipient: a.recipient, to: a.to, status: a.status, error: a.error, attemptId: a.id }));
  const emp1 = attempts.find((a) => a.recipient === 'employee' && a.status === 'accepted');
  return { ok: results.length > 0 && results.every((r) => r.status === 'accepted'), results, employeeTo: emp1?.to };
}
