import 'server-only';
import { promises as fs } from 'fs';
import path from 'path';
import { PDFDocument, PDFFont, PDFPage, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import type { Block } from './contractTemplates';

const W = 595.28, H = 841.89, M = 56, CW = W - M * 2;
const FONT_DIR = path.join(process.cwd(), 'src/fonts');
let fontCache: { r: Buffer; b: Buffer } | null = null;
async function fonts() {
  fontCache ??= { r: await fs.readFile(path.join(FONT_DIR, 'NanumMyeongjo-Regular.ttf')), b: await fs.readFile(path.join(FONT_DIR, 'NanumMyeongjo-ExtraBold.ttf')) };
  return fontCache;
}

// 나눔명조의 공백 글리프를 fontkit이 읽지 못해서(버퍼 오류) 공백은 그리지 않고 간격만 띄운다.
const SP = 0.28;
function tw(font: PDFFont, s: string, size: number) {
  const parts = s.split(' ');
  return parts.reduce((a, w) => a + (w ? font.widthOfTextAtSize(w, size) : 0), 0) + (parts.length - 1) * SP * size;
}
function dt(page: PDFPage, s: string, o: { x: number; y: number; size: number; font: PDFFont; color: ReturnType<typeof rgb> }) {
  let x = o.x;
  for (const w of s.split(' ')) { if (w) { page.drawText(w, { ...o, x }); x += o.font.widthOfTextAtSize(w, o.size); } x += SP * o.size; }
}

export type SigBox = { page: number; x: number; y: number; w: number; h: number };

/** 줄바꿈: 띄어쓰기 단위로 자르고, 한 어절이 너무 길면 글자 단위로 자른다. */
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const cand = line ? `${line} ${word}` : word;
      if (tw(font, cand, size) <= width) { line = cand; continue; }
      if (line) out.push(line);
      line = '';
      let w = word;
      while (tw(font, w, size) > width) {
        let i = 1; while (i < w.length && tw(font, w.slice(0, i + 1), size) <= width) i++;
        out.push(w.slice(0, i)); w = w.slice(i);
      }
      line = w;
    }
    out.push(line);
  }
  return out;
}

