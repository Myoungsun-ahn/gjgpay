// 급여 1차 정리 (세무사에게 보내기 전): 월급 일할 계산, 내신·방학 특강 수당, 세무사 양식 엑셀.
// 화면(브라우저)과 서버가 같이 쓰므로 server-only 를 넣지 않는다.
import type { EmpType } from './types';

export const NAESIN = '내신대비수당';
export const SPECIAL = '방학특강수당';
export const MEAL = '식대';

export type DraftRow = {
  key: string;             // empId, 또는 새로 넣은 사람은 'new-xxxx'
  empId?: string;
  name: string;
  birth6: string;
  type: EmpType;
  role: string;            // 강사 / 상담실 / 파트조교 / 청소 ...
  joinDate?: string;       // 원장님 엑셀에 적는 입사일 글자 그대로 (예: 26년12월15일)
  monthly: number;         // 한 달을 다 일했을 때의 월급여 (식대 포함)
  meal: number;            // 월급여 중 식대 (근로만, 비과세). 자가운전보조금은 2026-12-18 원장님 결정으로 없앰
  start?: string;          // 이 달 근무 시작일 (중간 입사) YYYY-MM-DD
  end?: string;            // 이 달 마지막 근무일 (중간 퇴사) YYYY-MM-DD
  naesin: number;          // 내신기간 추가 근무 수당
  special: number;         // 방학 특강 수당
  extras: { label: string; amount: number }[];
  include: boolean;        // 이번 달 명단에 넣을지
  from?: 'parttime';       // 파트타이머 조교 근무 기록에서 금액을 가져옴
  memo?: string;
};

export type Draft = { period: string; rows: DraftRow[]; updatedAt?: string; seededFrom?: string };

