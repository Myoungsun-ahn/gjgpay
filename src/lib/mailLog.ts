// 계약서 이메일 발송 기록과 상태 계산 (순수 모듈: 저장·발송은 하지 않음)

/**
 * unsent      미발송        (발송 설정 전·받을 주소 없음)
 * invalid     주소 오류     (형식·없는 도메인·Null MX·예시 도메인: 보내지 않고 막음)
 * queued      발송 대기     (SMTP 서버에 넘기기 직전)
 * accepted    SMTP 서버 접수 (Gmail 이 받아 갔을 뿐, 상대 메일함 도착은 아님)
 * unconfirmed 전달 미확인   (반송 확인 기간이 지났고 반송은 없음. 도착 증거도 없음)
 * delayed     전달 지연     (상대 서버가 늦어진다고 알려옴, 메일 서버가 계속 재시도)
 * delivered   전달 확인     (직원이 받았다고 확인해 준 경우 등 실제 도착 증거가 있을 때만)
 * bounced     반송          (상대 서버가 거부해 돌아옴)
 * failed      발송 실패     (SMTP 서버가 거부·연결 실패 등으로 아예 못 보냄)
 */
export const MAIL_STATUSES = ['unsent', 'invalid', 'queued', 'accepted', 'unconfirmed', 'delayed', 'delivered', 'bounced', 'failed'] as const;
export type MailStatus = (typeof MAIL_STATUSES)[number];

export const STATUS_LABEL: Record<MailStatus, string> = {
  unsent: '미발송', invalid: '주소 오류', queued: '발송 대기', accepted: 'SMTP 서버 접수', unconfirmed: '전달 미확인',
  delayed: '전달 지연', delivered: '전달 확인', bounced: '반송', failed: '발송 실패',
};
export const STATUS_TONE: Record<MailStatus, 'red' | 'warn' | 'ok' | 'draft' | 'blue'> = {
  unsent: 'draft', invalid: 'red', queued: 'blue', accepted: 'blue', unconfirmed: 'draft', delayed: 'warn', delivered: 'ok', bounced: 'red', failed: 'red',
};
/** 관리자가 손을 써야 하는 상태 */
export const PROBLEM: MailStatus[] = ['invalid', 'bounced', 'failed', 'delayed'];

export type Recipient = 'employee' | 'admin';
export type MailKind = 'request' | 'signed' | 'resend';

export type MailEvent = { at: string; status: MailStatus; note?: string };

export type Bounce = {
  at: string;                 // 반송 메일이 온 시각
  reason: string;             // 사람이 읽는 사유 (Diagnostic-Code 등)
  code?: string;              // DSN Status (예: 5.1.10)
  source: string;             // 반송 메일 ID (중복 방지 키)
  matchedBy: 'message-id' | 'address-time';
};

/** 발송 시도 1건 = 받는 사람 1명 (직원용·관리자 보관용을 따로 보내 상태를 따로 관리) */
export type MailAttempt = {
  id: string;                 // 발송 시도 고유 ID
  reqId: string;              // 서명 요청(계약서) ID
  empId: string;
  recipient: Recipient;
  to: string;
  kind: MailKind;
  status: MailStatus;
  createdAt: string;
  updatedAt: string;
  messageId?: string;         // 우리가 붙인 Message-ID (<...@...>)
  smtpResponse?: string;
  error?: string;
  check?: { status: string; code: string; message: string };
  pdf?: { file: string; sha256: string; expectedSha256?: string; size: number };
  bounce?: Bounce;
  delay?: { at: string; reason: string; source: string };
  confirmedBy?: string;       // 전달 확인을 누른 사람 (admin/manager)
  by?: string;                // 보낸 사람 (system/admin/manager)
  token?: string;             // 중복 클릭 방지 토큰
  events: MailEvent[];
};

/** 예전 방식(서명 요청의 mails 배열) 기록에 덧붙이는 반송 정보. 원래 기록은 건드리지 않는다. */
export type LegacyOverlay = { key: string; to: string; bounce?: Bounce; delay?: { at: string; reason: string; source: string } };

