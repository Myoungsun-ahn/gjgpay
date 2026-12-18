// 직원 정보(주소·연락처·이메일·주민번호) 직접 입력 E2E — 로컬 .data, 메일 mock
// 사용: npx next build && node tests/e2e-info.mjs
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';

const ROOT = process.cwd(), DATA = path.join(ROOT, '.data'), OUT = process.env.OUT || '/tmp/e2e-info';
const PORT = 3101, BASE = `http://localhost:${PORT}`;
const results = [];
const check = (n, ok, d = '') => { results.push({ n, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? ` — ${d}` : ''}`); };
const writeJ = async (p, v) => { await fs.mkdir(path.dirname(path.join(DATA, p)), { recursive: true }); await fs.writeFile(path.join(DATA, p), JSON.stringify(v, null, 1)); };
const readJ = async (p) => JSON.parse(await fs.readFile(path.join(DATA, p), 'utf8'));

async function seed() {
  await fs.rm(DATA, { recursive: true, force: true }); await fs.mkdir(OUT, { recursive: true });
  const h = await bcrypt.hash('pw1234', 4), now = '2026-12-10T00:00:00.000Z';
  await writeJ('data/employees.json', [{ id: 'eK', loginId: '900315', name: '김강사', birth6: '900315', type: '사업', role: '강사', pwHash: h, mustChange: false, active: true, contracts: [], createdAt: now }]);
  await writeJ('data/settings.json', { adminEmail: 'owner@gmail.com' });
  await fs.writeFile(path.join(OUT, 'dns.json'), JSON.stringify({ 'gmail.com': { mx: [['gmail-smtp-in.l.google.com', 5]] }, 'nullmx.kr': { mx: [['.', 0]] } }));
  await writeJ('data/payroll/2026-11.json', { period: '2026-11', payDate: '2026-12-10', status: 'published', slips: [{ employeeKey: '김강사|900315', name: '김강사', birth6: '900315', type: '사업', role: '강사', gross: 1000000, net: 967000, dedTotal: 33000, pay: [{ label: '강사료', amount: 1000000 }], ded: [{ label: '소득세', amount: 30000 }, { label: '지방소득세', amount: 3000 }], warnings: [] }], issues: [], updatedAt: now });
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
  const admin = await login(browser, 'admin', 'adminpw');
  // 관리자 화면: 주소·연락처·이메일 칸이 없어야 함
  await admin.page.goto(BASE + '/admin/contracts/new');
  await admin.page.screenshot({ path: `${OUT}/01_admin_new.png`, fullPage: true });
  const c = await admin.page.request.post(BASE + '/api/admin/contracts', { data: { empId: 'eK', template: 'consignmentFixed', values: { startDate: '2027-01-01', endDate: '2027-12-31', empEmail: 'admin-typed@gmail.com' }, preconditions: [true, true, true, true, true] } });
  const cb = await c.json();
  check('관리자: 주소·연락처·이메일 없이 계약서 저장', c.status() === 200, cb.error);
  let emps = await readJ('data/employees.json');
  check('관리자가 보낸 이메일 값은 무시', !emps[0].signRequests[0].form.values.empEmail && emps[0].signRequests[0].needsInfo === true);

  const emp = await login(browser, '900315', 'pw1234', true);
  const signNow = await emp.page.request.post(`${BASE}/api/sign/${cb.id}`, { data: { name: '김강사', agree: true, block: 'x', cctv: { agree: true } } });
  check('정보 입력 전에는 서명 막힘', signNow.status() === 400 && /내 정보/.test((await signNow.json()).error));
  await emp.page.goto(`${BASE}/sign/${cb.id}`);
  await emp.page.screenshot({ path: `${OUT}/02_info_form.png`, fullPage: true });
  check('서명 링크: 내 정보 입력 화면', await emp.page.locator('text=서명 전에 내 정보를 적어 주세요').count() === 1);
  const bad = await emp.page.request.post(`${BASE}/api/sign/${cb.id}/info`, { data: { address: '수원시', phone: '010-1111-2222', email: 'kim@gmail.com', rrn: '910315-1234567' } });
  check('주민번호 앞자리 ≠ 생년월일 차단', bad.status() === 400 && /생년월일/.test((await bad.json()).error));
  const nm = await emp.page.request.post(`${BASE}/api/sign/${cb.id}/info`, { data: { address: '수원시', phone: '010-1111-2222', email: 'kim@nullmx.kr', rrn: '900315-1234567' } });
  check('메일 못 받는 도메인 차단', nm.status() === 400);
  await emp.page.fill('input[autocomplete=street-address]', '수원시 팔달구 정조로 1, 101동 202호');
  await emp.page.fill('input[autocomplete=tel]', '010-1111-2222');
  await emp.page.fill('input[type=email]', 'kim@gmail.com');
  await emp.page.fill('input[autocomplete=off]', '900315-1234567');
  await emp.page.click('button:has-text("저장하고 계약서 보기")');
  await emp.page.waitForSelector('canvas', { timeout: 20000 }).catch(() => {});
  await emp.page.waitForTimeout(2500);
  await emp.page.screenshot({ path: `${OUT}/03_sign_after_info.png`, fullPage: true });
  emps = await readJ('data/employees.json');
  const e = emps[0], r = e.signRequests[0];
  check('저장: 주소·연락처·이메일이 직원 정보와 계약서 값에 들어감', e.email === 'kim@gmail.com' && r.form.values.empPhone === '010-1111-2222' && !r.needsInfo);
  const raw = await fs.readFile(path.join(DATA, 'data/employees.json'), 'utf8');
  check('주민번호는 암호화만 저장 (평문 없음)', e.rrn?.enc?.startsWith('v1:') && !raw.includes('1234567') && !JSON.stringify(r.form.values).includes('900315-1'));
  // 계약서 PDF 에 주민번호 전체 (설정 기본값 full)
  const pdf = await emp.page.request.get(`${BASE}/api/sign/${cb.id}/file`);
  await fs.writeFile(`${OUT}/contract.pdf`, Buffer.from(await pdf.body()));
  // 서명
  const png = await emp.page.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 120; const g = c.getContext('2d'); g.fillRect(10, 50, 280, 8); return c.toDataURL('image/png'); });
  const s = await emp.page.request.post(`${BASE}/api/sign/${cb.id}`, { data: { name: '김강사', agree: true, block: png, sig: png, cctv: { agree: true, sig: png } } });
  const sb = await s.json();
  check('정보 입력 후 서명 완료 + 직원이 적은 이메일로 발송', s.status() === 200 && sb.email === 'kim@gmail.com', JSON.stringify(sb));
  await emp.page.goto(BASE + '/me'); await emp.page.waitForTimeout(500);
  await emp.page.screenshot({ path: `${OUT}/04_payslip.png`, fullPage: true });
  check('명세서에 주민번호 전체', await emp.page.locator('text=900315-1234567').count() >= 1);
  await admin.page.goto(BASE + '/admin/employees');
  check('관리자 직원 목록에 주민번호 전체', await admin.page.locator('text=900315-1234567').count() >= 1);
  const api = await admin.page.request.get(BASE + '/api/admin/rrn?for=test');
  check('세무사 엑셀용 주민번호 (관리자)', (await api.json()).rrn['김강사|900315'] === '900315-1234567');
  const api2 = await emp.page.request.get(BASE + '/api/admin/rrn');
  check('직원 계정은 주민번호 목록 못 봄', api2.status() === 403);
  // 설정을 가림으로 바꾸면 명세서·목록이 가려짐
  const st = await readJ('data/settings.json'); await writeJ('data/settings.json', { ...st, rrnDisplay: 'masked' });
  await emp.page.goto(BASE + '/me');
  check('설정 "가리기": 명세서 900315-1******', await emp.page.locator('text=900315-1******').count() >= 1 && await emp.page.locator('text=900315-1234567').count() === 0);
  await browser.close();
} finally { try { process.kill(-server.pid); } catch {} }
const fail = results.filter((x) => !x.ok).length;
console.log(`\n${results.length - fail}/${results.length} passed`);
process.exit(fail ? 1 : 0);
