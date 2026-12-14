// node --experimental-strip-types --test tests/mail-unit.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkEmailAddress, suggestFix } from '../src/lib/emailCheck.ts';
import { parseBounce } from '../src/lib/bounceParse.ts';
import { applyBounce, ageAttempts, emptyLog, legacyRows, latestByRecipient } from '../src/lib/mailLog.ts';

const E = (code) => Object.assign(new Error(code), { code });
const resolver = (db) => ({
  resolveMx: async (d) => { const r = db[d]; if (!r) throw E('ENOTFOUND'); if (r.err) throw E(r.err); if (!r.mx) throw E('ENODATA'); return r.mx; },
  resolve4: async (d) => { const r = db[d]; if (!r) throw E('ENOTFOUND'); if (r.err) throw E(r.err); if (!r.a) throw E('ENODATA'); return r.a; },
  resolve6: async () => { throw E('ENODATA'); },
});
const DNS = resolver({
  'gmail.com': { mx: [{ exchange: 'gmail-smtp-in.l.google.com', priority: 5 }] },
  'naver.com': { mx: [{ exchange: 'mx1.naver.com', priority: 10 }] },
  'nullmx.kr': { mx: [{ exchange: '', priority: 0 }] },
  'aonly.kr': { a: ['1.2.3.4'] },
  'nomail.kr': {},
  'broken.kr': { err: 'ESERVFAIL' },
});

test('주소 검사: 정상 / 형식 / 예시 도메인 / Null MX / 없는 도메인 / A만 있음 / 메일 서버 없음', async () => {
  assert.equal((await checkEmailAddress('a@gmail.com', DNS)).status, 'ok');
  assert.equal((await checkEmailAddress('a@aonly.kr', DNS)).status, 'ok');
  assert.equal((await checkEmailAddress('a@@gmail', DNS)).code, 'FORMAT');
  assert.equal((await checkEmailAddress('', DNS)).code, 'EMPTY');
  const ex = await checkEmailAddress('test-alba@example.com', DNS);
  assert.equal(ex.status, 'invalid'); assert.equal(ex.code, 'RESERVED');
  assert.equal((await checkEmailAddress('a@nullmx.kr', DNS)).code, 'NULL_MX');
  assert.equal((await checkEmailAddress('a@no-such-domain.kr', DNS)).code, 'NXDOMAIN');
  assert.equal((await checkEmailAddress('a@nomail.kr', DNS)).code, 'NO_MAIL_HOST');
});

test('주소 검사: 일시적인 DNS 장애는 주소 오류로 단정하지 않음', async () => {
  const r = await checkEmailAddress('a@broken.kr', DNS);
  assert.equal(r.status, 'temp'); assert.equal(r.code, 'DNS_TEMP');
  // DNS 가 전부 죽어 모든 도메인이 ENOTFOUND 로 보일 때: gmail.com 확인도 실패 → temp
  const dead = resolver({});
  assert.equal((await checkEmailAddress('a@naver.com', dead)).status, 'temp');
  // 응답이 없으면 시간 초과 → temp
  const slow = { resolveMx: () => new Promise(() => {}), resolve4: () => new Promise(() => {}), resolve6: () => new Promise(() => {}) };
  assert.equal((await checkEmailAddress('a@naver.com', slow, { timeoutMs: 50 })).status, 'temp');
});

test('오타 안내', async () => {
  assert.equal(suggestFix('kim@gmial.com'), 'kim@gmail.com');
  assert.equal(suggestFix('kim@naver.con'), 'kim@naver.com');
  assert.equal(suggestFix('kim@hanmial.net'), 'kim@hanmail.net');
  assert.equal(suggestFix('kim@gmail.com'), undefined);
  const r = await checkEmailAddress('kim@gmial.com', DNS);
  assert.equal(r.status, 'invalid'); assert.equal(r.suggestion, 'kim@gmail.com');
});

const dsn = (msgId, rcpt, action = 'failed', status = '5.1.10', diag = 'smtp; 556 5.1.10 Recipient address rejected: Domain example.com does not accept mail (nullMX)') => [
  'From: Mail Delivery Subsystem <mailer-daemon@googlemail.com>',
  'To: sender@gmail.com',
  `Subject: Delivery Status Notification (${action === 'failed' ? 'Failure' : 'Delay'})`,
  'Date: Mon, 14 Dec 2026 04:36:14 +0000',
  'Message-ID: <bounce-self@mx.google.com>',
  'Content-Type: multipart/report; boundary="BB"; report-type=delivery-status',
  '',
  '--BB',
  'Content-Type: text/plain; charset="UTF-8"',
  'Content-Transfer-Encoding: base64',
  '',
  Buffer.from("Address not found\nYour message wasn't delivered to " + rcpt).toString('base64'),
  '--BB',
  'Content-Type: message/delivery-status',
  '',
  'Reporting-MTA: dns; googlemail.com',
  '',
  `Final-Recipient: rfc822; ${rcpt}`,
  `Action: ${action}`,
  `Status: ${status}`,
  `Diagnostic-Code: ${diag}`,
  '',
  '--BB',
  'Content-Type: text/rfc822-headers',
  '',
  'From: 규장각 <sender@gmail.com>',
  `To: ${rcpt}`,
  ...(msgId ? [`Message-ID: ${msgId}`] : []),
  'Subject: test',
  '',
  '--BB--',
  '',
].join('\r\n');

