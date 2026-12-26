'use server';
import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { requireAdmin, requireStaff } from '@/lib/auth';
import { canManage } from '@/lib/parttime';
import { getEmployees, saveEmployees, INITIAL_PASSWORD } from '@/lib/data';
import { getSettings, saveSettings, MANAGER_ID_RE } from '@/lib/settings';
import { readFile, writeFile, deleteFile } from '@/lib/store';
import { isEmail, sendMail } from '@/lib/mail';
import { mailContract } from '@/lib/contractMail';
import { checkEmailAddress } from '@/lib/emailCheck';
import { getMailLog, updateMailLog } from '@/lib/mailStore';
import { setStatus } from '@/lib/mailLog';
import { runBounceCheck } from '@/lib/bounceCheck';
import { sha256 } from '@/lib/sign';

const str = (fd: FormData, k: string, max = 300) => String(fd.get(k) ?? '').trim().slice(0, max);

const back = (fd: FormData, q: Record<string, string>): never => {
  const f = String(fd.get('f') ?? '');
  const sp = new URLSearchParams({ ...(f && f !== 'all' ? { f } : {}), ...q });
  const anchor = fd.get('req') ? `#c-${String(fd.get('req')).replace(/[^a-z0-9]/gi, '')}` : '';
  redirect(`/admin/contracts?${sp}${anchor}`);
};
const STATUS_KO: Record<string, string> = { accepted: 'SMTP 서버 접수', invalid: '주소 오류', failed: '발송 실패', unsent: '미발송', queued: '발송 대기' };

/**
 * 서명 완료본을 이메일로 다시 보냄. 재서명 없이, 저장된 서명본 PDF를 그대로 첨부한다.
 * (다시 만들거나 덮어쓰지 않고, 서명 때 기록한 SHA-256 과 같은지 보내기 전·후로 확인)
 */
export async function resendContract(fd: FormData) {
  const ss = await requireStaff();
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === fd.get('id'));
  const r = e?.signRequests?.find((x) => x.id === fd.get('req'));
  // 직원 이메일로는 양쪽 서명이 끝난 최종본만 보냄 (원장님 규칙)
  if (!e || !r || !canManage(ss.role, e)) return back(fd, { err: '보낼 수 없는 계약서예요.' });
  if (r.status !== 'signed' || !r.signedFile) return back(fd, { err: '서명이 끝난 계약서만 이메일로 보낼 수 있어요.' });
  const target = String(fd.get('target') ?? 'employee');
  const toEmployee = target === 'employee' || target === 'both';
  const toAdmin = (target === 'admin' || target === 'both') && ss.role === 'admin';   // 관리자 보관용은 원장님만
  if (!toEmployee && !toAdmin) return back(fd, { err: '받는 사람을 골라 주세요.' });
  const token = String(fd.get('token') ?? '').slice(0, 64);
  const log = await getMailLog();
  if (token && log.usedTokens.includes(token)) return back(fd, { msg: '이미 처리한 요청이에요 (같은 버튼이 두 번 눌렸어요).' });
  const now = Date.now();
  const busy = log.attempts.find((a) => a.reqId === r.id && ((toEmployee && a.recipient === 'employee') || (toAdmin && a.recipient === 'admin'))
    && ((a.status === 'queued' && now - Date.parse(a.createdAt) < 120_000) || (a.status === 'accepted' && now - Date.parse(a.createdAt) < 60_000)));
  if (busy) return back(fd, { err: '방금 보낸 메일이 있어요. 1분 뒤에 다시 눌러 주세요.' });

  const path = `contracts/${e.id}/${r.signedFile}`;
  const f = await readFile(path);
  if (!f) return back(fd, { err: '저장된 서명본을 찾지 못했어요.' });
  const res = await mailContract(e, r, f.data, 'resend', { toEmployee, toAdmin, by: ss.role, pdfFile: r.signedFile, expectedSha256: r.audit?.signedSha256, token: token || undefined });
  // 보낸 뒤에도 저장된 원본이 그대로인지 확인
  const after = await readFile(path);
  const same = !!after && sha256(new Uint8Array(after.data)) === sha256(new Uint8Array(f.data));
  revalidatePath('/admin/contracts');
  const txt = res.results.map((x) => `${x.recipient === 'employee' ? '직원' : '보관용'} ${x.to || '(주소 없음)'}: ${STATUS_KO[x.status] ?? x.status}${x.error ? ` (${x.error})` : ''}`).join(' / ');
  if (!same) return back(fd, { err: `서명본 파일이 바뀐 것 같아요. 확인이 필요해요. ${txt}` });
  return back(fd, res.ok ? { msg: `다시 보냈어요. ${txt}. 반송 여부는 5분 간격으로 자동 확인해요.` } : { err: txt });
}

