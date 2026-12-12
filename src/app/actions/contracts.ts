'use server';
import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { requireAdmin } from '@/lib/auth';
import { getEmployees, saveEmployees, INITIAL_PASSWORD } from '@/lib/data';
import { getSettings, saveSettings } from '@/lib/settings';
import { readFile, writeFile, deleteFile } from '@/lib/store';
import { isEmail, sendMail } from '@/lib/mail';
import { mailContract } from '@/lib/contractMail';

const str = (fd: FormData, k: string, max = 300) => String(fd.get(k) ?? '').trim().slice(0, max);

/** 계약서를 이메일로 다시 보냄 (서명 전이면 서명 링크와 함께, 서명 후면 완료본) */
export async function resendContract(fd: FormData) {
  await requireAdmin();
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === fd.get('id'));
  const r = e?.signRequests?.find((x) => x.id === fd.get('req'));
  if (!e || !r || r.status === 'cancelled') return;
  const f = await readFile(`contracts/${e.id}/${r.status === 'signed' ? r.signedFile : r.file}`);
  if (!f) return;
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('x-forwarded-host') ?? h.get('host')}`;
  await mailContract(e, r, f.data, 'resend', { signUrl: `${origin}/sign/${r.id}`, toAdmin: fd.get('admin') === '1' });
  await saveEmployees(emps); revalidatePath('/admin/contracts');
}

export async function updateEmployeeEmail(fd: FormData) {
  await requireAdmin();
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === fd.get('id'));
  const email = str(fd, 'email');
  if (!e || (email && !isEmail(email))) return;
  e.email = email || undefined;
  await saveEmployees(emps); revalidatePath('/admin/contracts'); revalidatePath('/admin/employees');
}

/** 아직 급여대장에 없는 새 직원 계정 만들기 (계약서를 먼저 쓰는 경우) */
export async function addEmployee(fd: FormData) {
  await requireAdmin();
  const name = str(fd, 'name', 30), birth6 = str(fd, 'birth6', 6), role = str(fd, 'role', 30) || '강사';
  const type = fd.get('type') === '사업' ? '사업' : '근로';
  if (!name || !/^\d{6}$/.test(birth6)) redirect('/admin/contracts/new?err=' + encodeURIComponent('이름과 생년월일 6자리를 적어 주세요.'));
  const emps = await getEmployees();
  let e = emps.find((x) => x.name === name && x.birth6 === birth6);
  if (!e) {
    const same = emps.filter((x) => x.birth6 === birth6).length;
    e = { id: crypto.randomUUID().slice(0, 8), loginId: same ? `${birth6}-${same + 1}` : birth6, name, birth6, type, role,
      joinDate: str(fd, 'joinDate', 10) || undefined, email: isEmail(str(fd, 'email')) ? str(fd, 'email') : undefined,
      pwHash: await bcrypt.hash(INITIAL_PASSWORD, 10), mustChange: true, active: true, contracts: [], createdAt: new Date().toISOString() };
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
  Object.assign(s, { adminEmail: adminEmail || undefined, companyAddress: str(fd, 'companyAddress'), workplace: str(fd, 'workplace')});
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
