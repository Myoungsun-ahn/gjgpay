import * as XLSX from 'xlsx';
import { normRole } from './role';

// Parses the owner's monthly "급여/사업소득 지급대장" workbook (one sheet per month).
// 주민등록번호 is read only to derive 생년월일 6자리; the rest is discarded here and never returned.

export type ExcelRow = {
  role: string;
  type: '근로' | '사업';
  name: string;
  birth6: string;
  joinDate?: string;
  reported: number;           // 월급여 신고
  base: number;               // 월기본급여
  extras: { label: string; amount: number }[];
  problems: string[];
};

export type ExcelResult = { sheetName: string; sheets: string[]; rows: ExcelRow[] };

const toNum = (v: unknown) => {
  if (typeof v === 'number') return Math.round(v);
  if (typeof v === 'string') { const n = Number(v.replace(/[,\s원]/g, '')); return Number.isFinite(n) ? Math.round(n) : 0; }
  return 0;
};
const str = (v: unknown) => (v == null ? '' : String(v).trim());

/** '26년11월', '25년 11월 ', '21.9' → '2026-11' */
export function sheetPeriod(name: string): string | null {
  let m = name.match(/(\d{2})\s*년\s*(\d{1,2})\s*월/);
  if (m) return `20${m[1]}-${m[2].padStart(2, '0')}`;
  m = name.match(/^(\d{2})\.(\d{1,2})/);
  if (m) return `20${m[1]}-${m[2].padStart(2, '0')}`;
  return null;
}

export function parsePayrollExcel(buf: ArrayBuffer, period: string): ExcelResult {
  const wb = XLSX.read(buf, { type: 'array' });
  const sheets = wb.SheetNames;
  const sheetName = sheets.find((s) => sheetPeriod(s) === period);
  if (!sheetName) throw new Error(`엑셀에서 ${period} 시트를 찾지 못했어요. 시트 이름 예: 26년11월`);
  const ws = wb.Sheets[sheetName];
  const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null, raw: true });

  const headerIdx = grid.findIndex((r) => r && r.some((c) => str(c) === '이름') && r.some((c) => str(c).includes('주민')));
  if (headerIdx < 0) throw new Error('엑셀에서 "이름 / 주민등록번호" 머리글 줄을 찾지 못했어요.');
  const header = grid[headerIdx].map(str);
  const col = (pred: (h: string) => boolean, from = 0) => header.findIndex((h, i) => i >= from && pred(h));
  const cRole = 0;
  const cType = col((h) => h === '구분');
  const cName = col((h) => h === '이름');
  const cRrn = col((h) => h.includes('주민'));
  const cJoin = col((h) => h.includes('입사'));
  const cReported = col((h) => h.includes('신고'));
  const cBase = col((h) => h.includes('기본급'));
  // label/amount pairs after 월기본급여
  const pairs: [number, number][] = [];
  for (let i = cBase + 1; i < header.length - 1; i++) {
    if (/내역/.test(header[i]) && header[i + 1] === '금액') { pairs.push([i, i + 1]); i++; }
  }

  const rows: ExcelRow[] = [];
  for (let r = headerIdx + 1; r < grid.length; r++) {
    const row = grid[r] ?? [];
    const first = str(row[0]);
    if (first.includes('총계') || first.includes('합계')) break;
    const name = str(row[cName]);
    const rrn = str(row[cRrn]);
    if (!name || !/^\d{6}/.test(rrn)) continue;
    const typeRaw = str(row[cType]);
    const problems: string[] = [];
    const extras: { label: string; amount: number }[] = [];
    for (const [li, ai] of pairs) {
      const amount = toNum(row[ai]);
      if (!amount) continue;
      const label = str(row[li]);
      extras.push({ label, amount });
    }
    const base = toNum(row[cBase]);
    const reported = toNum(row[cReported]);
    rows.push({
      role: normRole(str(row[cRole])),
      type: typeRaw.includes('근로') ? '근로' : '사업',
      name,
      birth6: rrn.slice(0, 6),
      joinDate: str(row[cJoin]) || undefined,
      reported,
      base,
      extras,
      problems,
    });
  }
  // Fill blank extra labels from other months (same person, same amount)
  const blanks = rows.flatMap((r) => r.extras.filter((e) => !e.label).map((e) => ({ r, e })));
  if (blanks.length) {
    const others = sheets.filter((s) => s !== sheetName && sheetPeriod(s) && sheetPeriod(s)! < period)
      .sort((a, b) => sheetPeriod(b)!.localeCompare(sheetPeriod(a)!));
    for (const { r, e } of blanks) {
      for (const s of others) {
        const g = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[s], { header: 1, defval: null, raw: true });
        const hit = g.find((row) => row && str(row[cName]) === r.name);
        if (!hit) continue;
        let found = '';
        for (const [li, ai] of pairs) if (toNum(hit[ai]) === e.amount && str(hit[li])) found = str(hit[li]);
        if (found) { e.label = found; r.problems.push(`'${found}' 항목 이름이 비어 있어 ${s} 시트 기준으로 채웠어요.`); break; }
      }
      if (!e.label) { e.label = '추가수당'; r.problems.push('추가 지급 항목의 이름이 비어 있어요. 이름을 확인해 주세요.'); }
    }
  }
  return { sheetName, sheets, rows };
}
