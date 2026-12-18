// Mock 환경 E2E: 실제 메일·DNS·Gmail·운영 데이터 없이 로컬 .data 에서 끝까지 돌려 본다.
// 사용: npx next build && node tests/e2e-mail.mjs   (스크린샷은 OUT 폴더)
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';
import { createHash } from 'crypto';
import bcrypt from 'bcryptjs';
import { PDFDocument } from 'pdf-lib';

const ROOT = process.cwd();
const DATA = path.join(ROOT, '.data');
const OUT = process.env.OUT || '/tmp/e2e-mail';
const PORT = 3100, BASE = `http://localhost:${PORT}`;
const sha = (b) => createHash('sha256').update(b).digest('hex');
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`); };
const readJ = async (p) => JSON.parse(await fs.readFile(path.join(DATA, p), 'utf8'));
const writeJ = async (p, v) => { await fs.mkdir(path.dirname(path.join(DATA, p)), { recursive: true }); await fs.writeFile(path.join(DATA, p), JSON.stringify(v, null, 1)); };

async function seed() {
  await fs.rm(DATA, { recursive: true, force: true });
  await fs.mkdir(OUT, { recursive: true });
  const h = await bcrypt.hash('pw1234', 4);
  const now = '2026-12-10T00:00:00.000Z';
  // 예전 방식으로 서명·발송된 계약서 (2026-12-14 13:36:01 KST 발송 → 13초 뒤 반송된 사례)
  const doc = await PDFDocument.create(); doc.addPage([595, 842]); doc.setTitle('legacy signed');
  doc.setCreationDate(new Date(now)); doc.setModificationDate(new Date(now));
  const legacyPdf = Buffer.from(await doc.save());
  await fs.mkdir(path.join(DATA, 'contracts/eL'), { recursive: true });
  await fs.writeFile(path.join(DATA, 'contracts/eL/sign-legacy01-signed.pdf'), legacyPdf);
  const legacyReq = { id: 'legacy01', file: 'sign-legacy01-original.pdf', name: '근로계약서_시험.pdf', contentType: 'application/pdf', createdAt: '2026-12-14T04:30:00.000Z', status: 'signed',
    signedFile: 'sign-legacy01-signed.pdf', signedAt: '2026-12-14T04:36:00.000Z', cctv: { agree: true, ack: true, at: '2026-12-14T04:36:00.000Z', ip: '1.1.1.1' },
    audit: { signerName: '테스트알바', loginId: '991231', ip: '1.1.1.1', userAgent: 'x', originalSha256: 'x', signedSha256: sha(legacyPdf) },
    mails: [{ at: '2026-12-14T04:36:01.000Z', to: ['test-alba@example.com', 'owner-archive@gmail.com'], kind: 'signed' }] };
  const emp = (id, name, loginId, email, extra = {}) => ({ id, loginId, name, birth6: loginId.slice(0, 6), type: '근로', role: '조교', email, pwHash: h, mustChange: false, active: true, contracts: [], createdAt: now, ...extra });
  await writeJ('data/employees.json', [
    emp('eA', '알바일', '001231', 'nobody@bounce-test.kr', { partTime: true }),
    emp('eF', '알바둘', '011231', 'smtp-fail@gmail.com', { partTime: true }),
    emp('eL', '테스트알바', '991231', 'test-alba@example.com', { role: '강사', partTime: false, signRequests: [legacyReq], contracts: [{ file: 'sign-legacy01-signed.pdf', name: 'x', size: legacyPdf.length, uploadedAt: now }] }),
  ]);
  await writeJ('data/settings.json', { adminEmail: 'owner-archive@gmail.com', manager: { loginId: 'siljang', pwHash: await bcrypt.hash('mgrpass123', 4), active: true, updatedAt: now } });
  await fs.writeFile(path.join(OUT, 'dns.json'), JSON.stringify({
    'gmail.com': { mx: [['gmail-smtp-in.l.google.com', 5]] }, 'bounce-test.kr': { mx: [['mx.bounce-test.kr', 10]] },
    'nullmx.kr': { mx: [['.', 0]] }, 'broken.kr': { error: 'ESERVFAIL' },
  }));
  return { legacyPdf };
}

function startServer() {
  const env = { ...process.env, PORT: String(PORT), ADMIN_ID: 'admin', ADMIN_PASSWORD: 'adminpw', SESSION_SECRET: 'e2e-secret-e2e-secret-e2e-secret-1234',
    MAIL_TRANSPORT: 'mock', MAIL_DNS_MOCK: path.join(OUT, 'dns.json'), CRON_SECRET: 'cron-e2e', BLOB_READ_WRITE_TOKEN: '', SMTP_USER: '', SMTP_PASS: '' };
  delete env.BLOB_STORE_ID;
  const p = spawn('npx', ['next', 'start', '-p', String(PORT)], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  p.stdout.on('data', (d) => process.env.DEBUG && process.stdout.write(d));
  p.stderr.on('data', (d) => process.stderr.write(d));
  return p;
}
async function waitUp() { for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE); if (r.status < 500) return; } catch {} await new Promise((r) => setTimeout(r, 500)); } throw new Error('server not up'); }

async function login(browser, id, pw) {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(BASE + '/');
  await page.fill('input[name=id]', id); await page.fill('input[name=pw]', pw);
  await Promise.all([page.waitForURL((u) => !u.pathname.endsWith('/') || u.pathname.length > 1, { timeout: 15000 }).catch(() => {}), page.click('button[type=submit], form button')]);
  return { ctx, page };
}
const outbox = async () => (await fs.readdir(path.join(DATA, 'mock-outbox')).catch(() => [])).sort();
function attachmentOf(eml) {
  const m = /Content-Type: application\/pdf[\s\S]*?\n\n([A-Za-z0-9+/=\n]+?)\n--/m.exec(eml);
  return m ? Buffer.from(m[1].replace(/\s/g, ''), 'base64') : null;
}
const dsn = (msgId, rcpt, date) => [
  'From: Mail Delivery Subsystem <mailer-daemon@googlemail.com>', 'To: sender@gmail.com', 'Subject: Delivery Status Notification (Failure)', `Date: ${date}`,
  `Message-ID: <bounce-${Date.now()}@mx.google.com>`, 'Content-Type: multipart/report; boundary="BB"; report-type=delivery-status', '',
  '--BB', 'Content-Type: text/plain; charset=UTF-8', '', `Address not found. Your message wasn't delivered to ${rcpt}`, '',
  '--BB', 'Content-Type: message/delivery-status', '', 'Reporting-MTA: dns; googlemail.com', '', `Final-Recipient: rfc822; ${rcpt}`, 'Action: failed', 'Status: 5.1.10',
  `Diagnostic-Code: smtp; 556 5.1.10 Recipient address rejected: ${rcpt.split('@')[1]} does not accept mail (nullMX)`, '',
  '--BB', 'Content-Type: text/rfc822-headers', '', `To: ${rcpt}`, ...(msgId ? [`Message-ID: ${msgId}`] : []), 'Subject: x', '', '--BB--', ''].join('\r\n');

