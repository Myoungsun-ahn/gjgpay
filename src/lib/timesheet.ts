// 파트타이머 조교 근무 기록 계산. 서버와 화면에서 같이 쓰는 순수 함수만 둔다.

export type WorkEntry = {
  id: string;
  date: string;      // 2026-12-03
  start: string;     // 17:30
  end: string;       // 22:30
  breakMin: number;  // 휴게 (분)
  task: string;      // 조교 …
};

export type SheetStatus = 'draft' | 'submitted' | 'approved';

export type Timesheet = {
  empId: string;
  period: string;    // 2026-12
  entries: WorkEntry[];
  status: SheetStatus;
  submittedAt?: string;
  approvedAt?: string;
  returnMemo?: string;   // 원장님이 돌려보낼 때 남긴 말
  returnedAt?: string;
  sentAt?: string;       // 명세서에 넣은 시각
  updatedAt?: string;
};

export type WeekSum = { label: string; from: string; to: string; minutes: number; days: number; holidayPay: number; countsHere: boolean };

export type PayCalc = {
  wage: number;
  minutes: number;
  days: number;
  basePay: number;
  holidayPay: number;
  gross: number;
  incomeTax: number;   // 사업소득세 3%
  localTax: number;    // 지방소득세 0.3%
  net: number;
  weeks: WeekSum[];
};

export const STATUS_LABEL: Record<SheetStatus, string> = { draft: '작성 중', submitted: '제출', approved: '확인 완료' };
export const TASKS = ['조교', '채점', '자습실 관리', '수업 보조', '상담실 보조', '기타'];
const DAY = ['일', '월', '화', '수', '목', '금', '토'];

export const toMin = (t: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
export const workMinutes = (e: Pick<WorkEntry, 'start' | 'end' | 'breakMin'>) => {
  const s = toMin(e.start), t = toMin(e.end);
  if (!Number.isFinite(s) || !Number.isFinite(t) || t <= s) return 0;
  return Math.max(0, t - s - (e.breakMin || 0));
};
export const hoursText = (min: number) => {
  const h = Math.floor(min / 60), m = min % 60;
  return m ? (h ? `${h}시간 ${m}분` : `${m}분`) : `${h}시간`;
};
export const hShort = (min: number) => `${Math.round((min / 60) * 100) / 100}h`;
export const won = (n: number) => n.toLocaleString('ko-KR');

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const parseDate = (s: string) => new Date(`${s}T00:00:00Z`);
export const weekday = (s: string) => DAY[parseDate(s).getUTCDay()];
export const dateLabel = (s: string) => `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))} (${weekday(s)})`;
export const daysInMonth = (period: string) => { const [y, m] = period.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
export const prevPeriod = (period: string) => { const [y, m] = period.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`; };
export const nextPeriod = (period: string) => { const [y, m] = period.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`; };
export const periodLabel = (p: string) => `${p.slice(0, 4)}년 ${Number(p.slice(5, 7))}월`;
/** 한국 시간 기준 오늘 */
export const todayKST = () => ymd(new Date(Date.now() + 9 * 3600e3));

const floor10 = (n: number) => Math.floor(n / 10) * 10;

/**
 * 월 급여 계산.
 * - 기본 급여 = 실제 근무시간 × 시급 (원 미만 버림)
 * - 주휴수당: 월~일 한 주의 근무시간이 15시간 이상이면 (주 근무시간 ÷ 40 × 8시간 × 시급, 최대 8시간분).
 *   한 주가 두 달에 걸치면 그 주의 일요일이 속한 달에 지급한다. 지난달 기록(prev)도 함께 넣어 주 합계를 정확히 낸다.
 */
export function calcPay(period: string, entries: WorkEntry[], wage: number, prev: WorkEntry[] = [], next: WorkEntry[] = []): PayCalc {
  const own = entries.filter((e) => e.date.startsWith(period));
  const minutes = own.reduce((s, e) => s + workMinutes(e), 0);
  const days = new Set(own.filter((e) => workMinutes(e) > 0).map((e) => e.date)).size;
  const basePay = Math.floor((minutes / 60) * wage);
  const all = [...prev, ...own, ...next];

  const first = parseDate(`${period}-01`);
  const last = parseDate(`${period}-${pad(daysInMonth(period))}`);
  const monday = new Date(first); monday.setUTCDate(first.getUTCDate() - ((first.getUTCDay() + 6) % 7));
  const weeks: WeekSum[] = [];
  for (let d = monday, i = 1; d <= last; d = new Date(d.getTime() + 7 * 864e5), i++) {
    const sun = new Date(d.getTime() + 6 * 864e5);
    const from = ymd(d), to = ymd(sun);
    const inWeek = all.filter((e) => e.date >= from && e.date <= to);
    const wm = inWeek.reduce((s, e) => s + workMinutes(e), 0);
    const countsHere = to.startsWith(period);
    const holidayPay = countsHere && wm >= 15 * 60 ? Math.floor((Math.min(wm, 40 * 60) / 60 / 40) * 8 * wage) : 0;
    const shownFrom = from < `${period}-01` ? `${period}-01` : from;
    const shownTo = to > ymd(last) ? ymd(last) : to;
    weeks.push({ label: `${i}주`, from: shownFrom, to: shownTo, minutes: wm, days: new Set(inWeek.filter((e) => workMinutes(e) > 0).map((e) => e.date)).size, holidayPay, countsHere });
  }
  const holidayPay = weeks.reduce((s, w) => s + w.holidayPay, 0);
  const gross = basePay + holidayPay;
  // 파트타이머 조교 급여는 3.3%(사업소득)로 신고 (원장님 결정 2026-12-13). 10원 미만 버림 — build.ts의 tax3/local03과 같은 방식
  const incomeTax = floor10(gross * 0.03);
  const localTax = floor10(incomeTax * 0.1);
  return { wage, minutes, days, basePay, holidayPay, gross, incomeTax, localTax, net: gross - incomeTax - localTax, weeks };
}

/** 원장님이 확인할 만한 기록 */
export function entryFlags(e: WorkEntry): string[] {
  const out: string[] = [];
  const s = toMin(e.start), t = toMin(e.end);
  if (!(t > s)) out.push('퇴근이 출근보다 빨라요');
  if (s < 7 * 60) out.push(`이른 출근 ${e.start}`);
  const span = t - s;
  const br = e.breakMin || 0;
  if (span >= 8 * 60 && br < 60) out.push('8시간 이상 근무 휴게 1시간 미만');
  else if (span >= 4 * 60 && br < 30) out.push('4시간 이상 근무 휴게 없음');
  if (workMinutes(e) > 8 * 60) out.push('하루 8시간 초과');
  return out;
}

export function sheetFlags(period: string, entries: WorkEntry[], calc: PayCalc): string[] {
  const out = new Set<string>();
  for (const e of entries) for (const f of entryFlags(e)) out.add(`${dateLabel(e.date)} ${f}`);
  const byDate = new Map<string, WorkEntry[]>();
  for (const e of entries) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  for (const [d, es] of byDate) {
    const sorted = [...es].sort((a, b) => a.start.localeCompare(b.start));
    for (let i = 1; i < sorted.length; i++) if (toMin(sorted[i].start) < toMin(sorted[i - 1].end)) out.add(`${dateLabel(d)} 근무 시간이 겹쳐요`);
  }
  if (entries.some((e) => e.date > todayKST())) out.add('아직 오지 않은 날짜에 기록이 있어요');
  for (const w of calc.weeks) if (w.countsHere && w.minutes >= 15 * 60) out.add(`${w.label} 15시간 이상 → 주휴수당 발생`);
  void period;
  return [...out];
}

export function sortEntries(es: WorkEntry[]) { return [...es].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start)); }

