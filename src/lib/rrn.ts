// 주민등록번호: 급여 신고·원천징수(소득세법)에 쓰려고 직원이 서명 전에 직접 입력 (원장님 2026-12-18).
// 개인정보보호법 제24조의2 ②: 암호화해서 보관. 키는 환경변수 RRN_KEY(base64 32바이트), 없으면 SESSION_SECRET에서 만든다.
// 화면·계약서·명세서 표시 방법은 설정(rrnDisplay: 'full' 전체 | 'masked' 뒷자리 가림)으로 고른다.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { Employee } from './types';

function key() {
  const k = process.env.RRN_KEY;
  if (k) { const b = Buffer.from(k, 'base64'); if (b.length === 32) return b; }
  const s = process.env.SESSION_SECRET;
  if (!s && process.env.NODE_ENV === 'production') throw new Error('RRN_KEY 또는 SESSION_SECRET이 없어요.');
  return createHash('sha256').update(`rrn-v1:${s ?? 'dev-secret-dev-secret-dev-secret-123'}`).digest();
}

/** 숫자 13자리로 정리 (하이픈·공백 허용). 형식이 틀리면 null */
export function cleanRrn(s: string) {
  const d = String(s ?? '').replace(/[\s-]/g, '');
  return /^\d{6}[1-8]\d{6}$/.test(d) ? d : null;
}
export const formatRrn = (d: string) => `${d.slice(0, 6)}-${d.slice(6)}`;
export const maskRrn = (d: string) => `${d.slice(0, 6)}-${d.slice(6, 7)}******`;

export function encryptRrn(d: string) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(d, 'utf8'), c.final()]);
  return `v1:${iv.toString('base64')}:${c.getAuthTag().toString('base64')}:${enc.toString('base64')}`;
}
export function decryptRrn(blob?: string): string | null {
  if (!blob) return null;
  try {
    const [v, iv, tag, enc] = blob.split(':');
    if (v !== 'v1') return null;
    const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
  } catch { return null; }
}

export type RrnDisplay = 'full' | 'masked';
/** 설정에 맞춰 보여 줄 글자 (없으면 null) */
export function displayRrn(e: Pick<Employee, 'rrn'>, mode: RrnDisplay = 'full') {
  const d = decryptRrn(e.rrn?.enc);
  if (!d) return null;
  return mode === 'masked' ? maskRrn(d) : formatRrn(d);
}