export type MailLog = {
  attempts: MailAttempt[];
  processed: string[];        // 이미 처리한 반송 메일 ID (중복 반송 기록 방지)
  legacy: LegacyOverlay[];
  usedTokens: string[];
  lastCheck?: { at: string; ok: boolean; found: number; error?: string; source: string };
};

export const emptyLog = (): MailLog => ({ attempts: [], processed: [], legacy: [], usedTokens: [] });

export function setStatus(a: MailAttempt, status: MailStatus, at: string, note?: string) {
  a.status = status; a.updatedAt = at; a.events.push({ at, status, ...(note ? { note } : {}) });
}

/** 이 시간이 지나도 반송이 없으면 'SMTP 서버 접수' → '전달 미확인' */
export const UNCONFIRMED_AFTER_MS = 15 * 60 * 1000;
/** 반송을 기록 시각·주소로 이어 붙일 때 볼 범위 (Message-ID 가 없을 때만) */
export const MATCH_WINDOW_MS = 3 * 24 * 3600 * 1000;

export type BounceInfo = {
  source: string;             // 반송 메일 고유 ID
  at: string;
  action: 'failed' | 'delayed';
  recipients: string[];
  status?: string;
  reason: string;
  originalMessageIds: string[];
};

type LegacyRow = { key: string; to: string[]; at: string; error?: string };

const norm = (s: string) => s.trim().toLowerCase();
const normId = (s: string) => s.trim().replace(/^<|>$/g, '').toLowerCase();

/**
 * 반송 1건을 기록에 반영한다. Message-ID 가 맞는 시도를 먼저 찾고, 없으면
 * 같은 주소로 반송 전 3일 안에 접수된 가장 최근 시도(예전 기록 포함)에 붙인다.
 * 반송은 이메일 상태만 바꾸고 계약서 서명 상태에는 손대지 않는다.
 */
export function applyBounce(log: MailLog, b: BounceInfo, legacyRows: LegacyRow[] = []): { matched: string | null } {
  if (log.processed.includes(b.source)) return { matched: null };
  const ids = new Set(b.originalMessageIds.map(normId));
  const rcpts = new Set(b.recipients.map(norm));
  const bt = Date.parse(b.at);
  const sentOk = (s: MailStatus) => ['accepted', 'unconfirmed', 'delayed', 'delivered', 'bounced'].includes(s);

  let target = ids.size ? log.attempts.find((a) => a.messageId && ids.has(normId(a.messageId))) : undefined;
  let matchedBy: Bounce['matchedBy'] = 'message-id';
  if (!target) {
    // Message-ID 로 못 찾았을 때만: 같은 주소로 반송 전 3일 안에 접수된 가장 최근 시도.
    // 반송에 Message-ID 가 있는데 우리 기록과 안 맞으면 다른 메일(테스트 메일 등)의 반송일 수 있으니
    // Message-ID 를 가진 새 기록에는 붙이지 않는다.
    target = log.attempts.filter((a) => rcpts.has(norm(a.to)) && sentOk(a.status) && !a.bounce && (ids.size === 0 || !a.messageId)
      && Date.parse(a.createdAt) <= bt && bt - Date.parse(a.createdAt) <= MATCH_WINDOW_MS)
      .sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];
    matchedBy = 'address-time';
  }
  log.processed.push(b.source);
  if (log.processed.length > 1000) log.processed.splice(0, log.processed.length - 1000);

  if (target) {
    // 같은 메일에 대한 반송이 이미 기록돼 있으면 다시 쌓지 않는다 (중복 반송 기록 방지)
    if (target.bounce || (b.action === 'delayed' && target.delay && target.status === 'delayed')) return { matched: target.id };
    if (b.action === 'failed') {
      target.bounce = { at: b.at, reason: b.reason, code: b.status, source: b.source, matchedBy };
      setStatus(target, 'bounced', b.at, b.reason);
    } else if (target.status !== 'bounced') {
      target.delay = { at: b.at, reason: b.reason, source: b.source };
      setStatus(target, 'delayed', b.at, b.reason);
    }
    return { matched: target.id };
  }
  // 예전 기록(Message-ID 없음)에 주소·시각으로 붙인다
  const lr = legacyRows.filter((r) => !r.error && r.to.some((t) => rcpts.has(norm(t))) && Date.parse(r.at) <= bt && bt - Date.parse(r.at) <= MATCH_WINDOW_MS)
    .sort((x, y) => y.at.localeCompare(x.at))[0];
  if (lr) {
    const to = lr.to.find((t) => rcpts.has(norm(t)))!;
    let ov = log.legacy.find((o) => o.key === lr.key && norm(o.to) === norm(to));
    if (!ov) { ov = { key: lr.key, to }; log.legacy.push(ov); }
    if (b.action === 'failed') ov.bounce = { at: b.at, reason: b.reason, code: b.status, source: b.source, matchedBy: 'address-time' };
    else if (!ov.bounce) ov.delay = { at: b.at, reason: b.reason, source: b.source };
    return { matched: `legacy:${lr.key}` };
  }
  return { matched: null };
}