/** 직원이 받았다고 알려 준 경우 등 실제 도착을 확인했을 때만 '전달 확인' 으로 표시 */
export async function markDelivered(fd: FormData) {
  const ss = await requireStaff();
  const emps = await getEmployees();
  const id = String(fd.get('attempt') ?? '');
  const err = await updateMailLog((l) => {
    const a = l.attempts.find((x) => x.id === id);
    const e = a && emps.find((x) => x.id === a.empId);
    if (!a || !e || !canManage(ss.role, e) || (a.recipient === 'admin' && ss.role !== 'admin')) return '바꿀 수 없는 기록이에요.';
    if (!['accepted', 'unconfirmed', 'delayed'].includes(a.status)) return '반송·실패한 메일은 전달 확인으로 바꿀 수 없어요. 주소를 고쳐 다시 보내 주세요.';
    a.confirmedBy = ss.role; setStatus(a, 'delivered', new Date().toISOString(), `${ss.role === 'admin' ? '원장님' : '실장님'}이 받은 것을 확인`);
    return '';
  });
  revalidatePath('/admin/contracts');
  return back(fd, err ? { err } : { msg: '전달 확인으로 표시했어요.' });
}

/** 반송 메일 지금 확인 (5분 간격 자동 확인과 같은 일) */
export async function checkBouncesNow(fd: FormData) {
  await requireStaff();
  const r = await runBounceCheck({ force: true });
  revalidatePath('/admin/contracts');
  return back(fd, r.ran ? (r.reason ? { err: `반송 확인 실패: ${r.reason}` } : { msg: `반송 확인을 마쳤어요. 새 반송·지연 알림 ${r.found}건.` }) : { err: r.reason });
}

/** 계약서 목록에서 직원 이메일 고치기: 형식·DNS·MX 를 확인하고, 오타면 고친 주소를 안내 */
export async function updateEmployeeEmail(fd: FormData) {
  const ss = await requireStaff();
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === fd.get('id'));
  const email = str(fd, 'email');
  if (!e || !canManage(ss.role, e)) return back(fd, { err: '고칠 수 없는 직원이에요.' });
  if (!email) return back(fd, { err: '이메일 주소를 적어 주세요.' });
  const c = await checkEmailAddress(email);
  if (c.status === 'invalid') return back(fd, { err: `저장하지 않았어요: ${c.message}`, ...(c.suggestion ? { fix: c.suggestion, fixFor: e.id } : {}) });
  e.email = email;
  await saveEmployees(emps); revalidatePath('/admin/contracts'); revalidatePath('/admin/employees');
  return back(fd, { msg: `${e.name} 님 이메일을 ${email} 로 고쳤어요.${c.status === 'temp' ? ` (${c.message})` : c.suggestion ? ` (${c.message})` : ''} 이제 '다시 보내기' 를 눌러 주세요.` });
}

/** 아직 급여대장에 없는 새 직원 계정 만들기 (계약서를 먼저 쓰는 경우) */
export async function addEmployee(fd: FormData) {
  const ss = await requireStaff();
  const mgr = ss.role === 'manager';
  const name = str(fd, 'name', 30), birth6 = str(fd, 'birth6', 6), role = mgr ? '조교' : str(fd, 'role', 30) || '강사';
  const type = !mgr && fd.get('type') === '사업' ? '사업' : '근로';
  const fail = (m: string): never => redirect('/admin/contracts/new?err=' + encodeURIComponent(m));
  // 생년월일을 모르면 (원장님만) 아이디와 처음 비밀번호를 직접 정함. 생년월일은 직원이 서명 전에 주민등록번호를 적으면 채워짐
  const noBirth = !mgr && !birth6;
  if (!name || (!noBirth && !/^\d{6}$/.test(birth6))) fail(mgr ? '이름과 생년월일 6자리를 적어 주세요.' : '이름을 적어 주세요. 생년월일은 6자리로 적거나, 모르면 비워 두세요.');
  const loginId = str(fd, 'loginId', 20).normalize('NFC').replace(/\s/g, '') || name.normalize('NFC').replace(/\s/g, '');
  const firstPw = String(fd.get('firstPw') ?? '').trim();
  if (noBirth && !/^[가-힣A-Za-z0-9_-]{2,20}$/.test(loginId)) fail('아이디는 한글·영문·숫자 2~20자로 정해 주세요.');
  if (noBirth && firstPw && (firstPw.length < 4 || firstPw.length > 30)) fail('처음 비밀번호는 4자 이상으로 정해 주세요.');
  const emps = await getEmployees();
  let e = noBirth ? undefined : emps.find((x) => x.name === name && x.birth6 === birth6);
  if (noBirth) {
    const taken = emps.some((x) => x.loginId === loginId) || loginId === (process.env.ADMIN_ID ?? 'admin') || loginId === (await getSettings()).manager?.loginId;
    if (taken) fail(`'${loginId}' 아이디는 이미 쓰고 있어요. 다른 아이디로 정해 주세요.`);
  }
  // 실장님은 이미 있는 정규 직원을 고를 수 없어요 (같은 사람이 있으면 원장님께)
  if (e && !canManage(ss.role, e)) redirect('/admin/contracts/new?err=' + encodeURIComponent('이미 등록된 직원이에요. 원장님께 파트타이머 조교로 표시해 달라고 요청해 주세요.'));
  if (!e) {
    const same = emps.filter((x) => x.birth6 === birth6).length;
    e = { id: crypto.randomUUID().slice(0, 8), loginId: noBirth ? loginId : same ? `${birth6}-${same + 1}` : birth6, name, birth6, type, role,
      joinDate: str(fd, 'joinDate', 10) || undefined, email: isEmail(str(fd, 'email')) ? str(fd, 'email') : undefined,
      pwHash: await bcrypt.hash((noBirth && firstPw) || INITIAL_PASSWORD, 10), mustChange: true, ...(noBirth && firstPw ? { firstPw } : {}), active: true, contracts: [], createdAt: new Date().toISOString(),
      ...(mgr ? { partTime: true } : {}) };
    emps.push(e);
    await saveEmployees(emps);
  }
  redirect(`/admin/contracts/new?emp=${e.id}`);
}

