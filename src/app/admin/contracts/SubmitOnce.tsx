'use client';
import { useState } from 'react';
import { useFormStatus } from 'react-dom';

/** 한 번 누르면 응답이 올 때까지 다시 못 누르는 버튼 (재발송 중복 클릭 방지). 서버에서도 토큰으로 한 번 더 막는다. */
export default function SubmitOnce({ children, pendingText = '보내는 중…', className = 'btn sm', disabled, confirmMsg }: { children: React.ReactNode; pendingText?: string; className?: string; disabled?: boolean; confirmMsg?: string }) {
  const { pending } = useFormStatus();
  const [clicked, setClicked] = useState(false);
  const busy = pending || clicked;
  return (
    <button className={className} disabled={disabled || busy} aria-busy={busy}
      onClick={(e) => {
        if (busy) { e.preventDefault(); return; }
        if (confirmMsg && !confirm(confirmMsg)) { e.preventDefault(); return; }
        // 제출이 시작된 뒤에 잠근다 (바로 disabled 로 바꾸면 폼이 안 보내지는 브라우저가 있음)
        setTimeout(() => setClicked(true), 0);
      }}>
      {busy ? pendingText : children}
    </button>
  );
}
