// Parses the 세무사 "급여대장" PDF (근로소득 직원) into per-employee figures.
import { normRole } from './role';
// The PDF splits numbers into fragments, so items on one line are merged by x-adjacency,
// then each number is assigned to the nearest column header by its right edge.

export type PdfEmployee = {
  code: string;
  name: string;
  joinDate?: string;
  role?: string;
  base: number;
  meal: number;
  car: number;
  np: number; hi: number; ei: number; lt: number; it: number; lit: number;
  durunuriNp: number; durunuriEi: number;
  otherDed: { label: string; amount: number }[];
  dedTotal: number;
  gross: number;
  net: number;
  ok: boolean;
  problems: string[];
};

export type PdfResult = { period?: string; payDate?: string; employees: PdfEmployee[] };

type Item = { s: string; x: number; r: number; y: number };

const num = (s: string) => Number(s.replace(/[,\s]/g, ''));
const isNum = (s: string) => /^-?[\d,]+$/.test(s.replace(/\s/g, '')) && /\d/.test(s);

function mergeLine(items: Item[]): Item[] {
  const sorted = [...items].sort((a, b) => a.x - b.x);
  const out: Item[] = [];
  for (const it of sorted) {
    const last = out[out.length - 1];
    if (last && it.x - last.r <= 1.5 && (isNum(last.s) || /[\d,]$/.test(last.s)) && /^[\d,]/.test(it.s)) {
      last.s += it.s; last.r = it.r;
    } else out.push({ ...it });
  }
  return out;
}

async function loadItems(data: Uint8Array): Promise<Item[][]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  // 서버(Vercel)에서는 워커 파일을 경로로 못 찾는 경우가 있어, 워커를 직접 불러와 같은 프로세스에서 씀
  const g = globalThis as { pdfjsWorker?: unknown };
  if (!g.pdfjsWorker) g.pdfjsWorker = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
  const doc = await pdfjs.getDocument({ data: data.slice(), useSystemFonts: true }).promise;
  const pages: Item[][] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const items: Item[] = [];
    for (const raw of tc.items as Array<{ str: string; transform: number[]; width: number }>) {
      if (!raw.str || !raw.str.trim()) continue;
      const x = raw.transform[4], y = raw.transform[5];
      items.push({ s: raw.str.trim(), x, r: x + raw.width, y: y + (p - 1) * -10000 });
    }
    pages.push(items);
  }
  return pages;
}

function groupLines(items: Item[]): Item[][] {
  const lines: { y: number; items: Item[] }[] = [];
  for (const it of items) {
    const l = lines.find((l) => Math.abs(l.y - it.y) <= 2.5);
    if (l) l.items.push(it); else lines.push({ y: it.y, items: [it] });
  }
  return lines.sort((a, b) => b.y - a.y).map((l) => mergeLine(l.items));
}

type Col = { key: string; r: number };

function nearest(cols: Col[], r: number) {
  let best = cols[0], d = Infinity;
  for (const c of cols) { const dd = Math.abs(c.r - r); if (dd < d) { d = dd; best = c; } }
  return d < 45 ? best.key : null;
}

