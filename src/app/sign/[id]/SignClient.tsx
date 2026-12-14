'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CCTV_NOTICE } from '@/lib/contract-templates.mjs';

export default function SignClient({ id, name, fileName, contentType }: { id: string; name: string; fileName: string; contentType: string }) {
  const pagesRef = useRef<HTMLDivElement>(null);
  const padRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [hasInk, setHasInk] = useState(false);
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [step2, setStep2] = useState(false);
  const [cctvAgree, setCctvAgree] = useState(false);
  const [cctvInk, setCctvInk] = useState(false);
  const [cctvErr, setCctvErr] = useState('');
  const cctvRef = useRef<HTMLCanvasElement>(null);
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
  const setupPad = (c: HTMLCanvasElement | null) => {
    if (!c) return; const r = c.getBoundingClientRect();
    c.width = r.width * 2; c.height = r.height * 2;
    const ctx = c.getContext('2d')!; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111';
  };
  useEffect(() => { setupPad(padRef.current); }, []);
  useEffect(() => { if (step2) setupPad(cctvRef.current); }, [step2]);
  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) * 2, (e.clientY - r.top) * 2]; };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => { e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; const ctx = e.currentTarget.getContext('2d')!; const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.1, y + 0.1); ctx.stroke(); if (e.currentTarget === cctvRef.current) setCctvInk(true); else setHasInk(true); };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => { if (!drawing.current) return; const ctx = e.currentTarget.getContext('2d')!; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); };
  const up = () => { drawing.current = false; };
  const clear = () => { const c = padRef.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); setHasInk(false); };
  const clearCctv = () => { const c = cctvRef.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); setCctvInk(false); };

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


  // 1단계: 계약서 서명 확인 → CCTV 동의 서명 창 열기 (아직 저장하지 않음)
  function next() {
    setErr('');
    if (!agree) return setErr('계약서 내용을 확인했다는 칸에 체크해 주세요.');
    if (!hasInk) return setErr('서명 칸에 이름을 정자로 적어 주세요.');
    setStep2(true);
  }

  // 2단계: CCTV 동의 서명까지 받은 뒤 두 서명을 함께 제출
  async function submit() {
    setCctvErr('');
    if (!cctvAgree) return setCctvErr('CCTV 고지·동의 칸에 체크해 주세요.');
    if (!cctvInk) return setCctvErr('CCTV 동의 서명 칸에 이름을 정자로 적어 주세요.');
    setBusy(true);
    try {
      await document.fonts.ready;
      const W = 1030, H = 900, b = document.createElement('canvas'); b.width = W; b.height = H;
      const g = b.getContext('2d')!;
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#111'; g.font = '700 40px "Noto Sans KR", sans-serif'; g.fillText('계약서 전자서명 확인', 0, 56);
      g.fillStyle = '#333'; g.font = '400 26px "Noto Sans KR", sans-serif';
      g.fillText(`계약서: ${fileName}`.slice(0, 60), 0, 120);
      g.fillText('위 계약서의 내용을 모두 확인하였으며, 이에 동의하여 서명합니다.', 0, 166);
      g.font = '700 30px "Noto Sans KR", sans-serif'; g.fillText(`성명: ${name}`, 0, 236);
      const stamp = (c: HTMLCanvasElement, label: string, top: number) => {
        g.fillStyle = '#111'; g.font = '700 30px "Noto Sans KR", sans-serif'; g.fillText(label, 0, top + 32);
        g.strokeStyle = '#ccc'; g.lineWidth = 2; g.strokeRect(230, top, 600, 240);
        const k = Math.min(580 / c.width, 220 / c.height);
        g.drawImage(c, 240 + (580 - c.width * k) / 2, top + 10 + (220 - c.height * k) / 2, c.width * k, c.height * k);
      };
      stamp(padRef.current!, '계약서 서명:', 268);
      g.fillStyle = '#333'; g.font = '400 24px "Noto Sans KR", sans-serif';
      g.fillText('CCTV(음성 녹음 포함) 설치·운영을 고지받았으며, 이에 동의합니다.', 0, 570);
      stamp(cctvRef.current!, 'CCTV 동의 서명:', 600);
      const res = await fetch(`/api/sign/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, agree, block: b.toDataURL('image/png'), sig: trimmed(padRef.current!), cctv: { agree: cctvAgree, sig: trimmed(cctvRef.current!) } }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || '서명을 저장하지 못했어요.');
      setSentTo(j.mailed ? j.email : null);
      setDone(true);
    } catch (e) { setCctvErr(e instanceof Error ? e.message : '서명을 저장하지 못했어요.'); }
    finally { setBusy(false); }
  }

  if (done) return (
    <div className="card">
      <div className="okmsg">계약서 서명과 CCTV 동의 서명을 모두 마쳤어요. 감사합니다.</div>
      <div className="warn" style={{ margin: '12px 0', fontSize: 15, lineHeight: 1.6 }}>
        {sentTo
          ? <>서명이 완료된 계약서를 <b>{sentTo}</b> 이메일로 보내 드렸어요.</>
          : <>서명이 완료된 계약서는 등록된 이메일로 보내 드려요.</>}
        <br /><b>이메일을 받지 못하셨다면 바로 학원(원장님 또는 실장님)에 알려 주세요.</b>
      </div>
      <p>서명된 계약서는 내 화면의 &quot;근로계약서&quot;에서도 언제든 보고 내려받을 수 있어요.</p>
      <Link className="btn sm" href="/me">내 화면으로</Link>
    </div>
  );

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
        <div style={{ marginTop: 12, fontSize: 15 }}>서명하는 사람: <b>{name}</b></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '6px 0' }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>서명 (이름을 정자로 적어 주세요)</span>
          <button type="button" className="btn sm ghost" onClick={clear}>지우기</button>
        </div>
        <canvas ref={padRef} className="sigpad" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} />
        {err && <div className="err" style={{ marginTop: 10 }}>{err}</div>}
        <button className="btn" style={{ width: '100%', marginTop: 12 }} onClick={next}>다음: CCTV 동의 서명</button>
        <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>다음 화면에서 CCTV 동의 서명까지 마쳐야 계약서 서명이 완료돼요.</p>
      </div>
      {step2 && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="cctv-t">
          <div className="card modal">
            <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>2단계 중 2단계</div>
            <h2 id="cctv-t" style={{ fontSize: 18, margin: '0 0 6px' }}>{CCTV_NOTICE.title} · 동의 서명</h2>
            <p className="muted" style={{ fontSize: 13, margin: '0 0 10px' }}>학원에는 아래와 같이 CCTV가 설치되어 있어요. 내용을 읽고 별도로 서명해 주세요. 이 서명은 계약서의 CCTV 조항 바로 아래에 들어가요.</p>
            <table className="cctv-t"><tbody>{CCTV_NOTICE.rows.map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}</tbody></table>
            <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 15, marginTop: 12 }}>
              <input type="checkbox" checked={cctvAgree} onChange={(e) => setCctvAgree(e.target.checked)} style={{ width: 20, height: 20, marginTop: 2 }} />
              <span>CCTV 설치·운영과 음성 녹음 사실을 고지받았으며, 이에 동의합니다.</span>
            </label>
            <div style={{ marginTop: 10, fontSize: 15 }}>서명하는 사람: <b>{name}</b></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '6px 0' }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>CCTV 동의 서명 (이름을 정자로 적어 주세요)</span>
              <button type="button" className="btn sm ghost" onClick={clearCctv}>지우기</button>
            </div>
            <canvas ref={cctvRef} className="sigpad" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} />
            {cctvErr && <div className="err" style={{ marginTop: 10 }}>{cctvErr}</div>}
            <button className="btn" style={{ width: '100%', marginTop: 12 }} disabled={busy} onClick={submit}>{busy ? '저장 중…' : '동의 서명 제출'}</button>
            <button type="button" className="btn ghost" style={{ width: '100%', marginTop: 8 }} disabled={busy} onClick={() => setStep2(false)}>계약서로 돌아가기</button>
            <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>제출하면 두 서명이 서명 일시, 접속 정보와 함께 계약서에 보관돼요. 제출 후에는 고칠 수 없어요.</p>
          </div>
        </div>
      )}
    </>
  );
}