/** 반송 확인을 한 번 돌린 뒤: 오래된 '접수' 를 '전달 미확인' 으로 */
export function ageAttempts(log: MailLog, now: number) {
  let n = 0;
  for (const a of log.attempts) {
    if (a.status === 'accepted' && now - Date.parse(a.createdAt) >= UNCONFIRMED_AFTER_MS) {
      setStatus(a, 'unconfirmed', new Date(now).toISOString(), '반송 확인 기간 동안 반송 없음 (도착 확인은 아님)'); n++;
    }
  }
  return n;
}

/** 예전 mails 기록을 화면용 행으로 바꾼다. 성공 기록도 '전달 확인' 으로 올리지 않는다. */
export type HistoryRow = { key: string; at: string; to: string; recipient: Recipient | '?'; kind: MailKind; status: MailStatus; legacy: boolean; note?: string; attempt?: MailAttempt };

export function legacyRows(reqId: string, mails: { at: string; to: string[]; kind: MailKind; error?: string }[] | undefined, empEmail?: string, adminEmail?: string, overlays: LegacyOverlay[] = []): HistoryRow[] {
  const out: HistoryRow[] = [];
  (mails ?? []).forEach((m, i) => {
    const key = `${reqId}:${i}`;
    const tos = m.to.length ? m.to : [''];
    for (const to of tos) {
      const ov = overlays.find((o) => o.key === key && norm(o.to) === norm(to));
      const recipient: HistoryRow['recipient'] = empEmail && norm(to) === norm(empEmail) ? 'employee' : adminEmail && norm(to) === norm(adminEmail) ? 'admin' : '?';
      const status: MailStatus = m.error ? (!m.to.length || /설정 전|없음/.test(m.error) ? 'unsent' : 'failed') : ov?.bounce ? 'bounced' : ov?.delay ? 'delayed' : 'accepted';
      out.push({ key: `${key}:${to}`, at: m.at, to, recipient, kind: m.kind, status, legacy: true,
        note: m.error ?? (ov?.bounce ? ov.bounce.reason : ov?.delay ? ov.delay.reason : '예전 방식 기록: SMTP 접수만 확인됨 (도착 여부 모름)') });
    }
  });
  return out;
}

/** 받는 사람별 최근 상태 (계약서 목록용) */
export function latestByRecipient(attempts: MailAttempt[], legacy: HistoryRow[]): Partial<Record<Recipient, HistoryRow>> {
  const rows: HistoryRow[] = [
    ...legacy,
    ...attempts.map((a) => ({ key: a.id, at: a.createdAt, to: a.to, recipient: a.recipient, kind: a.kind, status: a.status, legacy: false, note: a.bounce?.reason ?? a.delay?.reason ?? a.error ?? a.check?.message, attempt: a })),
  ].sort((x, y) => x.at.localeCompare(y.at));
  const out: Partial<Record<Recipient, HistoryRow>> = {};
  for (const r of rows) if (r.recipient !== '?') out[r.recipient] = r;
  return out;
}

export function historyRows(attempts: MailAttempt[], legacy: HistoryRow[]) {
  return [
    ...legacy,
    ...attempts.map((a) => ({ key: a.id, at: a.createdAt, to: a.to, recipient: a.recipient, kind: a.kind, status: a.status, legacy: false, note: a.bounce?.reason ?? a.delay?.reason ?? a.error ?? a.check?.message, attempt: a } as HistoryRow)),
  ].sort((x, y) => y.at.localeCompare(x.at));
}
