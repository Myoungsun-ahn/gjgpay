// 이메일 주소 검사: 형식 → 예시·테스트용 도메인 → 흔한 오타 → DNS(MX, Null MX, A/AAAA).
// 순수 모듈(서버 전용 import 없음)이라 테스트에서 resolver 를 바꿔 끼울 수 있다.
import { promises as dnsp } from 'dns';
import { readFileSync } from 'fs';

export type Resolver = {
  resolveMx: (d: string) => Promise<{ exchange: string; priority: number }[]>;
  resolve4: (d: string) => Promise<string[]>;
  resolve6: (d: string) => Promise<string[]>;
};

/**
 * ok      : 보내도 됨
 * invalid : 실제 주소 오류 (형식, 없는 도메인, 메일을 받지 않는 도메인, 예시용 도메인) → 발송 차단
 * temp    : DNS 서버가 응답하지 않는 등 일시적인 문제 → 주소 오류로 단정하지 않음 (발송은 SMTP 서버에 맡김)
 */
export type EmailCheck = {
  status: 'ok' | 'invalid' | 'temp';
  code: 'OK' | 'EMPTY' | 'FORMAT' | 'RESERVED' | 'NXDOMAIN' | 'NULL_MX' | 'NO_MAIL_HOST' | 'DNS_TEMP';
  message: string;
  suggestion?: string;
};

export const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

/** RFC 2606·6761: 예시·테스트용으로 예약된 도메인. 실제 메일을 받을 수 없다. */
const RESERVED = [/^example\.(com|net|org)$/i, /\.example$/i, /\.test$/i, /\.invalid$/i, /\.localhost$/i, /^localhost$/i, /\.example\.(com|net|org)$/i];

/** 한국에서 자주 쓰는 메일 도메인 (오타 안내용) */
const COMMON = ['gmail.com', 'naver.com', 'daum.net', 'hanmail.net', 'kakao.com', 'nate.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'yahoo.com', 'korea.kr', 'me.com', 'live.com'];

function lev(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? d[i - 2][j - 2] + 1 : Infinity);
  return d[a.length][b.length];
}

/** 흔한 도메인과 한두 글자만 다르면 고친 주소를 돌려준다. (예: gmial.com → gmail.com, naver.con → naver.com) */
export function suggestFix(addr: string): string | undefined {
  const at = addr.lastIndexOf('@');
  if (at < 1) return undefined;
  const local = addr.slice(0, at), dom = addr.slice(at + 1).toLowerCase();
  if (COMMON.includes(dom)) return undefined;
  let best: string | undefined, bd = 3;
  for (const c of COMMON) { const x = lev(dom, c); if (x < bd) { bd = x; best = c; } }
  if (best && bd <= (dom.length > 8 ? 2 : 1)) return `${local}@${best}`;
  // gmail 처럼 앞부분이 같은데 끝(.com)만 틀린 경우
  const m = /^(.*)\.(con|cmo|vom|comm|co|cm|nett|ner)$/.exec(dom);
  if (m && COMMON.some((c) => c.startsWith(m[1] + '.'))) return `${local}@${COMMON.find((c) => c.startsWith(m[1] + '.'))}`;
  return undefined;
}

const TEMP_CODES = new Set(['ESERVFAIL', 'ETIMEOUT', 'ECONNREFUSED', 'EREFUSED', 'ECANCELLED', 'ECONNRESET', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'EBADRESP', 'ELOADIPHLPAPI']);
const NO_RECORD = new Set(['ENODATA', 'ENOTFOUND']);
const code = (e: unknown) => (e as { code?: string })?.code ?? 'UNKNOWN';

/**
 * 테스트용: MAIL_DNS_MOCK 에 JSON 파일 경로를 주면 실제 DNS 대신 그 내용을 쓴다.
 * 형식: { "domain": { "mx": [["mx.host", 10]] | [[".", 0]], "a": ["1.2.3.4"], "error": "ENOTFOUND" | "ESERVFAIL" } }
 */
function defaultResolver(): Resolver {
  const f = process.env.MAIL_DNS_MOCK;
  if (!f) return dnsp;
  const db = JSON.parse(readFileSync(f, 'utf8')) as Record<string, { mx?: [string, number][]; a?: string[]; error?: string }>;
  const look = async <T,>(d: string, pick: (r: { mx?: [string, number][]; a?: string[] }) => T[] | undefined): Promise<T[]> => {
    const r = db[d.toLowerCase()];
    if (!r) throw Object.assign(new Error('not found'), { code: 'ENOTFOUND' });
    if (r.error) throw Object.assign(new Error(r.error), { code: r.error });
    const v = pick(r);
    if (!v || !v.length) throw Object.assign(new Error('no data'), { code: 'ENODATA' });
    return v;
  };
  return {
    resolveMx: (d) => look(d, (r) => r.mx?.map(([exchange, priority]) => ({ exchange: exchange === '.' ? '' : exchange, priority }))),
    resolve4: (d) => look(d, (r) => r.a),
    resolve6: () => Promise.reject(Object.assign(new Error('no data'), { code: 'ENODATA' })),
  };
}

