'use server';
import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';
import { requireAdmin, requireStaff } from '@/lib/auth';
import { canManage } from '@/lib/parttime';
import { canDelete, getEmployees, kstToday, saveEmployees, INITIAL_PASSWORD } from '@/lib/data';
import { deleteFile, listFiles, writeFile } from '@/lib/store';

const ALLOWED = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/webp'];

export async function resetPassword(fd: FormData) {
  await requireAdmin();
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === fd.get('id'));
  if (!e) return;
  e.pwHash = await bcrypt.hash(INITIAL_PASSWORD, 10); e.mustChange = true; e.firstPw = undefined;
  await saveEmployees(emps); revalidatePath('/admin/employees');
}

export async function toggleActive(fd: FormData) {
  await requireAdmin();
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === fd.get('id'));
  if (!e) return;
  e.active = !e.active;
  await saveEmployees(emps); revalidatePath('/admin/employees');
}

export async function uploadContract(fd: FormData) {
  await requireAdmin();
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === fd.get('id'));
  const files = fd.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);
  if (!e || files.length === 0) return;
  for (const f of files) {
    if (!ALLOWED.includes(f.type)) continue;
    const ext = (f.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
    const file = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    await writeFile(`contracts/${e.id}/${file}`, Buffer.from(await f.arrayBuffer()), f.type);
    e.contracts.push({ file, name: f.name, size: f.size, uploadedAt: new Date().toISOString() });
  }
  await saveEmployees(emps); revalidatePath('/admin/employees');
}

export async function deleteContract(fd: FormData) {
  await requireAdmin();
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === fd.get('id'));
  const file = String(fd.get('file') ?? '');
  if (!e || !e.contracts.some((c) => c.file === file)) return;
  await deleteFile(`contracts/${e.id}/${file}`);
  e.contracts = e.contracts.filter((c) => c.file !== file);
  await saveEmployees(emps); revalidatePath('/admin/employees');
}

const SIGN_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

/** 계약서를 올리고 직원에게 보낼 서명 링크를 만든다. */
export async function createSignRequest(fd: FormData) {
  await requireAdmin();
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === fd.get('id'));
  const f = fd.get('file');
  if (!e || !(f instanceof File) || f.size === 0 || !SIGN_TYPES.includes(f.type)) return;
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  const ext = f.type === 'application/pdf' ? 'pdf' : f.type === 'image/png' ? 'png' : 'jpg';
  const file = `sign-${id}-original.${ext}`;
  await writeFile(`contracts/${e.id}/${file}`, Buffer.from(await f.arrayBuffer()), f.type);
  (e.signRequests ??= []).push({ id, file, name: f.name, contentType: f.type, createdAt: new Date().toISOString(), status: 'pending' });
  await saveEmployees(emps); revalidatePath('/admin/employees');
}

export async function cancelSignRequest(fd: FormData) {
  const ss = await requireStaff();
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === fd.get('id'));
  const r = e?.signRequests?.find((x) => x.id === fd.get('req'));
  if (!e || !r || r.status !== 'pending' || !canManage(ss.role, e)) return;
  r.status = 'cancelled';
  await deleteFile(`contracts/${e.id}/${r.file}`).catch(() => {});
  await saveEmployees(emps); revalidatePath('/admin/employees');
}

const refresh = () => { revalidatePath('/admin/employees'); revalidatePath('/admin/parttime'); revalidatePath('/admin/contracts'); };

/** 퇴사: 자료는 그대로 두고 로그인만 막아요. 실장님은 파트타이머 조교만 */
export async function resignEmployee(fd: FormData) {
  const ss = await requireStaff();
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === fd.get('id'));
  if (!e || !canManage(ss.role, e)) return;
  const d = String(fd.get('date') ?? '');
  e.active = false;
  e.resignedAt = /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= kstToday() ? d : kstToday();
  await saveEmployees(emps); refresh();
}

/** 퇴사 취소 (다시 입사) */
export async function undoResign(fd: FormData) {
  const ss = await requireStaff();
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === fd.get('id'));
  if (!e || !canManage(ss.role, e)) return;
  e.active = true; e.resignedAt = undefined;
  await saveEmployees(emps); refresh();
}

/** 퇴사 후 3년이 지난 직원 삭제 (원장님만). 계정·계약서 파일·근무 기록을 지우고, 월별 명세서(급여대장)는 그대로 둬요. */
export async function deleteEmployee(fd: FormData) {
  await requireAdmin();
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === fd.get('id'));
  if (!e || !canDelete(e)) return;
  for (const f of await listFiles(`contracts/${e.id}/`).catch(() => [] as string[])) await deleteFile(f).catch(() => {});
  // 근무 기록: data/timesheets/<월>/<id>.json (저장소에 따라 월 폴더가 한 번 더 나올 수 있어 두 단계까지 찾음)
  const top = await listFiles('data/timesheets/').catch(() => [] as string[]);
  const sheets = top.filter((p) => p.endsWith('.json'));
  for (const d of top.filter((p) => !p.endsWith('.json'))) sheets.push(...await listFiles(`${d}/`).catch(() => [] as string[]));
  for (const f of sheets.filter((p) => p.endsWith(`/${e.id}.json`))) await deleteFile(f).catch(() => {});
  await saveEmployees(emps.filter((x) => x.id !== e.id)); refresh();
}
