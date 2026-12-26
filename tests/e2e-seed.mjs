// 미리 등록한 직원 E2E: SEED_EMPLOYEE 환경변수 → 목록에서 고르기만 하고 계약서 저장
// 사용: npx next build && node tests/e2e-seed.mjs
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';

const ROOT = process.cwd(), DATA = path.join(ROOT, '.data'), OUT = process.env.OUT || '/tmp/e2e-seed';
const PORT = 3104, BASE = `http://localhost:${PORT}`;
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
  const env = { ...process.env, PORT: String(PORT), ADMIN_ID: 'admin', ADMIN_PASSWORD: 'adminpw', SESSION_SECRET: 'e2e-secret-e2e-secret-e2e-secret-1234', MAIL_TRANSPORT: 'mock', MAIL_DNS_MOCK: path.join(OUT, 'dns.json'), BLOB_READ_WRITE_TOKEN: '', SMTP_USER: '', SMTP_PASS: '', SEED_EMPLOYEE: JSON.stringify({ name: '홍길동', loginId: '홍길동', firstPw: 'test-first', type: '사업', role: '학습관', joinDate: '2026-12-28' }) };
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
  const open = async () => { await page.goto(BASE + '/admin/contracts/new'); await page.waitForTimeout(400); };
  const mine = async () => (await readJ('data/employees.json')).filter((x) => x.name === '홍길동');
  await open(); await open();
  let [e, ...more] = await mine();
  check('열기만 해도 한 번 등록', e?.loginId === '홍길동' && !more.length && e.birth6 === '' && e.type === '사업' && e.role === '학습관' && e.mustChange && e.firstPw === 'test-first');
  await page.locator('select').first().selectOption(e.id); await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/01_pick.png`, fullPage: true });
  const [resp] = await Promise.all([page.waitForResponse((r) => r.url().endsWith('/api/admin/contracts')), page.click('button:has-text("저장하고 계약서 만들기")')]);
  check('고르고 저장만 하면 ⑥ 계약서', resp.status() === 200 && (await mine())[0].signRequests[0].form.template === 'studyHall');
  await page.waitForTimeout(500);
  const sms = decodeURIComponent(await page.locator('a[href^="sms:"]').getAttribute('href'));
  check('안내문에 아이디·처음 비밀번호', sms.includes('아이디: 홍길동\n') && sms.includes('처음 비밀번호: test-first ('));
  const emp = await login(browser, '홍길동', 'test-first', true);
  check('직원 로그인 → 비밀번호 변경', emp.page.url().includes('/password'));
  await writeJ('data/employees.json', (await readJ('data/employees.json')).filter((x) => x.name !== '홍길동'));
  await open(); check('지우면 다시 생기지 않음', !(await mine()).length);
  await browser.close();
} finally { try { process.kill(-server.pid); } catch {} }
const fail = results.filter((x) => !x.ok).length;
console.log(`\n${results.length - fail}/${results.length} passed`);
process.exit(fail ? 1 : 0);
