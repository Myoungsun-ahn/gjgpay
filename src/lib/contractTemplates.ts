// 사이트용 어댑터: 계약서 문구·항목·계산은 contract-templates.mjs(원본)에서 가져오고,
// 여기서는 화면 입력값(문자열) ↔ 원본 값 변환, 화면/PDF용 블록 변환만 한다.
import { CONTRACT_TEMPLATES, TEMPLATE_ORDER, TEMPLATE_LABELS, applyDefaults, derive, fieldsFor, renderContract, scheduleHours,
  type RenderedContract, type TplField, type TplValues } from './contract-templates.mjs';

export { TEMPLATE_ORDER, TEMPLATE_LABELS, CONTRACT_TEMPLATES, fieldsFor, scheduleHours };
export type { TplField };
export type Values = Record<string, string>; // 화면 입력값 (체크=‘1’/‘’, 시간표=JSON)
export type ScheduleRow = { day: string; start: string; end: string; breakStart: string; breakEnd: string };
export const WEEKDAYS = ['월요일', '화요일', '수요일', '목요일', '금요일', '토요일', '일요일'];

export type Party = { label: string; lines: string[]; sign: 'company' | 'worker' };
export type Block =
  | { k: 'title'; t: string; sub?: string }
  | { k: 'h'; t: string }
  | { k: 'p'; t: string }
  | { k: 'ol'; items: string[]; labels: string[] }
  | { k: 'table'; rows: string[][]; widths: number[] }
  | { k: 'date'; t: string }
  | { k: 'parties'; parties: Party[] }
  | { k: 'confirm'; lines: string[] };

const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮';
export const isTemplate = (id: string): id is keyof typeof CONTRACT_TEMPLATES => id in CONTRACT_TEMPLATES;
export const num = (s?: string) => { const n = Number(String(s ?? '').replace(/[^\d.-]/g, '')); return Number.isFinite(n) ? n : 0; };
export const parseSchedule = (s?: string): ScheduleRow[] => { try { const r = JSON.parse(s || '[]'); return Array.isArray(r) ? r : []; } catch { return []; } };

/** 화면 입력값 → 원본 모듈이 쓰는 값 (금액·숫자는 number, 체크는 boolean, 시간표는 배열) */
export function normalize(typeId: string, raw: Values): TplValues {
  const out: TplValues = {};
  for (const [k, v] of Object.entries(raw)) out[k] = v;
  for (const f of fieldsFor(typeId)) {
    const v = raw[f.key];
    if (f.type === 'checkbox') out[f.key] = v === '1';
    else if (f.type === 'money' || f.type === 'number' || f.type === 'percent') out[f.key] = v === undefined || v === '' ? undefined : num(v);
    else if (f.type === 'schedule') out[f.key] = parseSchedule(v).filter((r) => r.day && r.start && r.end);
  }
  return out;
}
/** 원본 기본값 → 화면 입력값 */
export function initialValues(typeId: string, emp: { name: string; birth6: string; joinDate?: string; email?: string; address?: string; phone?: string; bank?: string; account?: string }, settings: { companyAddress?: string; workplace?: string }, today: string): Values {
  const d = applyDefaults(typeId, { empEmail: emp.email || undefined, empAddress: emp.address || undefined, empPhone: emp.phone || undefined,
    bank: emp.bank || undefined, account: emp.account || undefined,
    workplace: settings.workplace || undefined }, { employee: emp, settings, today });
  const out: Values = {};
  for (const f of fieldsFor(typeId)) {
    const v = d[f.key];
    out[f.key] = v === undefined || v === null ? '' : f.type === 'checkbox' ? (v ? '1' : '') : f.type === 'schedule' ? JSON.stringify(v) : String(v);
  }
  if (!out.startDate && emp.joinDate) out.startDate = emp.joinDate;
  if (d.joinDate) out.joinDate = String(d.joinDate);
  return out;
}

export function testShow(expr: string | undefined, ctx: TplValues) {
  if (!expr) return true;
  if (expr.startsWith('!')) return !ctx[expr.slice(1)];
  if (expr.includes('==')) { const [k, val] = expr.split('=='); return String(ctx[k]) === val; }
  return !!ctx[expr];
}
export function context(typeId: string, raw: Values) { const v = normalize(typeId, raw); return { ...v, ...derive(typeId, v) } as TplValues; }
export function visibleFields(typeId: string, raw: Values) { const ctx = context(typeId, raw); return fieldsFor(typeId).filter((f) => testShow(f.showIf, ctx)); }
/** 직원이 서명 전에 직접 입력하는 항목 (주소·연락처·이메일, ⑥은 급여 계좌도) */
export const selfFields = (typeId: string) => fieldsFor(typeId).filter((f) => f.source === 'self');
export function missingFields(typeId: string, raw: Values, opts: { skipSelf?: boolean; skipBirth?: boolean } = {}) {
  return visibleFields(typeId, raw).filter((f) => {
    if (!f.required) return false;
    if (opts.skipBirth && f.key === 'empBirth') return false; // 생년월일을 모르는 직원: 서명 전 주민등록번호로 채움
    if (opts.skipSelf && f.source === 'self') return false; // 원본의 missingRequired 규칙과 같음 (보일 때만 필수)
    if (f.type === 'schedule') return parseSchedule(raw[f.key]).filter((r) => r.day && r.start && r.end).length === 0;
    return !String(raw[f.key] ?? '').trim();
  }).map((f) => f.label);
}
/** 법 위반이라 저장을 막는 경고 (최저임금 미만, 연차수당 법정액 미만) */
export const blockingWarnings = (w: string[]) => w.filter((x) => /최저임금|법정 최소액/.test(x));

export function render(typeId: string, raw: Values): RenderedContract { return renderContract(typeId, normalize(typeId, raw)); }

/** 원본 렌더 결과 → 화면/PDF 블록 */
export function toBlocks(doc: RenderedContract): Block[] {
  const out: Block[] = [{ k: 'title', t: doc.title, sub: doc.subtitle }, { k: 'p', t: doc.preamble }];
  if (doc.intro) out.push({ k: 'p', t: doc.intro });
  for (const a of doc.articles) {
    out.push({ k: 'h', t: a.title });
    const total = a.blocks.reduce((s, b) => s + (b.items?.length ?? 0), 0);
    for (const b of a.blocks) {
      if (b.p) out.push({ k: 'p', t: b.p });
      if (b.items?.length) {
        if (total === 1) out.push({ k: 'p', t: b.items[0] });
        else out.push({ k: 'ol', items: b.items, labels: b.items.map((_, i) => CIRCLED[(b.start ?? 1) - 1 + i] ?? `${(b.start ?? 1) + i}.`) });
      }
      if (b.table) {
        const n = b.table.head.length;
        out.push({ k: 'table', rows: [b.table.head, ...b.table.rows], widths: n === 3 ? [0.24, 0.26, 0.5] : n === 4 ? [0.2, 0.3, 0.3, 0.2] : Array(n).fill(1 / n) });
      }
    }
    if (a.confirm) out.push({ k: 'confirm', lines: a.confirm.lines });
  }
  out.push({ k: 'date', t: doc.date });
  out.push({ k: 'parties', parties: doc.signers.map((s, i) => ({ label: s.role, lines: s.lines, sign: i === 0 ? 'company' : 'worker' })) });
  return out;
}
