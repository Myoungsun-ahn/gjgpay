import 'server-only';
import { createHash } from 'crypto';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getEmployees } from './data';

export const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

export async function findSignRequest(id: string) {
  const emps = await getEmployees();
  for (const emp of emps) {
    const req = emp.signRequests?.find((r) => r.id === id);
    if (req) return { emps, emp, req };
  }
  return null;
}

const ascii = (s: string) => s.replace(/[^\x20-\x7e]/g, '?');
const kst = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().replace('T', ' ').slice(0, 19) + ' (KST)';

/** 원본 계약서 뒤에 전자서명 확인 페이지(서명 이미지 + 증빙 기록)를 붙인 PDF를 만든다. */
export async function buildSignedPdf(original: Uint8Array, contentType: string, blockPng: Uint8Array, info: {
  requestId: string; fileName: string; loginId: string; signedAt: string; ip: string; userAgent: string; originalSha256: string;
}, inline?: { box: { page: number; x: number; y: number; w: number; h: number }; png: Uint8Array }, extra: { box: { page: number; x: number; y: number; w: number; h: number }; png: Uint8Array }[] = []) {
  let doc: PDFDocument;
  if (contentType === 'application/pdf') {
    doc = await PDFDocument.load(original, { ignoreEncryption: true });
  } else {
    doc = await PDFDocument.create();
    const img = contentType === 'image/png' ? await doc.embedPng(original) : await doc.embedJpg(original);
    const page = doc.addPage([595, 842]);
    const k = Math.min(555 / img.width, 802 / img.height);
    page.drawImage(img, { x: (595 - img.width * k) / 2, y: 842 - 20 - img.height * k, width: img.width * k, height: img.height * k });
  }
  // 계약서 본문의 근로자 서명 칸에 서명 그림을 넣는다 (사이트에서 만든 계약서)
  // 계약서 본문의 근로자 서명 칸(+ CCTV 동의 서명 칸)에 서명 그림을 넣는다
  for (const st of [...(inline ? [inline] : []), ...extra]) {
    if (st.box.page >= doc.getPageCount()) continue;
    const sig = await doc.embedPng(st.png); const b = st.box;
    const k = Math.min(b.w / sig.width, b.h / sig.height);
    doc.getPage(b.page).drawImage(sig, { x: b.x + (b.w - sig.width * k) / 2, y: b.y + (b.h - sig.height * k) / 2, width: sig.width * k, height: sig.height * k });
  }
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595, 842]);
  const block = await doc.embedPng(blockPng);
  const bw = 515, bh = (block.height / block.width) * bw;
  page.drawImage(block, { x: 40, y: 800 - bh, width: bw, height: bh });
  let y = 800 - bh - 36;
  page.drawText('Electronic Signature Record', { x: 40, y, size: 13, font: bold, color: rgb(0.2, 0.2, 0.2) });
  y -= 10;
  page.drawLine({ start: { x: 40, y }, end: { x: 555, y }, thickness: 0.6, color: rgb(0.75, 0.75, 0.75) });
  const rows: [string, string][] = [
    ['Request ID', info.requestId],
    ['Original file', info.fileName],
    ['Original SHA-256', info.originalSha256],
    ['Signer login ID', info.loginId],
    ['Signed at', kst(info.signedAt)],
    ['IP address', info.ip],
    ['Device', info.userAgent],
  ];
  y -= 20;
  for (const [k, v] of rows) {
    page.drawText(k, { x: 40, y, size: 9, font: bold, color: rgb(0.35, 0.35, 0.35) });
    const text = ascii(v);
    const lines: string[] = [];
    for (let i = 0; i < text.length; i += 70) lines.push(text.slice(i, i + 70));
    for (const ln of lines.length ? lines : ['-']) { page.drawText(ln, { x: 150, y, size: 9, font }); y -= 13; }
    y -= 4;
  }
  page.drawText('Signed on gjgpay.vercel.app after the signer logged in with their own account.', { x: 40, y: 40, size: 8, font, color: rgb(0.5, 0.5, 0.5) });
  doc.setTitle(ascii(info.fileName)); doc.setModificationDate(new Date(info.signedAt));
  return doc.save();
}