/** 10분 단위 시각 목록 (05:00 ~ 24:00) */
export const TIME_OPTIONS = (() => { const out: string[] = []; for (let m = 5 * 60; m <= 24 * 60; m += 10) out.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`); return out; })();

export type EntryInput = { id?: string; date: string; start: string; end: string; breakMin: number; task: string };

export function checkEntry(period: string, x: EntryInput): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date) || !x.date.startsWith(period)) return '날짜를 다시 골라 주세요.';
  const s = toMin(x.start), t = toMin(x.end);
  if (!Number.isFinite(s) || !Number.isFinite(t)) return '출근·퇴근 시각을 골라 주세요.';
  if (t <= s) return '퇴근 시각이 출근보다 늦어야 해요.';
  const br = Math.round(Number(x.breakMin) || 0);
  if (br < 0 || br >= t - s) return '휴게시간이 근무시간보다 길어요.';
  return null;
}

export function applyEntry(entries: WorkEntry[], x: EntryInput): WorkEntry[] {
  const e: WorkEntry = { id: x.id || globalThis.crypto.randomUUID().slice(0, 8), date: x.date, start: x.start, end: x.end,
    breakMin: Math.round(Number(x.breakMin) || 0), task: String(x.task || '조교').slice(0, 30) };
  return x.id && entries.some((o) => o.id === x.id) ? entries.map((o) => (o.id === x.id ? e : o)) : [...entries, e];
}


/**
 * 한국 공휴일(대체공휴일 포함). 달력에 빨간색으로 표시만 하고 근무 입력은 막지 않는다
 * (학원은 공휴일에도 근무함 — 원장님 2026-12-13). 임시공휴일이 새로 지정되면 여기에 추가.
 */
export const KR_HOLIDAYS: Record<string, string> = {
  '2026-01-01': '신정', '2026-02-16': '설날 연휴', '2026-02-17': '설날', '2026-02-18': '설날 연휴',
  '2026-03-01': '삼일절', '2026-03-02': '대체공휴일', '2026-05-01': '노동절', '2026-05-05': '어린이날',
  '2026-05-24': '부처님오신날', '2026-05-25': '대체공휴일', '2026-06-03': '지방선거', '2026-06-06': '현충일',
  '2026-07-17': '제헌절', '2026-08-15': '광복절', '2026-08-17': '대체공휴일',
  '2026-09-24': '추석 연휴', '2026-09-25': '추석', '2026-09-26': '추석 연휴',
  '2026-10-03': '개천절', '2026-10-05': '대체공휴일', '2026-10-09': '한글날', '2026-12-25': '성탄절',
  '2027-01-01': '신정', '2027-02-06': '설날 연휴', '2027-02-07': '설날', '2027-02-08': '설날 연휴', '2027-02-09': '대체공휴일',
  '2027-03-01': '삼일절', '2027-05-01': '노동절', '2027-05-03': '대체공휴일', '2027-05-05': '어린이날',
  '2027-05-13': '부처님오신날', '2027-06-06': '현충일', '2027-07-17': '제헌절', '2027-07-19': '대체공휴일',
  '2027-08-15': '광복절', '2027-08-16': '대체공휴일',
  '2027-09-14': '추석 연휴', '2027-09-15': '추석', '2027-09-16': '추석 연휴',
  '2027-10-03': '개천절', '2027-10-04': '대체공휴일', '2027-10-09': '한글날', '2027-10-11': '대체공휴일',
  '2027-12-25': '성탄절', '2027-12-27': '대체공휴일',
};
export const holidayName = (d: string): string | undefined => KR_HOLIDAYS[d];
