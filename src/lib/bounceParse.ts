// 반송(DSN) 메일 해석: RFC 3464 multipart/report + Gmail "Address not found" 형식.
// 순수 모듈. 받은 원문(RFC 822)에서 받는 사람, 사유, 원래 메일의 Message-ID 를 꺼낸다.
import type { BounceInfo } from './mailLog';

type Part = { headers: Record<string, string>; body: string };

function splitHeaders(raw: string): Part {
  const i = raw.search(/\r?\n\r?\n/);
  const head = i < 0 ? raw : raw.slice(0, i);
  const body = i < 0 ? '' : raw.slice(i).replace(/^\r?\n\r?\n/, '');
  const headers: Record<string, string> = {};
  for (const line of head.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const m = /^([A-Za-z0-9-]+):\s*(.*)$/.exec(line);
    if (m) { const k = m[1].toLowerCase(); headers[k] = headers[k] ? `${headers[k]}\n${m[2]}` : m[2]; }
  }
  return { headers, body };
}

function decode(p: Part): string {
  const enc = (p.headers['content-transfer-encoding'] ?? '').toLowerCase();
  if (enc === 'base64') return Buffer.from(p.body.replace(/\s/g, ''), 'base64').toString('utf8');
  if (enc === 'quoted-printable') return p.body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  return p.body;
}

/** 모든 MIME 조각을 평평하게 펼친다 (message/rfc822 안쪽도). */
function walk(raw: string, depth = 0, out: Part[] = []): Part[] {
  const p = splitHeaders(raw);
  out.push(p);
  if (depth > 6) return out;
  const ct = p.headers['content-type'] ?? '';
  const bm = /boundary="?([^";\s]+)"?/i.exec(ct);
  if (/^multipart\//i.test(ct) && bm) {
    const b = bm[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const chunks = p.body.split(new RegExp(`\\r?\\n?--${b}(?:--)?[ \\t]*\\r?\\n?`));
    for (const c of chunks) if (c.trim()) walk(c, depth + 1, out);
  } else if (/^message\/rfc822|^text\/rfc822-headers/i.test(ct)) {
    walk(decode(p), depth + 1, out);
  }
  return out;
}

const field = (txt: string, name: string) => {
  const re = new RegExp(`^${name}:\\s*(.+(?:\\r?\\n[ \\t].+)*)`, 'gim');
  const out: string[] = []; let m: RegExpExecArray | null;
  while ((m = re.exec(txt))) out.push(m[1].replace(/\r?\n[ \t]+/g, ' ').trim());
  return out;
};
const addr = (s: string) => s.replace(/^rfc822;\s*/i, '').replace(/[<>]/g, '').trim().toLowerCase();

/** 반송·지연 알림이면 정보를 돌려주고, 아니면 null */
export function parseBounce(raw: string, source: string, fallbackDate?: string): BounceInfo | null {
  const parts = walk(raw);
  const top = parts[0].headers;
  const from = (top['from'] ?? '').toLowerCase();
  const subject = top['subject'] ?? '';
  const isReport = /multipart\/report/i.test(top['content-type'] ?? '') && /report-type="?delivery-status/i.test(top['content-type'] ?? '');
  const looksLike = isReport || /mailer-daemon|postmaster/.test(from) || !!top['x-failed-recipients'] || /delivery status notification|undeliverable|returned mail|delivery failure|failure notice|반송/i.test(subject);
  if (!looksLike) return null;

  const ds = parts.find((p) => /^message\/(global-)?delivery-status/i.test(p.headers['content-type'] ?? ''));
  const dsText = ds ? decode(ds) : '';
  const actions = field(dsText, 'Action').map((a) => a.toLowerCase());
  const recipients = [...new Set([
    ...field(dsText, 'Final-Recipient').map(addr),
    ...field(dsText, 'Original-Recipient').map(addr),
    ...(top['x-failed-recipients'] ?? '').split(/[,\n]/).map(addr),
  ].filter((x) => x.includes('@')))];
  const status = field(dsText, 'Status')[0];
  const diag = field(dsText, 'Diagnostic-Code')[0]?.replace(/^smtp;\s*/i, '');

  let action: BounceInfo['action'] | null = actions.includes('failed') ? 'failed' : actions.includes('delayed') ? 'delayed' : null;
  if (!action) {
    if (/\(delay\)|delayed|지연/i.test(subject)) action = 'delayed';
    else if (top['x-failed-recipients'] || /failure|undeliver|returned|반송/i.test(subject)) action = 'failed';
  }
  if (!action) return null;

  // 원래 메일의 Message-ID: 반송 메일 자신의 Message-ID 는 빼고, 첨부된 원본 헤더에서 찾는다
  const own = (top['message-id'] ?? '').trim();
  const ids = new Set<string>();
  for (const p of parts.slice(1)) for (const v of [p.headers['message-id']]) if (v && /<[^>]+>/.test(v) && v.trim() !== own) ids.add(/<[^>]+>/.exec(v)![0]);
  for (const v of (top['in-reply-to'] ?? '').match(/<[^>]+>/g) ?? []) ids.add(v);
  for (const v of (top['references'] ?? '').match(/<[^>]+>/g) ?? []) ids.add(v);

  // 사람이 읽는 사유: Diagnostic-Code > 본문 첫 설명
  let reason = diag ?? '';
  if (!reason) {
    const txt = parts.filter((p) => /^text\/plain/i.test(p.headers['content-type'] ?? '') || !p.headers['content-type']).map(decode).join('\n');
    reason = txt.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^-+$/.test(l)).slice(0, 3).join(' ').slice(0, 300);
  }
  if (/null mx|does not accept mail/i.test(reason) && !/Null MX/.test(reason)) reason = `받는 도메인이 메일을 받지 않음 (Null MX) · ${reason}`;
  const dateHdr = top['date'];
  const at = dateHdr && !isNaN(Date.parse(dateHdr)) ? new Date(dateHdr).toISOString() : fallbackDate ?? new Date().toISOString();
  return { source, at, action, recipients, status, reason: reason.slice(0, 500) || (action === 'failed' ? '반송됨 (사유 없음)' : '전달 지연'), originalMessageIds: [...ids] };
}