export async function parsePayrollPdf(data: Uint8Array): Promise<PdfResult> {
  const pages = await loadItems(data);
  const result: PdfResult = { employees: [] };
  for (const pageItems of pages) {
    const lines = groupLines(pageItems);
    const text = lines.map((l) => l.map((i) => i.s).join(' ')).join('\n');
    const pm = text.match(/귀속\s*:?\s*(\d{4})년\s*(\d{1,2})월/);
    if (pm) result.period = `${pm[1]}-${pm[2].padStart(2, '0')}`;
    const dm = text.match(/지급\s*:?\s*(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
    if (dm) result.payDate = `${dm[1]}-${dm[2].padStart(2, '0')}-${dm[3].padStart(2, '0')}`;

    // header columns (right edges)
    const find = (re: RegExp) => { for (const l of lines) for (const i of l) if (re.test(i.s)) return i; return null; };
    const row1: Col[] = [];
    const add = (arr: Col[], key: string, re: RegExp) => { const i = find(re); if (i) arr.push({ key, r: i.r }); };
    add(row1, 'base', /^기본급$/); add(row1, 'meal', /^식대$/); add(row1, 'car', /^자가운전$/);
    add(row1, 'np', /^국민연금$/); add(row1, 'hi', /^건강보험$/); add(row1, 'ei', /^고용보험$/);
    add(row1, 'lt', /^장기요양보험료$/); add(row1, 'it', /^소득세$/); add(row1, 'lit', /^지방소득세$/);
    const row2: Col[] = [];
    add(row2, '관리비', /^관리비$/); add(row2, '건강보험정산', /^건강보험정산$/); add(row2, '요양보험정산', /^요양보험정산$/);
    const dn = find(/두루누리\(국민연금\)/);
    if (dn) {
      if (/두루누리\(고용보험\)/.test(dn.s)) { const mid = (dn.x + dn.r) / 2; row2.push({ key: 'dnNp', r: mid }, { key: 'dnEi', r: dn.r }); }
      else row2.push({ key: 'dnNp', r: dn.r });
    }
    const de = find(/^두루누리\(고용보험\)$/); if (de) row2.push({ key: 'dnEi', r: de.r });
    add(row2, 'dedTotal', /^공제합계$/);
    const row3: Col[] = [];
    add(row3, 'taxfree', /^비과세계$/); add(row3, 'gross', /^지급합계$/); add(row3, 'net', /^차인지급액$/);
    const ins = find(/연말정산/); if (ins) row3.push({ key: '연말정산', r: ins.r });

    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!(l.length >= 2 && /^\d{3}$/.test(l[0].s) && /^[가-힣]{2,5}$/.test(l[1].s))) continue;
      const nums1 = l.slice(2).filter((x) => isNum(x.s));
      if (nums1.length === 0) continue; // 대표 등 급여 없음
      const e: PdfEmployee = { code: l[0].s, name: l[1].s, base: 0, meal: 0, car: 0, np: 0, hi: 0, ei: 0, lt: 0, it: 0, lit: 0,
        durunuriNp: 0, durunuriEi: 0, otherDed: [], dedTotal: 0, gross: 0, net: 0, ok: false, problems: [] };
      const rec = e as unknown as Record<string, number>;
      for (const n of nums1) { const k = nearest(row1, n.r); if (k) rec[k] = num(n.s); else e.problems.push(`위치 불명 숫자 ${n.s}`); }
      const l2 = lines[i + 1] ?? [];
      if (l2[0] && /^\d{4}-\d{2}-\d{2}$/.test(l2[0].s)) { e.joinDate = l2[0].s; if (l2[1] && !isNum(l2[1].s)) e.role = normRole(l2[1].s); }
      for (const n of l2.filter((x) => isNum(x.s) && !/^\d{4}-/.test(x.s))) {
        const k = nearest(row2, n.r);
        if (k === 'dnNp') e.durunuriNp = num(n.s);
        else if (k === 'dnEi') e.durunuriEi = num(n.s);
        else if (k === 'dedTotal') e.dedTotal = num(n.s);
        else if (k) e.otherDed.push({ label: k, amount: num(n.s) });
        else e.problems.push(`위치 불명 숫자 ${n.s}`);
      }
      const l3 = lines[i + 2] ?? [];
      for (const n of l3.filter((x) => isNum(x.s))) {
        const k = nearest(row3, n.r);
        if (k === 'gross') e.gross = num(n.s);
        else if (k === 'net') e.net = num(n.s);
        else if (k === '연말정산') e.otherDed.push({ label: '건강보험 연말정산', amount: num(n.s) });
      }
      const payTotal = e.base + e.meal + e.car;
      const dedSum = e.np + e.hi + e.ei + e.lt + e.it + e.lit + e.durunuriNp + e.durunuriEi + e.otherDed.reduce((a, b) => a + b.amount, 0);
      if (payTotal !== e.gross) e.problems.push(`지급 항목 합(${payTotal.toLocaleString()})이 지급합계(${e.gross.toLocaleString()})와 다름`);
      if (dedSum !== e.dedTotal) e.problems.push(`공제 항목 합(${dedSum.toLocaleString()})이 공제합계(${e.dedTotal.toLocaleString()})와 다름`);
      if (e.gross - e.dedTotal !== e.net) e.problems.push('지급합계 - 공제합계 ≠ 차인지급액');
      e.ok = e.problems.length === 0;
      result.employees.push(e);
    }
  }
  return result;
}

