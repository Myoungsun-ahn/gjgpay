'use client';
import { useState } from 'react';

/** 처음 비밀번호 (src/lib/data.ts INITIAL_PASSWORD 와 같아야 함). 클라이언트라 server-only 모듈을 못 불러와서 따로 둠 */
const FIRST_PW = '1234567';

export default function SignLink({ url, name, phone, loginId, firstLogin, firstPw }: { url: string; name: string; phone?: string; loginId?: string; firstLogin?: boolean; firstPw?: string }) {
  const [msg, setMsg] = useState('');
  // 원장님 2026-12-19: 안내 문구에 비밀번호도 넣기 (처음이면 처음 비밀번호 + 로그인 후 변경 안내)
  const idLine = `아이디: ${loginId || '생년월일 6자리'}${/^\d{6}(-\d+)?$/.test(loginId ?? '') ? ' (생년월일 6자리)' : ''}`;
  const pwLine = firstLogin === false
    ? '비밀번호: 지금 쓰고 계신 비밀번호 (잊으셨으면 학원에 알려 주세요)'
    : `처음 비밀번호: ${firstPw || FIRST_PW} (로그인하면 새 비밀번호로 바꾸는 화면이 나와요)`;
  const text = `[규장각] ${name} 선생님, 근로계약서 전자서명 부탁드립니다.\n아래 링크에서 로그인한 뒤 내용을 확인하고 서명해 주세요.\n${url}\n${idLine}\n${pwLine}\n(로그인하면 서명 화면이 바로 열려요.)`;
  const tel = (phone ?? '').replace(/[^\d]/g, '');
  const sms = `sms:${tel}?&body=${encodeURIComponent(text)}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setMsg('복사했어요. 카톡에 붙여넣어 보내 주세요.'); }
    catch { window.prompt('아래 내용을 복사해 주세요.', text); }
  };
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title: '근로계약서 서명', text }); } catch { /* 취소 */ } }
    else copy();
  };
  return (
    <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
      <button type="button" className="btn sm" onClick={share}>카톡으로 보내기</button>
      <a className="btn sm ghost" href={sms}>문자로 보내기</a>
      <button type="button" className="btn sm ghost" onClick={copy}>링크 복사</button>
      {msg && <span className="muted" style={{ fontSize: 12 }}>{msg}</span>}
    </span>
  );
}
