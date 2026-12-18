import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getEmployees, saveEmployees } from '@/lib/data';
import { buildSignedPdf, findSignRequest, sha256 } from '@/lib/sign';
import { readFile, writeFile } from '@/lib/store';
import { mailContract } from '@/lib/contractMail';

export const runtime = 'nodejs';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const s = await getSession();
  const found = await findSignRequest(id);
  if (!found || found.req.status === 'cancelled') return NextResponse.json({ error: '없는 링크예요.' }, { status: 404 });
  const { emp, req: r } = found;
  if (!s || s.role !== 'employee' || s.id !== emp.id || s.mustChange) return NextResponse.json({ error: '본인 계정으로 로그인해 주세요.' }, { status: 401 });
  if (r.status === 'signed') return NextResponse.json({ error: '이미 서명한 계약서예요.' }, { status: 409 });
  if (r.needsInfo) return NextResponse.json({ error: '서명하기 전에 내 정보(주소·연락처·이메일·주민등록번호)를 먼저 입력해 주세요.' }, { status: 400 });
  const body = (await req.json().catch(() => null)) as { name?: string; agree?: boolean; block?: string; sig?: string; cctv?: { agree?: boolean; sig?: string } } | null;
  if (!body?.agree) return NextResponse.json({ error: '내용 확인에 동의해 주세요.' }, { status: 400 });
  if (!body.cctv?.agree) return NextResponse.json({ error: 'CCTV 운영 안내에 동의 서명을 해 주세요.' }, { status: 400 });
  if ((body.name ?? '').replace(/\s/g, '') !== emp.name.replace(/\s/g, '')) return NextResponse.json({ error: '이름이 맞지 않아요.' }, { status: 400 });
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(body.block ?? '');
  const png = m ? Buffer.from(m[1], 'base64') : null;
  if (!png || png.length > 3_000_000 || png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return NextResponse.json({ error: '서명 이미지를 읽지 못했어요.' }, { status: 400 });

  const sm = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(body.sig ?? '');
  const sigPng = sm ? Buffer.from(sm[1], 'base64') : null;
  const sigOk = !!sigPng && sigPng.length < 3_000_000 && sigPng.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
  const cm = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(body.cctv.sig ?? '');
  const cctvPng = cm ? Buffer.from(cm[1], 'base64') : null;
  if (!cctvPng || cctvPng.length > 3_000_000 || cctvPng.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return NextResponse.json({ error: 'CCTV 동의 서명을 읽지 못했어요.' }, { status: 400 });

  const orig = await readFile(`contracts/${emp.id}/${r.file}`);
  if (!orig) return NextResponse.json({ error: '원본 계약서를 찾지 못했어요.' }, { status: 404 });
  const signedAt = new Date().toISOString();
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';
  const userAgent = (req.headers.get('user-agent') ?? 'unknown').slice(0, 300);
  const original = new Uint8Array(orig.data);
  const originalSha256 = sha256(original);
  const pdf = await buildSignedPdf(original, r.contentType, new Uint8Array(png), { requestId: r.id, fileName: r.name, loginId: emp.loginId, signedAt, ip, userAgent, originalSha256 }, r.sigBox && sigOk ? { box: r.sigBox, png: new Uint8Array(sigPng!) } : undefined, r.cctvBox ? [{ box: r.cctvBox, png: new Uint8Array(cctvPng) }] : []);
  const signedSha256 = sha256(pdf);
  const file = `sign-${r.id}-signed.pdf`;
  await writeFile(`contracts/${emp.id}/${file}`, Buffer.from(pdf), 'application/pdf');

  // 최신 상태를 다시 읽어서 저장
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === emp.id)!;
  const rr = e.signRequests!.find((x) => x.id === r.id)!;
  if (rr.status === 'signed') return NextResponse.json({ error: '이미 서명한 계약서예요.' }, { status: 409 });
  Object.assign(rr, { status: 'signed', signedFile: file, signedAt, cctv: { agree: true, ack: true, at: signedAt, ip }, audit: { signerName: emp.name, loginId: emp.loginId, ip, userAgent, originalSha256, signedSha256 } });
  const base = r.name.replace(/\.(pdf|jpe?g|png)$/i, '');
  e.contracts.push({ file, name: `${base}_서명완료.pdf`, size: pdf.length, uploadedAt: signedAt });
  // 서명 상태를 먼저 저장하고, 그다음 이메일을 보낸다 (이메일 결과가 계약 체결에 영향을 주지 않게)
  await saveEmployees(emps);
  // 서명 완료본을 직원과 원장님 이메일로 따로 보냄 (발송 기록은 data/mail-log.json)
  const mail = await mailContract(e, rr, Buffer.from(pdf), 'signed', { toAdmin: true, by: 'system', pdfFile: file, expectedSha256: signedSha256 })
    .catch(() => ({ ok: false, results: [], employeeTo: undefined }));
  // '보냈어요' 는 SMTP 서버 접수까지만 뜻함 (도착 확인 아님)
  const email = mail.employeeTo ?? null;
  return NextResponse.json({ ok: true, email, mailed: !!email });
}
