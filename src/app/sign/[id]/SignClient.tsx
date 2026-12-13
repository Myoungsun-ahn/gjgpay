'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

export default function SignClient({ id, name, fileName, contentType }: { id: string; name: string; fileName: string; contentType: string }) {
  const pagesRef = useRef<HTMLDivElement>(null);
  const padRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [hasInk, setHasInk] = useState(false);
  const [agree, setAgree] = useState(false);
  const [typed, setTyped] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const fileUrl = `/api/sign/${id}/file`;

  // 계약서 보여주기 (휴대폰에서도 보이도록 PDF를 그림으로 그림)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const box = pagesRef.current!;
        if (contentType !== 'application/pdf') {
          const img = document.createElement('img'); img.src = fileUrl; img.style.width = '100%'; img.style.borderRadius = '8px';
          box.appendChild(img); setLoading(false); return;
        }
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
        const data = await (await fetch(fileUrl)).arrayBuffer();
        const doc = await pdfjs.getDocument({ data }).promise;
        for (let p = 1; p <= doc.numPages && !cancelled; p++) {
          const page = await doc.getPage(p);
          const vp = page.getViewport({ scale: 2 });
          const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
          await page.render({ canvas: c, canvasContext: c.getContext('2d')!, viewport: vp }).promise;
          box.appendChild(c);
        }
        setLoading(false);
      } catch { if (!cancelled) { setLoadErr('계약서를 화면에 그리지 못했어요. 아래 "파일로 보기"를 눌러 확인해 주세요.'); setLoading(false); } }
    })();
    return () => { cancelled = true; };
  }, [contentType, fileUrl]);

  // 서명 패드
  useEffect(() => {
    const c = padRef.current!; const r = c.getBoundingClientRect();
    c.width = r.width * 2; c.height = r.height * 2;
    const ctx = c.getContext('2d')!; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111';
  }, []);
  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) * 2, (e.clientY - r.top) * 2]; };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => { e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; const ctx = e.currentTarget.getContext('2d')!; const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.1, y + 0.1); ctx.stroke(); setHasInk(true); };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => { if (!drawing.current) return; const ctx = e.currentTarget.getContext('2d')!; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); };
  const up = () => { drawing.current = false; };
  const clear = () => { const c = padRef.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); setHasInk(false); };

  // 서명 그림에서 빈 여백을 잘라낸다 (계약서 서명 칸에 크게 들어가도록)
  function trimmed(c: HTMLCanvasElement) {
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0 || y1 <= y0) return c.toDataURL('image/png');
    const o = document.createElement('canvas'); o.width = x1 - x0 + 20; o.height = y1 - y0 + 20;
    o.getContext('2d')!.drawImage(c, x0 - 10, y0 - 10, o.width, o.height, 0, 0, o.width, o.height);
    return o.toDataURL('image/png');
  }

  const nameOk = typed.replace(/\s/g, '') === name.replace(/\s/g, '');

  async function submit() {
    setErr('');
    if (!agree) return setErr('계약서 내용을 확인했다는 칸에 체크해 주세요.');
    if (!nameOk) return setErr(`이름을 "${name}"(으)로 정확히 적어 주세요.`);
    if (!hasInk) return setErr('서명 칸에 이름을 정자로 적어 주세요.');
    setBusy(true);
    try {
      await document.fonts.ready;
      const W = 1030, H = 520, b = document.createElement('canvas'); b.width = W; b.height = H;
      const g = b.getContext('2d')!;
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#111'; g.font = '700 40px "Noto Sans KR", sans-serif'; g.fillText('계약서 전자서명 확인', 0, 56);
      g.fillStyle = '#333'; g.font = '400 26px "Noto Sans KR", sans-serif';
      g.fillText(`계약서: ${fileName}`.slice(0, 60), 0, 120);
      g.fillText('위 계약서의 내용을 모두 확인하였으며, 이에 동의하여 서명합니다.', 0, 166);
      g.font = '700 30px "Noto Sans KR", sans-serif'; g.fillText(`성명: ${name}`, 0, 236);
      g.fillText('서명:', 0, 300);
      g.strokeStyle = '#ccc'; g.lineWidth = 2; g.strokeRect(100, 268, 600, 240);
      const pad = padRef.current!; const k = Math.min(580 / pad.width, 220 / pad.height);
      g.drawImage(pad, 110 + (580 - pad.width * k) / 2, 278 + (220 - pad.height * k) / 2, pad.width * k, pad.height * k);
      const res = await fetch(`/api/sign/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: typed.trim(), agree, block: b.toDataURL('image/png'), sig: trimmed(padRef.current!) }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || '서명을 저장하지 못했어요.');
      setDone(true);
    } catch (e) { setErr(e instanceof Error ? e.message : '서명을 저장하지 못했어요.'); }
    finally { setBusy(false); }
  }

  if (done) return <div className="card"><div className="okmsg">서명을 마쳤어요. 감사합니다.</div><p>서명된 계약서는 내 화면의 &quot;근로계약서&quot;에서 언제든 볼 수 있어요.</p><Link className="btn sm" href="/me">내 화면으로</Link></div>;

  return (
    <>
      <h1 className="page" style={{ fontSize: 20 }}>{name} 선생님, 계약서를 확인해 주세요</h1>
      <div className="card">
        <div className="muted" style={{ marginBottom: 8 }}>{fileName}</div>
        {loading && <p className="muted">계약서를 불러오는 중…</p>}
        {loadErr && <div className="warn">{loadErr}</div>}
        <div className="pdfpages" ref={pagesRef} />
        <a className="btn sm ghost" href={fileUrl} target="_blank">파일로 보기</a>
      </div>
      <div className="card">
        <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 15 }}>
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ width: 20, height: 20, marginTop: 2 }} />
          <span>위 계약서의 내용을 모두 확인하였으며, 이에 동의합니다.</span>
        </label>
        <label className="field" style={{ marginTop: 12 }}><span>이름 (확인용)</span><input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={name} autoComplete="off" /></label>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '6px 0' }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>서명 (이름을 정자로 적어 주세요)</span>
          <button type="button" className="btn sm ghost" onClick={clear}>지우기</button>
        </div>
        <canvas ref={padRef} className="sigpad" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} />
        {err && <div className="err" style={{ marginTop: 10 }}>{err}</div>}
        <button className="btn" style={{ width: '100%', marginTop: 12 }} disabled={busy} onClick={submit}>{busy ? '저장 중…' : '서명 제출'}</button>
        <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>제출하면 서명 일시, 접속 정보와 함께 서명된 계약서가 보관돼요. 제출 후에는 고칠 수 없어요.</p>
      </div>
    </>
  );
}
