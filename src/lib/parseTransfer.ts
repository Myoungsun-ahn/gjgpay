import * as XLSX from 'xlsx';
import type { Transfer } from './types';

// Reads a bank transfer export (xlsx/xls/csv). Finds the header row by its column names,
// then takes the payee text and amount from each row.

const NAME_COLS = [/받는\s*분|받는\s*사람|수취인|예금주|수령인|성\s*명|이\s*름/, /받는\s*통장\s*표시|입금\s*통장\s*표시|기재\s*내용|적\s*요|내\s*용|메\s*모/];
const AMT_COLS = [/이체\s*금액|송금\s*금액|송금\s*액|지급\s*액|지급\s*금액/, /출금\s*액|출금\s*금액|출금|찾으신\s*금액/, /금\s*액/];

const toNum = (v: unknown) => {
  if (typeof v === 'number') return Math.round(v);
  const n = Number(String(v ?? '').replace(/[,\s원]/g, ''));
  return Number.isFinite(n) ? Math.round(n) : 0;
};

function decodeCsv(buf: ArrayBuffer) {
  const u8 = new Uint8Array(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch { return new TextDecoder('euc-kr').decode(u8); }
}

// Fallback when no usable header: find rows that contain a known employee name, then pick the
// column that most often holds a plausible amount (1,000 ~ 99,999,999; account numbers are longer).
function scanByNames(rows: unknown[][], names: string[]): Transfer[] {
  const keys = [...new Set(names.map((n) => n.replace(/\s/g, '')).filter((n) => n.length >= 2))].sort((a, b) => b.length - a.length);
  const hits: { r: unknown[]; text: string }[] = [];
  for (const r of rows) {
    const cells = r.map((c) => String(c ?? '').trim());
    const joined = cells.join(' ').replace(/\s/g, '');
    if (!keys.some((k) => joined.includes(k))) continue;
    const text = cells.filter((c) => /[가-힣A-Za-z]/.test(c)).join(' / ');
    hits.push({ r, text });
  }
  if (!hits.length) return [];
  const score = new Map<number, number>();
  for (const { r } of hits) r.forEach((c, i) => {
    const raw = String(c ?? '').trim();
    if (/^0\d/.test(raw) || /\d-\d/.test(raw)) return; // 계좌번호 모양 제외
    const n = toNum(c);
    if (n >= 1000 && n < 100_000_000) score.set(i, (score.get(i) ?? 0) + 1);
  });
  const col = [...score.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0];
  if (col === undefined) return [];
  return hits.map(({ r, text }) => ({ name: text, amount: toNum(r[col]), text })).filter((t) => t.amount > 0);
}

export function parseTransferFile(buf: ArrayBuffer, fileName: string, knownNames: string[] = []): Transfer[] {
  const wb = /\.(csv|txt)$/i.test(fileName) ? XLSX.read(decodeCsv(buf), { type: 'string' }) : XLSX.read(buf, { type: 'array' });
  let best: Transfer[] = [];
  for (const sn of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sn], { header: 1, defval: '', raw: true });
    for (let h = 0; h < Math.min(rows.length, 60); h++) {
      const head = rows[h].map((c) => String(c ?? '').replace(/\s/g, ''));
      const findCol = (pats: RegExp[]) => { for (const p of pats) { const i = head.findIndex((c) => c && c.length <= 12 && p.test(c)); if (i >= 0) return i; } return -1; };
      const nameCols = NAME_COLS.map((p) => head.findIndex((c) => c && c.length <= 12 && p.test(c))).filter((i) => i >= 0);
      const amt = findCol(AMT_COLS);
      if (!nameCols.length || amt < 0) continue;
      const out: Transfer[] = [];
      for (const r of rows.slice(h + 1)) {
        const amount = toNum(r[amt]);
        const text = nameCols.map((i) => String(r[i] ?? '').trim()).filter(Boolean).join(' / ');
        if (!amount || !text || /합\s*계|총\s*계|소\s*계/.test(text)) continue;
        out.push({ name: text, amount, text });
      }
      if (out.length > best.length) best = out;
    }
    if (knownNames.length) {
      const scanned = scanByNames(rows, knownNames);
      if (scanned.length > best.length) best = scanned;
    }
  }
  if (!best.length) throw new Error('이체 파일에서 "받는 분(예금주)"과 "이체 금액" 칸을 찾지 못했어요. 은행에서 받은 엑셀/CSV 파일인지 확인해 주세요.');
  return best;
}