const pad = (n: number) => String(n).padStart(2, '0');
export const daysIn = (period: string) => { const [y, m] = period.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
export const won = (n: number) => n.toLocaleString('ko-KR');
export const floor10 = (n: number) => Math.floor(n / 10) * 10;
const dayOf = (s: string) => Number(s.slice(8, 10));

/** '24년 4월20일', '26년4월6일신고', '2026-12-15', '2026.12.15' → '2026-12-15' */
export function parseKDate(text?: string): string | null {
  if (!text) return null;
  const t = text.replace(/\s/g, '');
  let m = t.match(/(\d{2,4})년(\d{1,2})월(\d{1,2})일/);
  if (!m) m = t.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (!m) m = t.match(/^(\d{2})[-./](\d{1,2})[-./](\d{1,2})/);
  if (!m) return null;
  const y = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
  return `${y}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`;
}
/** '2026-12-15' → '26년12월15일' (원장님 엑셀 표기) */
/** 엑셀에서 딸려온 줄바꿈 찌꺼기(_x000d_) 정리 */
export const cleanText = (s?: string) => s?.replace(/_x000d_/gi, '').replace(/\r/g, '').trim() || undefined;

export const kDate = (iso: string) => `${iso.slice(2, 4)}년${Number(iso.slice(5, 7))}월${Number(iso.slice(8, 10))}일`;
/** '2026-12' → '26년12월' */
export const kPeriod = (period: string) => `${period.slice(2, 4)}년${Number(period.slice(5, 7))}월`;

export type RowCalc = {
  days: number;            // 이 달 날짜 수
  worked: number;          // 일한 날 수 (달력 기준)
  prorated: boolean;
  base: number;            // 월기본급여 (식대 뺀 금액, 일할 반영)
  meal: number;            // 식대 (일할 반영)
  items: { label: string; amount: number }[]; // 엑셀 '내역/금액' 칸에 들어갈 것 (식대 → 수당 → 기타)
  total: number;           // 월급여 신고 (= 기본급 + 모든 항목)
  note?: string;           // 일할 계산 설명
  problems: string[];
};

/** 월급 일할 계산: 월급 × 근무일수 ÷ 그 달 날짜 수 (10원 미만 버림), 기본급과 식대를 따로 계산 */
export function calcRow(period: string, r: DraftRow): RowCalc {
  const days = daysIn(period);
  const first = `${period}-01`, last = `${period}-${pad(days)}`;
  const problems: string[] = [];
  let s = 1, e = days;
  if (r.start && r.start > first) s = r.start > last ? days + 1 : dayOf(r.start);
  if (r.end && r.end < last) e = r.end < first ? 0 : dayOf(r.end);
  const worked = Math.max(0, e - s + 1);
  if (r.start && r.end && r.end < r.start) problems.push('마지막 근무일이 시작일보다 빨라요.');
  const prorated = worked < days && r.monthly > 0 && r.from !== 'parttime';
  const mealFull = r.type === '근로' ? Math.min(r.meal || 0, r.monthly) : 0;
  const baseFull = r.monthly - mealFull;
  const base = prorated ? floor10((baseFull * worked) / days) : baseFull;
  const meal = prorated ? floor10((mealFull * worked) / days) : mealFull;
  const items = [
    ...(meal ? [{ label: MEAL, amount: meal }] : []),
    ...(r.naesin ? [{ label: NAESIN, amount: r.naesin }] : []),
    ...(r.special ? [{ label: SPECIAL, amount: r.special }] : []),
    ...r.extras.filter((x) => x.amount),
  ];
  for (const x of r.extras) if (x.amount && !x.label.trim()) problems.push('추가 항목 이름이 비어 있어요.');
  const total = base + items.reduce((a, b) => a + b.amount, 0);
  const note = prorated
    ? `${worked === 0 ? '이 달 근무 없음' : `${s}일~${e}일 ${worked}일 근무`} · 월급 ${won(r.monthly)}원 × ${worked}/${days}일`
    : undefined;
  if (r.include && total === 0) problems.push('지급할 금액이 0원이에요.');
  return { days, worked, prorated, base, meal, items, total, note, problems };
}

/** 사이트에서 정리한 급여 → 자료 올리기(①엑셀)와 같은 모양 */
export function draftToExcelRows(d: Draft) {
  return d.rows.filter((r) => r.include).map((r) => {
    const c = calcRow(d.period, r);
    return {
      role: r.role, type: r.type, name: r.name, birth6: r.birth6, joinDate: r.joinDate,
      reported: c.total, base: c.base, extras: c.items.map((x) => ({ ...x })), problems: c.note ? [`일할 계산: ${c.note}`] : [],
    };
  });
}

export type LocalInfo = { rrn?: string; account?: string; bank?: string };

/** 세무사에게 보내는 '급여/사업소득 지급대장' 시트 (원장님 엑셀과 같은 칸 순서).
 *  주민등록번호·계좌는 local(사이트에 암호화 보관된 주민번호, 없으면 원장님 컴퓨터 엑셀에서 브라우저가 읽은 것)로 채운다. */
export function taxSheetAoa(d: Draft, local: (r: DraftRow) => LocalInfo | undefined) {
  const rows = d.rows.filter((r) => r.include);
  const calcs = rows.map((r) => calcRow(d.period, r));
  const pairs = Math.max(3, ...calcs.map((c) => c.items.length));
  const head = ['NO', '구분', '이름', '주민등록번호', '계좌번호', '입사일', '귀속월', '월급여 신고', '월기본급여'];
  for (let i = 0; i < pairs; i++) head.push(i === 0 ? '내역' : '추가지급내역', '금액');
  head.push('급여 계좌번호', '비고');
  const title = `${d.period.slice(0, 4)}. ${Number(d.period.slice(5, 7))}월 급여/사업소득 지급대장`;
  const aoa: (string | number | null)[][] = [[title], ['규장각 주식회사 (417-81-52476)'], head];
  rows.forEach((r, i) => {
    const c = calcs[i];
    const li = local(r) ?? {};
    const line: (string | number | null)[] = [
      r.role, r.type, r.name, li.rrn ?? `${r.birth6}-`, li.account ?? '', cleanText(r.joinDate) ?? '', kPeriod(d.period), c.total, c.base,
    ];
    for (let k = 0; k < pairs; k++) { const it = c.items[k]; line.push(it ? it.label : null, it ? it.amount : null); }
    line.push(li.bank ?? '', [c.note, r.memo].filter(Boolean).join(' / '));
    aoa.push(line);
  });
  return { aoa, pairs, count: rows.length, total: calcs.reduce((a, c) => a + c.total, 0) };
}
