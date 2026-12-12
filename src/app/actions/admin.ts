'use server';
import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { getEmployees, saveEmployees, INITIAL_PASSWORD } from '@/lib/data';
import { deleteFile, writeFile } from '@/lib/store';

const ALLOWED = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/webp'];

export async function resetPassword(fd: FormData) {
  await requireAdmin();
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === fd.get('id'));
  if (!e) return;
  e.pwHash = await bcrypt.hash(INITIAL_PASSWORD, 10); e.mustChange = true;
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