export async function renderContractPdf(blocks: Block[], opts: { title: string; docId: string; seal?: { data: Uint8Array; type: string } | null }) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const f = await fonts();
  const R = await doc.embedFont(f.r, { subset: false });
  const B = await doc.embedFont(f.b, { subset: false });
  const ink = rgb(0.1, 0.1, 0.1), grey = rgb(0.45, 0.45, 0.45), line = rgb(0.7, 0.7, 0.7);
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  let sigBox = null as SigBox | null;
  let cctvBox = null as SigBox | null;
  const newPage = () => { page = doc.addPage([W, H]); y = H - M; };
  const need = (h: number) => { if (y - h < M + 20) newPage(); };
  const text = (s: string, x: number, size: number, font = R, color = ink) => dt(page, s, { x, y, size, font, color });

  const P = 10.2, LH = 16.5;
  // 나눔명조에 ①② 글자가 없어서 원 문자 번호는 직접 그린다
  const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮';
  const drawLabel = (label: string, x: number) => {
    const n = CIRC.indexOf(label);
    if (n < 0) { text(label, x, P); return; }
    const r = 5.4, cx = x + r, cy = y + 3.4;
    page.drawCircle({ x: cx, y: cy, size: r, borderColor: ink, borderWidth: 0.6 });
    const d = String(n + 1), ds = n >= 9 ? 6 : 7.2;
    dt(page, d, { x: cx - tw(R, d, ds) / 2, y: cy - ds * 0.36, size: ds, font: R, color: ink });
  };
  const para = (s: string, indent = 0, label = '') => {
    const lines = wrap(s, R, P, CW - indent);
    lines.forEach((ln, i) => {
      need(LH); y -= LH;
      if (i === 0 && label) drawLabel(label, M + indent - 16);
      text(ln, M + indent, P);
    });
  };

  for (const b of blocks) {
    switch (b.k) {
      case 'title': {
        const s = 22; const tW = tw(B, b.t, s);
        y -= 12; text(b.t, (W - tW) / 2, s, B); y -= 8;
        if (b.sub) { y -= 14; const sw = tw(R, `(${b.sub})`, 10); text(`(${b.sub})`, (W - sw) / 2, 10, R, grey); }
        y -= 16; break;
      }
      case 'h': need(LH * 3); y -= 9; y -= LH; text(b.t, M, 10.8, B); break;
      case 'p': para(b.t); y -= 2; break;
      case 'ol': b.items.forEach((it, i) => para(it, 18, b.labels[i])); y -= 2; break;
      case 'table': {
        const pad = 5, size = 9.4, lh = 14;
        y -= 6;
        b.rows.forEach((row, ri) => {
          const font = ri === 0 ? B : R;
          const cells = row.map((c, ci) => wrap(c, font, size, CW * b.widths[ci] - pad * 2));
          const rh = Math.max(...cells.map((c) => c.length)) * lh + pad * 2;
          need(rh);
          let x = M;
          if (ri === 0) page.drawRectangle({ x: M, y: y - rh, width: CW, height: rh, color: rgb(0.94, 0.93, 0.9) });
          cells.forEach((c, ci) => {
            const cw = CW * b.widths[ci];
            page.drawRectangle({ x, y: y - rh, width: cw, height: rh, borderColor: line, borderWidth: 0.6 });
            c.forEach((ln, li) => dt(page, ln, { x: x + pad, y: y - pad - (li + 1) * lh + 3.5, size, font, color: ink }));
            x += cw;
          });
          y -= rh;
        });
        y -= 6; break;
      }
      case 'confirm': {
        // 조항 바로 아래 확인 서명 칸 (CCTV 동의). 서명 그림은 서명할 때 cctvBox 자리에 들어간다
        const boxH = 66; need(boxH + 12); y -= 8;
        page.drawRectangle({ x: M, y: y - boxH, width: CW, height: boxH, borderColor: line, borderWidth: 0.8 });
        b.lines.forEach((ln, i) => dt(page, ln, { x: M + 12, y: y - 24 - i * 17, size: 10, font: R, color: ink }));
        const sx = M + CW - 160, sy = y - boxH + 8, sw = 148, sh = boxH - 16;
        dt(page, '(CCTV 동의 서명)', { x: sx + 4, y: sy + sh - 10, size: 8, font: R, color: grey });
        page.drawLine({ start: { x: sx, y: sy + 4 }, end: { x: sx + sw, y: sy + 4 }, thickness: 0.6, color: line });
        cctvBox = { page: doc.getPageCount() - 1, x: sx + 6, y: sy + 6, w: sw - 12, h: sh - 16 };
        y -= boxH + 4; break;
      }
      case 'date': {
        need(60); y -= 34; const s = 11; const tW = tw(R, b.t, s); text(b.t, (W - tW) / 2, s); y -= 14; break;
      }
      case 'parties': {
        // 긴 주소도 잘리지 않게 줄을 바꾸고, 줄 수에 맞춰 칸 높이를 늘림
        const gap = 14, parties = b.parties.map((p) => { const lines = p.lines.flatMap((ln) => wrap(ln, R, 9.6, CW - 230)); return { ...p, lines, boxH: Math.max(92, 22 + (lines.length - 1) * 16 + 14) }; });
        need(parties.reduce((h, p) => h + p.boxH + gap, 10));
        for (const p of parties) {
          const boxH = p.boxH;
          y -= gap;
          page.drawRectangle({ x: M, y: y - boxH, width: CW, height: boxH, borderColor: line, borderWidth: 0.8 });
          dt(page, p.label, { x: M + 12, y: y - 22, size: 11, font: B, color: ink });
          p.lines.forEach((ln, i) => dt(page, ln, { x: M + 70, y: y - 22 - i * 16, size: 9.6, font: R, color: ink }));
          // 서명 칸
          const sx = M + CW - 150, sy = y - boxH + 10, sw = 138, sh = 72;
          dt(page, '(서명)', { x: sx + 4, y: sy + sh - 12, size: 8.5, font: R, color: grey });
          page.drawLine({ start: { x: sx, y: sy + 4 }, end: { x: sx + sw, y: sy + 4 }, thickness: 0.6, color: line });
          if (p.sign === 'worker') sigBox = { page: doc.getPageCount() - 1, x: sx + 6, y: sy + 6, w: sw - 12, h: sh - 18 };
          if (p.sign === 'company') {
            if (opts.seal) {
              const img = opts.seal.type === 'image/png' ? await doc.embedPng(opts.seal.data) : await doc.embedJpg(opts.seal.data);
              const k = Math.min((sw - 12) / img.width, (sh - 16) / img.height);
              page.drawImage(img, { x: sx + (sw - img.width * k) / 2, y: sy + 6, width: img.width * k, height: img.height * k });
            } else {
              const t = '전자계약 승인'; dt(page, t, { x: sx + (sw - tw(R, t, 10)) / 2, y: sy + sh / 2 - 6, size: 10, font: R, color: rgb(0.65, 0.12, 0.12) });
            }
          }
          y -= boxH;
        }
        break;
      }
    }
  }

  const n = doc.getPageCount();
  doc.getPages().forEach((pg, i) => {
    const foot = `${opts.title} · 문서번호 ${opts.docId} · ${i + 1} / ${n}`;
    dt(pg, foot, { x: (W - tw(R, foot, 7.5)) / 2, y: 28, size: 7.5, font: R, color: grey });
  });
  doc.setTitle(opts.title); doc.setAuthor('규장각주식회사'); doc.setCreator('gjgpay'); doc.setCreationDate(new Date());
  const bytes = await doc.save();
  return { bytes, sigBox, cctvBox };
}