export async function updateSettings(fd: FormData) {
  await requireAdmin();
  const s = await getSettings();
  const adminEmail = str(fd, 'adminEmail');
  if (adminEmail && !isEmail(adminEmail)) redirect('/admin/settings?err=' + encodeURIComponent('이메일 형식이 맞지 않아요.'));
  Object.assign(s, { adminEmail: adminEmail || undefined, rrnDisplay: fd.get('rrnDisplay') === 'masked' ? 'masked' : 'full' });
  const seal = fd.get('seal');
  if (seal instanceof File && seal.size > 0 && ['image/png', 'image/jpeg'].includes(seal.type) && seal.size < 3_000_000) {
    const p = `settings/seal.${seal.type === 'image/png' ? 'png' : 'jpg'}`;
    await writeFile(p, Buffer.from(await seal.arrayBuffer()), seal.type); s.sealFile = p;
  }
  if (fd.get('removeSeal') === '1' && s.sealFile) { await deleteFile(s.sealFile).catch(() => {}); s.sealFile = undefined; }
  await saveSettings(s); revalidatePath('/admin/settings');
  redirect('/admin/settings?ok=1');
}

export async function testMail() {
  await requireAdmin();
  const s = await getSettings();
  try {
    await sendMail({ to: [s.adminEmail ?? ''], subject: '[규장각] 이메일 발송 테스트', text: '규장각 급여 사이트에서 보낸 테스트 메일입니다. 이 메일이 보이면 계약서 이메일 발송이 잘 됩니다.' });
  } catch (e) {
    redirect('/admin/settings?err=' + encodeURIComponent(e instanceof Error ? e.message.slice(0, 200) : '발송 실패'));
  }
  redirect('/admin/settings?ok=mail');
}

/** 실장님 계정 만들기·바꾸기 (원장님만) */
export async function saveManagerAccount(fd: FormData) {
  await requireAdmin();
  const set = await getSettings();
  const back = (q: string) => redirect('/admin/settings?' + q);
  if (fd.get('remove') === '1') { set.manager = undefined; await saveSettings(set); back('ok=mgr-off'); }
  const loginId = str(fd, 'loginId', 20).toLowerCase(), pw = String(fd.get('pw') ?? ''), name = str(fd, 'name', 20);
  const cur = set.manager;
  if (!MANAGER_ID_RE.test(loginId)) back('err=' + encodeURIComponent('실장님 아이디는 영문 소문자로 시작하는 영문·숫자 4~20자로 정해 주세요.'));
  if (loginId === (process.env.ADMIN_ID ?? 'admin')) back('err=' + encodeURIComponent('원장님 아이디와 같은 아이디는 쓸 수 없어요.'));
  if (!cur && !pw) back('err=' + encodeURIComponent('처음 만들 때는 비밀번호를 넣어 주세요.'));
  if (pw && pw.length < 8) back('err=' + encodeURIComponent('비밀번호는 8자 이상으로 해 주세요.'));
  set.manager = {
    loginId, name: name || undefined,
    pwHash: pw ? await bcrypt.hash(pw, 10) : cur!.pwHash,
    mustChange: false,
    active: fd.get('active') === '1',
    updatedAt: new Date().toISOString(),
  };
  await saveSettings(set); revalidatePath('/admin/settings');
  back('ok=mgr');
}