// 2026-12-18: 주소·연락처·이메일·주민번호는 직원이 서명 전에 직접 입력 (/api/sign/[id]/info). 관리자가 정한 이메일은 직원 입력 단계에서 넣는다.
const PENDING = {};
async function createContract(page, empId, email) {
  const r = await page.request.post(BASE + '/api/admin/contracts', { data: { empId, template: 'assistant', values: FILL } });
  const body = await r.json();
  if (r.status() === 200 && email) PENDING[body.id] = email;
  return { status: r.status(), body };
}
async function postInfo(page, reqId, loginId, email) {
  const r = await page.request.post(`${BASE}/api/sign/${reqId}/info`, { data: { address: '수원시 팔달구', phone: '010-0000-0000', email, rrn: `${loginId.slice(0, 6)}3000000` } });
  return { status: r.status(), body: await r.json() };
}
let FILL = { empAddress: '수원시 팔달구', empPhone: '010-0000-0000', startDate: '2026-12-15', endDate: '2027-06-30', schedule: JSON.stringify([{ day: '월', start: '15:00', end: '18:00' }]), hourlyWage: '10700' };

async function sign(browser, loginId, reqId, name) {
  const { ctx, page } = await login(browser, loginId, 'pw1234');
  const emp = (await readJ('data/employees.json')).find((e) => e.loginId === loginId);
  if (emp.signRequests.find((x) => x.id === reqId)?.needsInfo) await postInfo(page, reqId, loginId, PENDING[reqId] ?? emp.email);
  await page.goto(`${BASE}/sign/${reqId}`);
  const pageOk = await page.locator('text=계약서를 확인해 주세요').count();
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 120; const g = c.getContext('2d'); g.fillRect(10, 50, 280, 8); return c.toDataURL('image/png'); });
  const r = await page.request.post(`${BASE}/api/sign/${reqId}`, { data: { name, agree: true, block: png, sig: png, cctv: { agree: true, sig: png } } });
  const body = await r.json();
  await ctx.close();
  return { pageOk, status: r.status(), body };
}

