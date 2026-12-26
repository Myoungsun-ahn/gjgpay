// 생년월일을 모르는 직원 E2E: 이름 아이디 + 원장님이 정한 처음 비밀번호 → 비밀번호 변경 → 주민번호로 생년월일 채움 → 서명
// 사용: npx next build && node tests/e2e-noid.mjs
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';

const ROOT = process.cwd(), DATA = path.join(ROOT, '.data'), OUT = process.env.OUT || '/tmp/e2e-noid';
const PORT = 3103, BASE = `http://localhost:${PORT}`;
const results = [];
const check = (n, ok, d = '') => { results.push({ n, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? ` — ${d}` : ''}`); };
const writeJ = async (p, v) => { await fs.mkdir(path.dirname(path.join(DATA, p)), { recursive: true }); await fs.writeFile(path.join(DATA, p), JSON.stringify(v, null, 1)); };
const readJ = async (p) => JSON.parse(await fs.readFile(path.join(DATA, p), 'utf8'));

async function seed() {
  await fs.rm(DATA, { recursive: true, force: true }); await fs.mkdir(OUT, { recursive: true });
  const h = await bcrypt.hash('pw1234', 4), now = '2026-12-10T00:00:00.000Z';
  await writeJ('data/employees.json', [{ id: 'eK', loginId: '900315', name: '김학습', birth6: '900315', type: '사업', role: '학습관', pwHash: h, mustChange: false, active: true, contracts: [], createdAt: now }]);
  await writeJ('data/settings.json', { adminEmail: 'owner@gmail.com' });
  await fs.writeFile(path.join(OUT, 'dns.json'), JSON.stringify({ 'gmail.com': { mx: [['gmail-smtp-in.l.google.com', 5]] }, 'nullmx.kr': { mx: [['.', 0]] } }));
  await writeJ('data/payroll/2026-11.json', { period: '2026-11', payDate: '2026-12-10', status: 'published', slips: [{ employeeKey: '김학습|900315', name: '김학습', birth6: '900315', type: '사업', role: '학습관', gross: 1000000, net: 967000, dedTotal: 33000, pay: [{ label: '강사료', amount: 1000000 }], ded: [{ label: '소득세', amount: 30000 }, { label: '지방소득세', amount: 3000 }], warnings: [] }], issues: [], updatedAt: now });
}
function start() {
  const env = { ...process.env, PORT: String(PORT), ADMIN_ID: 'admin', ADMIN_PASSWORD: 'adminpw', SESSION_SECRET: 'e2e-secret-e2e-secret-e2e-secret-1234', MAIL_TRANSPORT: 'mock', MAIL_DNS_MOCK: path.join(OUT, 'dns.json'), BLOB_READ_WRITE_TOKEN: '', SMTP_USER: '', SMTP_PASS: '' };
  delete env.BLOB_STORE_ID;
  const p = spawn('npx', ['next', 'start', '-p', String(PORT)], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  p.stderr.on('data', (d) => process.stderr.write(d)); return p;
}
async function up() { for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE)).status < 500) return; } catch {} await new Promise((r) => setTimeout(r, 500)); } throw new Error('server not up'); }
async function login(browser, id, pw, mobile) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 } : { viewport: { width: 1360, height: 900 } });
  const page = await ctx.newPage(); await page.goto(BASE + '/');
  await page.fill('input[name=id]', id); await page.fill('input[name=pw]', pw);
  await Promise.all([page.waitForLoadState('networkidle').catch(() => {}), page.click('button[type=submit], form button')]);
  await page.waitForTimeout(800);
  return { ctx, page };
}

await seed();
const server = start();
try {
  await up();
  const browser = await chromium.launch();
  const { page } = await login(browser, 'admin', 'adminpw');
  const add = async (pw) => {
    await page.goto(`${BASE}/admin/contracts/new?name=${encodeURIComponent('홍길동')}&role=${encodeURIComponent('학습관')}`);
    await page.fill('input[name=firstPw]', pw);
    await page.screenshot({ path: `${OUT}/01_add.png`, fullPage: true });
    await page.click('button:has-text("추가하고 계약서 쓰기")'); await page.waitForURL(/emp=|err=/); await page.waitForTimeout(500);
  };
  await add('test-first');
  let e = (await readJ('data/employees.json')).find((x) => x.name === '홍길동');
  check('등록: 아이디 홍길동, 3.3%, 생년월일 없음, 첫 로그인 변경', e?.loginId === '홍길동' && e.type === '사업' && e.birth6 === '' && e.mustChange && e.role === '학습관');
  await page.screenshot({ path: `${OUT}/02_builder.png`, fullPage: true });
  const [resp] = await Promise.all([page.waitForResponse((r) => r.url().endsWith('/api/admin/contracts')), page.click('button:has-text("저장하고 계약서 만들기")')]);
  const cb = await resp.json(); check('생년월일 없이 ⑥ 저장', resp.status() === 200, cb.error);
  await page.waitForTimeout(500);
  const sms = decodeURIComponent(await page.locator('a[href^="sms:"]').getAttribute('href'));
  check('안내문: 아이디 홍길동, 처음 비밀번호 test-first', sms.includes('아이디: 홍길동\n') && sms.includes('처음 비밀번호: test-first ('));
  await add('test-first');
  check('같은 아이디 중복 차단', page.url().includes('err=') && (await readJ('data/employees.json')).filter((x) => x.name === '홍길동').length === 1);

  // 아이폰 등에서 자모가 풀려 입력돼도 로그인
  const emp = await login(browser, '홍길동'.normalize('NFD'), 'test-first', true);
  check('홍길동 로그인 → 비밀번호 변경 화면', emp.page.url().includes('/password'));
  await emp.page.goto(`${BASE}/sign/${cb.id}`); check('바꾸기 전에는 계약서 못 봄', emp.page.url().includes('/password'));
  await emp.page.fill('input[name=cur]', 'test-first'); await emp.page.fill('input[name=pw]', 'test-new-1'); await emp.page.fill('input[name=pw2]', 'test-new-1');
  await emp.page.click('button:has-text("비밀번호 바꾸기")'); await emp.page.waitForURL((u) => u.pathname.startsWith("/sign/")); await emp.page.waitForTimeout(500);
  const info = await emp.page.request.post(`${BASE}/api/sign/${cb.id}/info`, { data: { address: '수원시', phone: '010-1111-2222', email: 'kim@gmail.com', rrn: '020507-4234567', bank: '국민은행', account: '123456-01-234567' } });
  check('내 정보 저장', info.status() === 200, JSON.stringify(await info.json()));
  e = (await readJ('data/employees.json')).find((x) => x.name === '홍길동');
  check('생년월일이 주민번호로 채워지고 처음 비밀번호는 지워짐', e.birth6 === '020507' && e.signRequests[0].form.values.empBirth === '2002. 5. 7.' && !e.firstPw && e.loginId === '홍길동' && !e.mustChange);
  const png = await emp.page.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 120; c.getContext('2d').fillRect(10, 50, 280, 8); return c.toDataURL('image/png'); });
  const s = await emp.page.request.post(`${BASE}/api/sign/${cb.id}`, { data: { name: '홍길동', agree: true, block: png, sig: png, cctv: { agree: true, sig: png } } });
  check('서명 완료', s.status() === 200);
  const old = await login(browser, '홍길동', 'test-first', true);
  check('예전 비밀번호 test-first로는 로그인 안 됨', await old.page.locator('.err').count() === 1);
  await browser.close();
} finally { try { process.kill(-server.pid); } catch {} }
const fail = results.filter((x) => !x.ok).length;
console.log(`\n${results.length - fail}/${results.length} passed`);
process.exit(fail ? 1 : 0);
