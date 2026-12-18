import 'server-only';
import { promises as fs } from 'fs';
import path from 'path';
import { parseBounce } from './bounceParse';
import { ageAttempts, applyBounce } from './mailLog';
import { getMailLog, saveMailLog } from './mailStore';
import { getEmployees } from './data';

/** 반송 메일을 가져오는 곳. 기존 Gmail SMTP 계정의 받은편지함을 Gmail API(읽기 전용)로 본다. */
type Source = { name: string; fetch: (skip: Set<string>) => Promise<{ id: string; raw: string; at?: string }[]> };

export function bounceSourceName(): 'gmail' | 'mock' | null {
  if (process.env.BOUNCE_SOURCE === 'mock' || process.env.MAIL_TRANSPORT === 'mock') return 'mock';
  if (process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET && process.env.GMAIL_REFRESH_TOKEN) return 'gmail';
  return null;
}

const mockSource: Source = {
  name: 'mock',
  async fetch(skip) {
    const dir = path.join(process.cwd(), '.data', 'mock-inbox');
    const files = await fs.readdir(dir).catch(() => [] as string[]);
    const out = [];
    for (const f of files.filter((x) => x.endsWith('.eml')).sort()) {
      const id = `mock:${f}`;
      if (!skip.has(id)) out.push({ id, raw: await fs.readFile(path.join(dir, f), 'utf8') });
    }
    return out;
  },
};

const gmailSource: Source = {
  name: 'gmail',
  async fetch(skip) {
    const tr = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: process.env.GMAIL_CLIENT_ID!, client_secret: process.env.GMAIL_CLIENT_SECRET!, refresh_token: process.env.GMAIL_REFRESH_TOKEN!, grant_type: 'refresh_token' }) });
    const tj = (await tr.json().catch(() => ({}))) as { access_token?: string; error?: string; error_description?: string };
    if (!tr.ok || !tj.access_token) throw new Error(`Gmail 로그인 실패: ${tj.error ?? tr.status} ${tj.error_description ?? ''}`.trim());
    const auth = { authorization: `Bearer ${tj.access_token}` };
    const base = 'https://gmail.googleapis.com/gmail/v1/users/me/messages';
    // 반송·지연 알림만: 보낸이 mailer-daemon/postmaster, 최근 4일
    const q = 'from:(mailer-daemon OR postmaster) newer_than:4d';
    const lr = await fetch(`${base}?${new URLSearchParams({ q, maxResults: '50', includeSpamTrash: 'true' })}`, { headers: auth });
    if (!lr.ok) throw new Error(`Gmail 목록 조회 실패: ${lr.status}`);
    const lj = (await lr.json()) as { messages?: { id: string }[] };
    const out = [];
    for (const m of lj.messages ?? []) {
      const id = `gmail:${m.id}`;
      if (skip.has(id)) continue;
      const gr = await fetch(`${base}/${m.id}?format=raw`, { headers: auth });
      if (!gr.ok) continue;
      const gj = (await gr.json()) as { raw?: string; internalDate?: string };
      if (!gj.raw) continue;
      out.push({ id, raw: Buffer.from(gj.raw, 'base64url').toString('utf8'), at: gj.internalDate ? new Date(Number(gj.internalDate)).toISOString() : undefined });
    }
    return out;
  },
};

export const BOUNCE_INTERVAL_MS = 5 * 60 * 1000;

/**
 * 반송 확인 1회. 5분 안에 이미 돌았으면 건너뜀(force 제외).
 * 이메일 발송 기록(data/mail-log.json)만 고치고, 직원·계약서 자료는 읽기만 한다.
 */
export async function runBounceCheck(opts: { force?: boolean; now?: number } = {}) {
  const now = opts.now ?? Date.now();
  const name = bounceSourceName();
  const log = await getMailLog();
  if (!name) return { ran: false, reason: '반송 자동 확인이 아직 설정되지 않았어요.' as string, found: 0, matched: 0 };
  if (!opts.force && log.lastCheck && now - Date.parse(log.lastCheck.at) < BOUNCE_INTERVAL_MS - 10_000) return { ran: false, reason: '최근 5분 안에 확인했어요.', found: 0, matched: 0 };
  const src = name === 'gmail' ? gmailSource : mockSource;
  let found = 0, matched = 0;
  try {
    const msgs = await src.fetch(new Set(log.processed));
    const emps = await getEmployees();
    const legacy = emps.flatMap((e) => (e.signRequests ?? []).flatMap((r) => (r.mails ?? []).map((m, i) => ({ key: `${r.id}:${i}`, to: m.to, at: m.at, error: m.error }))));
    for (const m of msgs) {
      const b = parseBounce(m.raw, m.id, m.at);
      if (!b) { log.processed.push(m.id); continue; }   // 반송이 아니면 다시 보지 않게 표시만
      found++;
      if (applyBounce(log, b, legacy).matched) matched++;
    }
    ageAttempts(log, now);
    log.lastCheck = { at: new Date(now).toISOString(), ok: true, found, source: src.name };
  } catch (e) {
    log.lastCheck = { at: new Date(now).toISOString(), ok: false, found, source: src.name, error: e instanceof Error ? e.message.slice(0, 200) : '확인 실패' };
  }
  await saveMailLog(log);
  return { ran: true, reason: log.lastCheck.error ?? '', found, matched };
}
