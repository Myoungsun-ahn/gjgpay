// ⑥ 관리형 학습관 파트타임 근로계약서 E2E: 작성 화면 → 정보·계좌 입력 → 서명 → 근무 화면 시급·주휴수당. 로컬 .data, 메일 mock
// 사용: npx next build && node tests/e2e-studyhall.mjs
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';

const ROOT = process.cwd(), DATA = path.join(ROOT, '.data'), OUT = process.env.OUT || '/tmp/e2e-studyhall';
const PORT = 3102, BASE = `http://localhost:${PORT}`;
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
  await page.goto(BASE + '/admin/contracts/new?emp=eK'); await page.waitForTimeout(800);
  check('직무 학습관이면 ⑥이 기본 선택', await page.locator('label.tpl.on:has-text("⑥")').count() === 1);
  const doc = page.locator('.doc');
  const t1 = await doc.innerText();
  check('기본값: 기간·시급·1일 금액·주휴 없음·주말 협의', ['2026년 12월 28일부터 2027년 2월 28일까지', '11,000원', '1일 2시간 45분 근무 기준 30,250원', '주 13시간 45분', '주휴수당은 발생하지 않는다', '주말(토요일·일요일) 근무를 할 수 있다', '공휴일과 명절에도 운영한다', '휴일수당은 별도로 지급하지 않는다'].every((x) => t1.includes(x)));
  await page.screenshot({ path: `${OUT}/01_builder.png`, fullPage: true });
  check('사업자 정보: 규장각 주식회사, 등록번호, 학습관 근무장소', ['규장각 주식회사(이하 "회사")', '사업장 규장각 관리형학습관', '사업자등록번호 441-85-03054', '법인등록번호 135811-0379694', '근무장소: 규장각 관리형학습관, 경기도 수원시 팔달구 효원로109번길 24'].every((x) => t1.includes(x)));
  // 끝나는 시각을 10:45로 바꾸면 주 15시간 → 주휴수당 조항이 들어감
  const setEnd = async (t) => { for (const i of [0, 1, 2, 3, 4]) await page.locator('.sched-r').nth(i).locator('input[type=time]').nth(1).fill(t); };
  await setEnd('10:45');
  const t2 = await doc.innerText();
  check('10:45로 바꾸면 주 15시간, 주휴수당 조항', ['주 15시간', '주휴수당(1주', '주휴일은 매주', '33,000원', '그날 근무에 대한 수당은 근로기준법에 따른다'].every((x) => t2.includes(x)) && !t2.includes('휴일수당은 별도로 지급하지'));
  await setEnd('10:30');
  const low = await page.request.post(BASE + '/api/admin/contracts', { data: { empId: 'eK', template: 'studyHall', values: { hourlyWage: '10500' } } });
  check('2027년 최저임금 미만 시급 차단', low.status() === 400 && /최저임금/.test((await low.json()).error));
  const [resp] = await Promise.all([page.waitForResponse((r) => r.url().endsWith('/api/admin/contracts')), page.click('button:has-text("저장하고 계약서 만들기")')]);
  const cb = await resp.json(); check('화면에서 저장', resp.status() === 200, cb.error);

  const emp = await login(browser, '900315', 'pw1234', true);
  await emp.page.goto(`${BASE}/sign/${cb.id}`);
  const info = { address: '수원시 팔달구 정조로 1', phone: '010-1111-2222', email: 'kim@gmail.com', rrn: '900315-1234567' };
  const nb = await emp.page.request.post(`${BASE}/api/sign/${cb.id}/info`, { data: info });
  check('계좌 없으면 막힘', nb.status() === 400 && /은행/.test((await nb.json()).error));
  await emp.page.fill('input[autocomplete=street-address]', info.address); await emp.page.fill('input[autocomplete=tel]', info.phone);
  await emp.page.fill('input[type=email]', info.email);
  await emp.page.getByLabel('급여 받을 은행').fill('국민은행'); await emp.page.getByLabel('계좌번호 (본인 명의)').fill('123456-01-234567');
  await emp.page.getByLabel('주민등록번호').fill(info.rrn);
  await emp.page.screenshot({ path: `${OUT}/02_info.png`, fullPage: true });
  await emp.page.click('button:has-text("저장하고 계약서 보기")');
  await emp.page.waitForSelector('canvas', { timeout: 20000 }); await emp.page.waitForTimeout(2000);
  await emp.page.screenshot({ path: `${OUT}/03_sign.png`, fullPage: true });
  const png = await emp.page.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 120; const g = c.getContext('2d'); g.fillRect(10, 50, 280, 8); return c.toDataURL('image/png'); });
  const s = await emp.page.request.post(`${BASE}/api/sign/${cb.id}`, { data: { name: '김학습', agree: true, block: png, sig: png, cctv: { agree: true, sig: png } } });
  check('서명 완료', s.status() === 200);
  const e = (await readJ('data/employees.json'))[0], r = e.signRequests[0];
  check('계좌가 직원 정보에 저장, 서명 칸 2개', e.bank === '국민은행' && e.account === '123456-01-234567' && !!r.sigBox && !!r.cctvBox);
  await fs.copyFile(path.join(DATA, `contracts/eK/${r.signedFile}`), `${OUT}/signed.pdf`);

  // 근무 화면: 1월 4~8일(월~금) 하루 2시간 45분 → 13시간 45분, 151,250, 주휴 없음
  await writeJ('data/timesheets/2027-01/eK.json', { empId: 'eK', period: '2027-01', status: 'draft', entries: [4, 5, 6, 7, 8].map((d) => ({ id: `d${d}`, date: `2027-01-0${d}`, start: '07:45', end: '10:30', breakMin: 0, task: '조교' })) });
  await page.goto(`${BASE}/admin/parttime?p=2027-01&emp=eK`); await page.waitForTimeout(600);
  const pt = await page.locator('body').innerText();
  check('파트타이머 근무 화면에 자동 등록, 시급 11,000·합계 151,250·주휴 없음', ['김학습', '11,000', '151,250'].every((x) => pt.includes(x)) && !pt.includes('184,250'));
  await page.screenshot({ path: `${OUT}/04_parttime.png`, fullPage: true });
  await browser.close();
} finally { try { process.kill(-server.pid); } catch {} }
const fail = results.filter((x) => !x.ok).length;
console.log(`\n${results.length - fail}/${results.length} passed`);
process.exit(fail ? 1 : 0);