const fixMsg = (s?: string) => (s ? ` 혹시 ${s} 아닌가요?` : '');

/**
 * 주소를 검사한다. DNS 가 "없는 도메인"이라고 답해도, 잘 알려진 도메인(gmail.com)까지 못 찾으면
 * 우리 쪽 DNS 장애로 보고 temp 를 돌려준다 (실제 주소 오류와 구분).
 */
export async function checkEmailAddress(raw: string | undefined | null, resolver: Resolver = defaultResolver(), opts: { timeoutMs?: number } = {}): Promise<EmailCheck> {
  const addr = (raw ?? '').trim();
  if (!addr) return { status: 'invalid', code: 'EMPTY', message: '이메일 주소가 비어 있어요.' };
  const suggestion = suggestFix(addr);
  if (!EMAIL_RE.test(addr) || addr.length > 254) return { status: 'invalid', code: 'FORMAT', message: `이메일 형식이 맞지 않아요.${fixMsg(suggestion)}`, suggestion };
  const dom = addr.slice(addr.lastIndexOf('@') + 1).toLowerCase();
  if (RESERVED.some((r) => r.test(dom))) return { status: 'invalid', code: 'RESERVED', message: `${dom} 은(는) 예시·시험용 주소라 메일을 받을 수 없어요. 직원의 실제 이메일로 고쳐 주세요.` };

  const t = opts.timeoutMs ?? 5000;
  const withTimeout = <T,>(p: Promise<T>) => {
    let h: ReturnType<typeof setTimeout> | undefined;
    return Promise.race([p, new Promise<T>((_, rej) => { h = setTimeout(() => rej(Object.assign(new Error('timeout'), { code: 'ETIMEOUT' })), t); })]).finally(() => clearTimeout(h));
  };
  const temp = (c: string): EmailCheck => ({ status: 'temp', code: 'DNS_TEMP', message: `지금은 주소를 확인할 수 없어요 (DNS 응답 없음: ${c}). 주소 오류는 아니며, 메일은 메일 서버가 다시 시도해요.` });

  let mx: { exchange: string; priority: number }[] = [];
  try {
    mx = await withTimeout(resolver.resolveMx(dom));
  } catch (e) {
    const c = code(e);
    if (TEMP_CODES.has(c) || !NO_RECORD.has(c)) return temp(c);
    mx = [];
  }
  // RFC 7505 Null MX: "MX 0 ." → 이 도메인은 메일을 받지 않는다고 선언한 것
  if (mx.length > 0 && mx.every((m) => m.exchange === '' || m.exchange === '.')) {
    return { status: 'invalid', code: 'NULL_MX', message: `${dom} 은(는) 메일을 받지 않는 도메인이에요 (Null MX).${fixMsg(suggestion)}`, suggestion };
  }
  if (mx.length > 0) return { status: 'ok', code: 'OK', message: '확인된 주소예요.', ...(suggestion ? { suggestion, message: `확인된 주소예요.${fixMsg(suggestion)}` } : {}) };

  // MX 가 없으면 A/AAAA 로 받는다 (RFC 5321 암묵적 MX)
  const tries = await Promise.allSettled([withTimeout(resolver.resolve4(dom)), withTimeout(resolver.resolve6(dom))]);
  if (tries.some((x) => x.status === 'fulfilled' && x.value.length > 0)) return { status: 'ok', code: 'OK', message: '확인된 주소예요.' };
  const codes = tries.map((x) => (x.status === 'rejected' ? code(x.reason) : 'ENODATA'));
  if (codes.some((c) => TEMP_CODES.has(c) || !NO_RECORD.has(c))) return temp(codes.find((c) => !NO_RECORD.has(c))!);

  // "없는 도메인" 답을 믿어도 되는지: 잘 알려진 도메인도 못 찾으면 DNS 장애
  try { const ok = await withTimeout(resolver.resolveMx('gmail.com')); if (!ok.length) return temp('PROBE_EMPTY'); }
  catch (e) { return temp(code(e)); }
  return codes.some((c) => c === 'ENOTFOUND')
    ? { status: 'invalid', code: 'NXDOMAIN', message: `${dom} 은(는) 존재하지 않는 도메인이에요.${fixMsg(suggestion)}`, suggestion }
    : { status: 'invalid', code: 'NO_MAIL_HOST', message: `${dom} 에는 메일 서버가 없어요.${fixMsg(suggestion)}`, suggestion };
}
