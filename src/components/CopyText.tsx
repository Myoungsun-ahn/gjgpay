'use client';
import { useState } from 'react';

/** 카톡에 붙여넣을 문구를 복사하는 버튼 */
export default function CopyText({ text, label, className = 'btn sm ghost' }: { text: string; label: string; className?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2500); }
    catch { window.prompt('아래 내용을 복사해 주세요.', text); }
  };
  return <button type="button" className={className} onClick={copy}>{done ? '복사했어요. 카톡에 붙여넣어 주세요' : label}</button>;
}