// ---------- 사업소득지급대장 (3.3%) ----------

export type BizPdfLine = { code: string; name: string; pay: number; tax: number; local: number; net: number };
export type BizPdfResult = { period?: string; payDate?: string; lines: BizPdfLine[]; problems: string[] };

export async function pdfKind(data: Uint8Array): Promise<'biz' | 'payroll' | 'unknown'> {
  const pages = await loadItems(data);
  const text = (pages[0] ?? []).map((i) => i.s).join('');
  if (/사업소득지급대장/.test(text)) return 'biz';
  if (/급여대장/.test(text)) return 'payroll';
  return 'unknown';
}

/** Each payee spans 3 text lines: 소득세 above, 코드/성명/지급액 in the middle, 지방소득세/차인지급액 below. */
export async function parseBizPdf(data: Uint8Array): Promise<BizPdfResult> {
  const pages = await loadItems(data);
  const res: BizPdfResult = { lines: [], problems: [] };
  for (const items of pages) {
    const lines: { y: number; items: Item[] }[] = [];
    for (const it of items) {
      const l = lines.find((l) => Math.abs(l.y - it.y) <= 2.5);
      if (l) l.items.push(it); else lines.push({ y: it.y, items: [it] });
    }
    lines.sort((a, b) => b.y - a.y);
    const all = lines.flatMap((l) => l.items);
    const pm = all.map((i) => i.s).join('').match(/\((\d{4})년\s*(\d{1,2})월\)/);
    if (pm) res.period = `${pm[1]}-${pm[2].padStart(2, '0')}`;
    const hdr = (re: RegExp) => all.find((i) => re.test(i.s));
    const hPay = hdr(/^지급액$/), hRate = hdr(/^세율/), hTax = hdr(/^소득세$/), hArt = hdr(/^예술/), hNet = hdr(/^차인지급액$/), hSign = hdr(/^영수인$/);
    if (!hPay || !hRate || !hTax || !hNet) continue;
    const payR: [number, number] = [hPay.x - 30, hRate.x];
    const taxR: [number, number] = [hTax.x - 15, hArt ? hArt.x : hTax.r + 15];
    const netR: [number, number] = [hNet.x - 12, hSign ? hSign.x : hNet.r + 12];
    const pick = (l: Item[] | undefined, [a, b]: [number, number]) => {
      if (!l) return 0;
      const s = l.filter((i) => { const c = (i.x + i.r) / 2; return c >= a && c < b; }).sort((p, q) => p.x - q.x).map((i) => i.s).join('');
      const d = s.replace(/[^\d-]/g, '');
      return d ? Number(d) : 0;
    };
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].items.sort((a, b) => a.x - b.x);
      const code = l.find((x) => /^\d{6}$/.test(x.s));
      const name = l.find((x) => /^[가-힣]{2,5}$/.test(x.s.replace(/\s/g, '')) && code && x.x > code.x);
      if (!code || !name) continue;
      const above = lines[i - 1] && lines[i - 1].y - lines[i].y < 14 ? lines[i - 1].items : undefined;
      const below = lines[i + 1] && lines[i].y - lines[i + 1].y < 14 ? lines[i + 1].items : undefined;
      if (!res.payDate && below) {
        const dm = below.slice().sort((a, b) => a.x - b.x).map((x) => x.s).join('').match(/(\d{4})\.(\d{1,2})\.(\d{1,2})/);
        if (dm) res.payDate = `${dm[1]}-${dm[2].padStart(2, '0')}-${dm[3].padStart(2, '0')}`;
      }
      const line: BizPdfLine = { code: code.s, name: name.s.replace(/\s/g, ''), pay: pick(l, payR), tax: pick(above, taxR), local: pick(below, taxR), net: pick(below, netR) };
      if (line.pay - line.tax - line.local !== line.net) res.problems.push(`${line.name}: 지급액-세금이 차인지급액과 맞지 않아요 (읽기 확인 필요)`);
      res.lines.push(line);
    }
  }
  return res;
}