async function main() {
  const { legacyPdf } = await seed();
  const server = startServer();
  try {
    await waitUp();
    const browser = await chromium.launch();
    const admin = await login(browser, 'admin', 'adminpw');

    // ── 1. 잘못된 주소는 계약서 만들 때부터 막힘 ──
    // 이메일 검사는 직원이 서명 전에 정보를 입력할 때
    const probe = await createContract(admin.page, 'eA');
    const ea = await login(browser, '001231', 'pw1234');
    const nullmx = await postInfo(ea.page, probe.body.id, '001231', 'x@nullmx.kr');
    check('직원 정보 입력: Null MX 도메인 이메일 차단', nullmx.status === 400 && /Null MX/.test(nullmx.body.error), nullmx.body.error);
    const ex = await postInfo(ea.page, probe.body.id, '001231', 'test-alba@example.com');
    check('직원 정보 입력: 예시용 도메인(example.com) 차단', ex.status === 400 && /예시/.test(ex.body.error), ex.body.error);
    const typo = await postInfo(ea.page, probe.body.id, '001231', 'kim@gmial.com');
    check('직원 정보 입력: 주소 오타 안내 (gmial.com → gmail.com)', typo.status === 400 && /kim@gmail\.com/.test(typo.body.error), typo.body.error);
    await ea.ctx.close();

    const cA = await createContract(admin.page, 'eA', 'nobody@bounce-test.kr');
    const cF = await createContract(admin.page, 'eF', 'smtp-fail@gmail.com');
    check('계약서 작성: 정상 주소는 통과', cA.status === 200 && cF.status === 200, `${cA.status} ${cA.body.error ?? ''} ${cF.status} ${cF.body.error ?? ''}`);
    if (cA.status !== 200) throw new Error('contract create failed: ' + JSON.stringify(cA.body));

    // ── 2. 카톡 서명 링크로 서명 → 직원용·보관용 따로 발송 ──
    const sA = await sign(browser, '001231', cA.body.id, '알바일');
    check('카톡 서명 링크 화면 열림 + 전자서명 저장', sA.pageOk > 0 && sA.status === 200, JSON.stringify(sA.body));
    const sF = await sign(browser, '011231', cF.body.id, '알바둘');
    let log = await readJ('data/mail-log.json');
    const aE = log.attempts.find((a) => a.reqId === cA.body.id && a.recipient === 'employee');
    const aA = log.attempts.find((a) => a.reqId === cA.body.id && a.recipient === 'admin');
    check('직원용·보관용 발송 기록이 따로 생김 (각자 고유 ID·Message-ID)', aE && aA && aE.id !== aA.id && aE.messageId && aA.messageId && aE.messageId !== aA.messageId, `${aE?.messageId} / ${aA?.messageId}`);
    check('SMTP 접수는 "SMTP 서버 접수" 로만 표시 (전달 확인 아님)', aE?.status === 'accepted' && aA?.status === 'accepted');
    check('서명 화면에는 SMTP 접수된 직원 주소 안내', sA.body.email === 'nobody@bounce-test.kr');
    const fE = log.attempts.find((a) => a.reqId === cF.body.id && a.recipient === 'employee');
    check('SMTP 서버 거부 → "발송 실패"', fE?.status === 'failed' && /550/.test(fE.error ?? ''), fE?.error);
    check('발송 실패여도 서명 완료 유지', sF.status === 200 && (await readJ('data/employees.json')).find((e) => e.id === 'eF').signRequests[0].status === 'signed');
    let emps = await readJ('data/employees.json');
    const reqA0 = emps.find((e) => e.id === 'eA').signRequests.find((r) => r.id === cA.body.id);
    const signedPath = path.join(DATA, 'contracts/eA', reqA0.signedFile);
    const signedBefore = await fs.readFile(signedPath);
    check('서명 때 첨부한 PDF = 저장된 서명본 (SHA-256)', aE.pdf.sha256 === reqA0.audit.signedSha256 && sha(signedBefore) === reqA0.audit.signedSha256);
    const ob1 = await outbox();
    const emlE = await fs.readFile(path.join(DATA, 'mock-outbox', ob1.find((f) => f.includes(aE.id))), 'utf8');
    check('실제 보낸 메일(mock)의 첨부 PDF 해시 = 서명본 해시', sha(attachmentOf(emlE)) === reqA0.audit.signedSha256);

    // ── 3. SMTP 접수 13초 뒤 반송 → 직원용만 반송, 보관용은 그대로 ──
    await fs.mkdir(path.join(DATA, 'mock-inbox'), { recursive: true });
    const bounceDate = new Date(Date.parse(aE.createdAt) + 13000).toUTCString();
    await fs.writeFile(path.join(DATA, 'mock-inbox', '001-bounce.eml'), dsn(aE.messageId, 'nobody@bounce-test.kr', bounceDate));
    // 예전 기록(13:36:01 KST 발송)에 대한 Gmail 반송: Message-ID 가 우리 기록에 없음
    await fs.writeFile(path.join(DATA, 'mock-inbox', '002-legacy-bounce.eml'), dsn('<nodemailer-old@gmail.com>', 'test-alba@example.com', 'Mon, 14 Dec 2026 04:36:14 +0000'));
    const unauth = await fetch(`${BASE}/api/mail/bounces?force=1`);
    check('반송 확인 API: 로그인·비밀키 없으면 401', unauth.status === 401);
    const cron = await fetch(`${BASE}/api/mail/bounces?force=1`, { headers: { authorization: 'Bearer cron-e2e' } });
    const cj = await cron.json();
    check('반송 확인 API: 스케줄러 비밀키로 실행', cron.status === 200 && cj.found === 2 && cj.matched === 2, JSON.stringify(cj));
    log = await readJ('data/mail-log.json');
    const aE2 = log.attempts.find((a) => a.id === aE.id), aA2 = log.attempts.find((a) => a.id === aA.id);
    check('직원용 → 반송 (사유·시각 저장, Message-ID 로 연결)', aE2.status === 'bounced' && aE2.bounce.matchedBy === 'message-id' && /Null MX|nullMX/i.test(aE2.bounce.reason) && aE2.bounce.at, `${aE2.bounce?.at} ${aE2.bounce?.reason}`);
    check('보관용은 SMTP 접수 그대로 (개별 상태)', aA2.status === 'accepted');
    check('예전 기록에 반송 덧붙임 (원래 기록·전달 완료로 바꾸지 않음)', log.legacy.some((o) => o.key === 'legacy01:0' && o.to === 'test-alba@example.com' && o.bounce));
    emps = await readJ('data/employees.json');
    const legacyNow = emps.find((e) => e.id === 'eL').signRequests[0];
    check('예전 발송 기록 원본은 그대로', JSON.stringify(legacyNow.mails) === JSON.stringify([{ at: '2026-12-14T04:36:01.000Z', to: ['test-alba@example.com', 'owner-archive@gmail.com'], kind: 'signed' }]));
    const reqA1 = emps.find((e) => e.id === 'eA').signRequests.find((r) => r.id === cA.body.id);
    check('반송돼도 계약 서명 상태·서명 일시·해시 그대로', reqA1.status === 'signed' && reqA1.signedAt === reqA0.signedAt && JSON.stringify(reqA1.audit) === JSON.stringify(reqA0.audit));
    // 같은 반송을 다시 확인 → 중복 기록 없음
    await fs.writeFile(path.join(DATA, 'mock-inbox', '003-dup.eml'), dsn(aE.messageId, 'nobody@bounce-test.kr', bounceDate));
    await fetch(`${BASE}/api/mail/bounces?force=1`, { headers: { authorization: 'Bearer cron-e2e' } });
    log = await readJ('data/mail-log.json');
    const aE3 = log.attempts.find((a) => a.id === aE.id);
    check('같은 반송이 또 와도 중복 기록 없음', aE3.events.filter((e) => e.status === 'bounced').length === 1);

    // ── 4. 관리자 화면 ──
    await admin.page.goto(BASE + '/admin/contracts');
    await admin.page.screenshot({ path: path.join(OUT, '01_계약서목록_반송경고.png'), fullPage: true });
    const red = await admin.page.locator('tr.mail-bad').count();
    check('반송·실패 계약은 빨간 경고 행', red >= 3, `${red}행`);
    check('반송 사유 표시', await admin.page.locator('.ml-alert', { hasText: 'nullMX' }).count() > 0);
    await admin.page.goto(BASE + '/admin/contracts?f=bounced');
    const bouncedRows = await admin.page.locator('table.t > tbody > tr').count();
    await admin.page.screenshot({ path: path.join(OUT, '02_반송필터.png'), fullPage: true });
    check('반송 필터', bouncedRows === 2, `${bouncedRows}행`);
    await admin.page.goto(BASE + '/admin/contracts?f=failed');
    check('발송 실패 필터', await admin.page.locator('table.t > tbody > tr').count() === 1);
    await admin.page.goto(BASE + '/admin/contracts');
    const rowA = admin.page.locator(`#c-${cA.body.id}`);
    await rowA.locator('summary', { hasText: '발송 이력' }).click();
    await rowA.screenshot({ path: path.join(OUT, '03_발송이력.png') });
    check('발송 이력에 Message-ID·PDF 해시 표시', await rowA.locator('code', { hasText: 'Message-ID' }).count() >= 2);

    // ── 5. 주소 수정(오타 안내) → 재발송 ──
    await rowA.locator('summary', { hasText: '이메일 주소 고치기' }).click();
    await rowA.locator('input[name=email]').fill('nobody@gmial.com');
    await rowA.locator('button', { hasText: '확인 후 저장' }).click();
    await admin.page.waitForURL(/err=/);
    await admin.page.screenshot({ path: path.join(OUT, '04_주소오타안내.png') });
    check('주소 수정: 오타면 저장 안 하고 고친 주소 안내', await admin.page.locator('.err', { hasText: 'nobody@gmail.com' }).count() > 0 && (await readJ('data/employees.json')).find((e) => e.id === 'eA').email === 'nobody@bounce-test.kr');
    await Promise.all([admin.page.waitForURL(/msg=/), admin.page.locator('button', { hasText: 'nobody@gmail.com 로 고치기' }).click()]);
    check('안내된 주소로 한 번에 고치기', (await readJ('data/employees.json')).find((e) => e.id === 'eA').email === 'nobody@gmail.com');

    // 재발송: 두 번 빠르게 눌러도 한 번만
    const before = (await readJ('data/mail-log.json')).attempts.length;
    const rowA2 = admin.page.locator(`#c-${cA.body.id}`);
    await rowA2.locator('select[name=target]').selectOption('employee');
    const btn = rowA2.locator('button', { hasText: '다시 보내기' });
    await Promise.all([admin.page.waitForURL(/msg=|err=/), btn.dblclick()]);
    await admin.page.screenshot({ path: path.join(OUT, '05_재발송완료.png'), fullPage: true });
    log = await readJ('data/mail-log.json');
    const newOnes = log.attempts.slice(before);
    check('재발송 버튼 두 번 눌러도 발송 1건', newOnes.length === 1, `${newOnes.length}건`);
    const re = newOnes[0];
    check('재발송: 고친 주소로 SMTP 접수, 새 시도 ID·Message-ID', re?.status === 'accepted' && re.to === 'nobody@gmail.com' && re.kind === 'resend' && re.messageId !== aE.messageId);
    const signedAfter = await fs.readFile(signedPath);
    check('재발송 전후 저장된 PDF 원본 SHA-256 동일', sha(signedAfter) === sha(signedBefore));
    check('재발송 첨부 PDF SHA-256 = 서명 때 기록', re.pdf.sha256 === reqA0.audit.signedSha256 && re.pdf.expectedSha256 === reqA0.audit.signedSha256);
    const emlR = await fs.readFile(path.join(DATA, 'mock-outbox', (await outbox()).find((f) => f.includes(re.id))), 'utf8');
    check('재발송 메일(mock) 첨부 바이트 해시 = 원본', sha(attachmentOf(emlR)) === sha(signedBefore));
    emps = await readJ('data/employees.json');
    const reqA2 = emps.find((e) => e.id === 'eA').signRequests.find((r) => r.id === cA.body.id);
    check('재서명 없이 재발송: 서명 상태·일시·서명 이미지 파일·감사 기록 그대로', JSON.stringify({ ...reqA2 }) === JSON.stringify({ ...reqA0 }));
    // 1분 안에 다시 누르면 막힘
    const prevUrl = admin.page.url();
    await Promise.all([admin.page.waitForURL((u) => u.toString() !== prevUrl), admin.page.locator(`#c-${cA.body.id} button`, { hasText: '다시 보내기' }).click()]);
    check('1분 안에 다시 보내기 → 막힘', await admin.page.locator('.err', { hasText: '방금 보낸' }).count() > 0, decodeURIComponent(admin.page.url()));

    // 같은 토큰(같은 화면을 두 탭에서) → 두 번째는 처리 안 함
    const tab2 = await admin.ctx.newPage(); await tab2.goto(BASE + '/admin/contracts');
    const tab3 = await admin.ctx.newPage(); await tab3.goto(BASE + '/admin/contracts');
    const tokenSame = await tab2.locator(`#c-${cF.body.id} input[name=token]`).inputValue() !== await tab3.locator(`#c-${cF.body.id} input[name=token]`).inputValue();
    // 보관용 재발송 (eF): 탭2 에서 보내고, 탭2 화면의 같은 토큰을 다시 제출
    const tokF = await tab2.locator(`#c-${cF.body.id} input[name=token]`).inputValue();
    await tab2.locator(`#c-${cF.body.id} select[name=target]`).selectOption('employee');
    await Promise.all([tab2.waitForURL(/msg=|err=/), tab2.locator(`#c-${cF.body.id} button`, { hasText: '다시 보내기' }).click()]);
    const n1 = (await readJ('data/mail-log.json')).attempts.length;
    await tab3.evaluate(([id, t]) => { document.querySelector(`#c-${id} input[name=token]`).value = t; }, [cF.body.id, tokF]);
    await tab3.locator(`#c-${cF.body.id} select[name=target]`).selectOption('employee');
    await Promise.all([tab3.waitForURL(/msg=|err=/), tab3.locator(`#c-${cF.body.id} button`, { hasText: '다시 보내기' }).click()]);
    const n2 = (await readJ('data/mail-log.json')).attempts.length;
    check('같은 요청 토큰 재사용 → 발송 안 함', tokenSame && n2 === n1 && await tab3.locator('.okmsg', { hasText: '이미 처리한 요청' }).count() > 0, `${n1}→${n2} ${decodeURIComponent(tab3.url())}`);

    // 받음 확인 → 전달 확인
    await admin.page.goto(BASE + '/admin/contracts');
    const rowA3 = admin.page.locator(`#c-${cA.body.id}`);
    await rowA3.locator('summary', { hasText: '발송 이력' }).click();
    admin.page.once('dialog', (d) => d.accept());
    await Promise.all([admin.page.waitForURL(/msg=|err=/), rowA3.locator('button', { hasText: '받음 확인' }).first().click()]);
    log = await readJ('data/mail-log.json');
    check('"받음 확인" 을 눌러야만 전달 확인', log.attempts.filter((a) => a.status === 'delivered').length === 1);
    // 일시적 DNS 장애: 주소는 저장, 오류로 단정하지 않음
    await admin.page.goto(BASE + '/admin/contracts');
    const rowF = admin.page.locator(`#c-${cF.body.id}`);
    await rowF.locator('summary', { hasText: '이메일 주소 고치기' }).click();
    await rowF.locator('input[name=email]').fill('alba2@broken.kr');
    await Promise.all([admin.page.waitForURL(/msg=|err=/), rowF.locator('button', { hasText: '확인 후 저장' }).click()]);
    check('일시적 DNS 장애는 주소 오류로 막지 않음 (안내만)', (await readJ('data/employees.json')).find((e) => e.id === 'eF').email === 'alba2@broken.kr' && await admin.page.locator('.okmsg', { hasText: 'DNS' }).count() > 0);
    await admin.page.goto(BASE + '/admin/contracts');
    await admin.page.screenshot({ path: path.join(OUT, '06_재발송후_목록.png'), fullPage: true });

    // ── 6. 권한: 실장님은 알바 계약만, 보관용 메일 상태는 안 보임, 다른 직원 재발송 막힘 ──
    const html = await admin.page.content();
    const actionField = html.match(/name="(\$ACTION_ID_[0-9a-f]+)"/g);
    const mgr = await login(browser, 'siljang', 'mgrpass123');
    await mgr.page.goto(BASE + '/admin/contracts');
    await mgr.page.screenshot({ path: path.join(OUT, '07_실장화면.png'), fullPage: true });
    const mgrRows = await mgr.page.locator('table.t > tbody > tr').count();
    check('실장 화면: 알바 계약만 보임 (정규 직원 계약 숨김)', mgrRows === 3 /* 알바일 2건(서명 대기 1·완료 1) + 알바둘 1건 */ && await mgr.page.locator('text=테스트알바').count() === 0, `${mgrRows}행`);
    check('실장 화면: 보관용(원장님) 상태 숨김', await mgr.page.locator('.ml-line .who', { hasText: '보관용' }).count() === 0);
    // 원장님 화면의 재발송 액션 ID 로 실장님이 정규 직원(eL) 계약 재발송을 시도
    const resendId = await admin.page.locator(`#c-legacy01 form.ml-send input[name^="$ACTION_ID_"]`).getAttribute('name').catch(() => null);
    let blocked = false;
    if (resendId) {
      const before2 = (await readJ('data/mail-log.json')).attempts.length;
      const r = await mgr.page.request.post(BASE + '/admin/contracts', { multipart: { [resendId]: '', id: 'eL', req: 'legacy01', target: 'both', token: 'mgr-try' }, maxRedirects: 0 });
      const after2 = (await readJ('data/mail-log.json')).attempts.length;
      blocked = after2 === before2;
      check('실장이 정규 직원 계약 재발송 시도 → 막힘', blocked, `status ${r.status()} ${r.headers()['location'] ?? ''}`);
    } else check('실장 권한 검증용 액션 ID 찾기', false, String(actionField?.length));
    const anon = await browser.newContext();
    const ap = await anon.newPage(); await ap.goto(BASE + '/admin/contracts');
    check('로그인 안 하면 관리자 화면 접근 불가', !ap.url().includes('/admin/contracts'), ap.url());
    // 직원 계정으로 관리자 화면 접근 불가
    const empCtx = await login(browser, '001231', 'pw1234');
    await empCtx.page.goto(BASE + '/admin/contracts');
    check('직원 계정은 관리자 화면 접근 불가', !empCtx.page.url().includes('/admin/contracts'), empCtx.page.url());
    const empApi = await empCtx.page.request.get(BASE + '/api/mail/bounces?force=1');
    check('직원 계정은 반송 확인 API 불가', empApi.status() === 401);
    // 직원 화면에 서명된 계약서 그대로
    await empCtx.page.goto(BASE + '/me');
    check('직원 화면 정상', (await empCtx.page.content()).includes('알바일'));

    // ── 7. 기존 카톡 서명 링크 흐름: 새 서명 요청 → 링크 열림 ──
    const cA2 = await createContract(admin.page, 'eA');
    await empCtx.page.goto(`${BASE}/sign/${cA2.body.id}`);
    check('새 카톡 서명 링크: 먼저 내 정보 입력 화면', await empCtx.page.locator('text=서명 전에 내 정보를 적어 주세요').count() > 0);
    await postInfo(empCtx.page, cA2.body.id, '001231', 'nobody@bounce-test.kr');
    await empCtx.page.goto(`${BASE}/sign/${cA2.body.id}`);
    check('정보 입력 후 서명 화면', await empCtx.page.locator('text=계약서를 확인해 주세요').count() > 0);
    await empCtx.page.screenshot({ path: path.join(OUT, '08_카톡서명링크.png') });
    await browser.close();
  } finally {
    try { process.kill(-server.pid, 'SIGTERM'); } catch { server.kill('SIGTERM'); }
  }
  const fail = results.filter((r) => !r.ok);
  await fs.writeFile(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  console.log(`\n${results.length - fail.length}/${results.length} passed`);
  process.exit(fail.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(2); });
