'use client';
import { useState } from 'react';

export default function SignLink({ url, name }: { url: string; name: string }) {
  const [msg, setMsg] = useState('');
  const text = `[규장각] ${name} 선생님, 근로계약서 전자서명 부탁드립니다.\n아래 링크에서 로그인(아이디: 생년월일 6자리) 후 내용을 확인하고 서명해 주세요.\n${url}`;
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
      <button type="button" className="btn sm ghost" onClick={copy}>링크 복사</button>
      {msg && <span className="muted" style={{ fontSize: 12 }}>{msg}</span>}
    </span>
  );
}