test('반송 메일 해석: 받는 사람·사유·원래 Message-ID', () => {
  const b = parseBounce(dsn('<abc.1@gjgpay.vercel.app>', 'test-alba@example.com'), 'g1');
  assert.equal(b.action, 'failed');
  assert.deepEqual(b.recipients, ['test-alba@example.com']);
  assert.deepEqual(b.originalMessageIds, ['<abc.1@gjgpay.vercel.app>']);
  assert.equal(b.status, '5.1.10');
  assert.match(b.reason, /Null MX|nullMX/i);
  assert.equal(b.at, '2026-12-14T04:36:14.000Z');
  assert.equal(parseBounce(dsn('<x@y>', 'a@b.kr', 'delayed', '4.4.7', 'smtp; 421 try later'), 'g2').action, 'delayed');
  assert.equal(parseBounce('From: friend@naver.com\r\nSubject: hello\r\n\r\nhi', 'g3'), null);
});

const att = (o) => ({ id: o.id, reqId: o.reqId ?? 'R1', empId: 'E1', recipient: o.recipient, to: o.to, kind: 'signed', status: o.status ?? 'accepted',
  createdAt: o.createdAt ?? '2026-12-14T04:36:01.000Z', updatedAt: '2026-12-14T04:36:01.000Z', messageId: o.messageId, events: [] });

test('반송 연결: Message-ID 기준, 직원용·보관용 따로, 중복 반송 무시', () => {
  const log = emptyLog();
  log.attempts.push(att({ id: 'A1', recipient: 'employee', to: 'test-alba@example.com', messageId: '<A1.x@gjgpay.vercel.app>' }));
  log.attempts.push(att({ id: 'A2', recipient: 'admin', to: 'owner@gmail.com', messageId: '<A2.x@gjgpay.vercel.app>' }));
  const b = parseBounce(dsn('<A1.x@gjgpay.vercel.app>', 'test-alba@example.com'), 'gmail:1');
  assert.equal(applyBounce(log, b).matched, 'A1');
  assert.equal(log.attempts[0].status, 'bounced');
  assert.equal(log.attempts[0].bounce.matchedBy, 'message-id');
  assert.equal(log.attempts[1].status, 'accepted');          // 보관용은 그대로
  // 같은 반송을 다시 처리해도 기록이 늘지 않음
  const ev = log.attempts[0].events.length;
  applyBounce(log, b);
  applyBounce(log, parseBounce(dsn('<A1.x@gjgpay.vercel.app>', 'test-alba@example.com'), 'gmail:1-copy'));
  assert.equal(log.attempts[0].events.length, ev);
  // 15분 지나면 보관용은 '전달 미확인' (전달 확인 아님)
  ageAttempts(log, Date.parse('2026-12-14T05:00:00Z'));
  assert.equal(log.attempts[1].status, 'unconfirmed');
  assert.equal(log.attempts[0].status, 'bounced');
});

test('지연 알림 뒤 반송 / 모르는 Message-ID 는 새 기록에 붙이지 않음', () => {
  const log = emptyLog();
  log.attempts.push(att({ id: 'B1', recipient: 'employee', to: 'slow@corp.kr', messageId: '<B1@g>' }));
  applyBounce(log, parseBounce(dsn('<B1@g>', 'slow@corp.kr', 'delayed', '4.4.7', 'smtp; 421 later'), 'd1'));
  assert.equal(log.attempts[0].status, 'delayed');
  applyBounce(log, parseBounce(dsn('<B1@g>', 'slow@corp.kr'), 'd2'));
  assert.equal(log.attempts[0].status, 'bounced');
  const log2 = emptyLog();
  log2.attempts.push(att({ id: 'C1', recipient: 'admin', to: 'owner@gmail.com', messageId: '<C1@g>' }));
  assert.equal(applyBounce(log2, parseBounce(dsn('<settings-test@g>', 'owner@gmail.com'), 'x1')).matched, null);
  assert.equal(log2.attempts[0].status, 'accepted');
});

test('예전 기록(Message-ID 없음)은 주소·시각으로 반송을 덧붙이고, 원래 기록은 그대로', () => {
  const mails = [{ at: '2026-12-14T04:36:01.000Z', to: ['test-alba@example.com', 'owner@gmail.com'], kind: 'signed' }];
  const frozen = JSON.stringify(mails);
  const log = emptyLog();
  const legacy = [{ key: 'R9:0', to: mails[0].to, at: mails[0].at }];
  assert.equal(applyBounce(log, parseBounce(dsn('<nodemailer-made@gmail.com>', 'test-alba@example.com'), 'gmail:old'), legacy).matched, 'legacy:R9:0');
  const rows = legacyRows('R9', mails, 'test-alba@example.com', 'owner@gmail.com', log.legacy);
  assert.equal(rows.find((r) => r.recipient === 'employee').status, 'bounced');
  assert.equal(rows.find((r) => r.recipient === 'admin').status, 'accepted');   // 전달 완료로 올리지 않음
  assert.equal(JSON.stringify(mails), frozen);
  const latest = latestByRecipient([], rows);
  assert.equal(latest.employee.status, 'bounced');
  // 설정 전·주소 없음 기록은 '미발송'
  assert.equal(legacyRows('R8', [{ at: 'x', to: [], kind: 'signed', error: '받을 이메일 없음' }])[0].status, 'unsent');
});
