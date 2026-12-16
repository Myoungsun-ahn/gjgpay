'use server';
import { revalidatePath } from 'next/cache';
import { requireEmployee } from '@/lib/auth';
import { getEmployees } from '@/lib/data';
import { getSheet, isPartTime, saveSheet } from '@/lib/parttime';
import { applyEntry, checkEntry, prevPeriod, todayKST, type EntryInput } from '@/lib/timesheet';

export type WorkResult = { ok?: true; error?: string };

/** 파트타이머 조교가 고칠 수 있는 달: 이번 달과 지난달 */
const editablePeriods = () => { const p = todayKST().slice(0, 7); return [p, prevPeriod(p)]; };

async function me() {
  const s = await requireEmployee();
  const emp = (await getEmployees()).find((e) => e.id === s.id && e.active);
  if (!emp || !isPartTime(emp)) throw new Error('근무 기록을 쓸 수 없는 계정이에요.');
  return emp;
}

export async function saveEntry(period: string, x: EntryInput): Promise<WorkResult> {
  try {
    const emp = await me();
    if (!editablePeriods().includes(period)) return { error: '이번 달과 지난달만 입력할 수 있어요.' };
    const err = checkEntry(period, x);
    if (err) return { error: err };
    const sheet = await getSheet(period, emp.id);
    if (sheet.status !== 'draft') return { error: '이미 제출한 달이에요. 고치려면 먼저 제출을 취소해 주세요.' };
    sheet.entries = applyEntry(sheet.entries, x);
    await saveSheet(sheet);
    revalidatePath('/me/work');
    return { ok: true };
  } catch (e) { return { error: e instanceof Error ? e.message : '저장하지 못했어요.' }; }
}

export async function deleteEntry(period: string, id: string): Promise<WorkResult> {
  try {
    const emp = await me();
    const sheet = await getSheet(period, emp.id);
    if (sheet.status !== 'draft') return { error: '이미 제출한 달이에요.' };
    sheet.entries = sheet.entries.filter((e) => e.id !== id);
    await saveSheet(sheet);
    revalidatePath('/me/work');
    return { ok: true };
  } catch (e) { return { error: e instanceof Error ? e.message : '지우지 못했어요.' }; }
}

export async function submitSheet(period: string): Promise<WorkResult> {
  try {
    const emp = await me();
    const sheet = await getSheet(period, emp.id);
    if (sheet.status !== 'draft') return { error: '이미 제출했어요.' };
    if (!sheet.entries.length) return { error: '기록이 없어요.' };
    sheet.status = 'submitted'; sheet.submittedAt = new Date().toISOString(); sheet.returnMemo = undefined;
    await saveSheet(sheet);
    revalidatePath('/me/work');
    return { ok: true };
  } catch (e) { return { error: e instanceof Error ? e.message : '제출하지 못했어요.' }; }
}

export async function withdrawSheet(period: string): Promise<WorkResult> {
  try {
    const emp = await me();
    const sheet = await getSheet(period, emp.id);
    if (sheet.status !== 'submitted') return { error: sheet.status === 'approved' ? '원장님이 이미 확인했어요. 고칠 게 있으면 원장님께 말씀해 주세요.' : '제출하지 않은 달이에요.' };
    sheet.status = 'draft'; sheet.submittedAt = undefined;
    await saveSheet(sheet);
    revalidatePath('/me/work');
    return { ok: true };
  } catch (e) { return { error: e instanceof Error ? e.message : '취소하지 못했어요.' }; }
}

export type DayTime = { start: string; end: string; breakMin: number };

/** 고른 날짜들에 같은 근무 시간을 한 번에 넣는다. 이미 기록이 있는 날은 새 시간으로 바뀐다. */
export async function saveDays(period: string, dates: string[], t: DayTime): Promise<WorkResult> {
  try {
    const emp = await me();
    if (!editablePeriods().includes(period)) return { error: '이번 달과 지난달만 입력할 수 있어요.' };
    const ds = [...new Set(dates)].sort();
    if (!ds.length) return { error: '날짜를 골라 주세요.' };
    if (ds.length > 31) return { error: '날짜가 너무 많아요.' };
    for (const d of ds) { const err = checkEntry(period, { date: d, ...t, task: '조교' }); if (err) return { error: err }; }
    const sheet = await getSheet(period, emp.id);
    if (sheet.status !== 'draft') return { error: '이미 제출한 달이에요. 고치려면 먼저 제출을 취소해 주세요.' };
    let entries = sheet.entries.filter((e) => !ds.includes(e.date));
    for (const d of ds) entries = applyEntry(entries, { date: d, ...t, task: '조교' });
    sheet.entries = entries;
    await saveSheet(sheet);
    revalidatePath('/me/work');
    return { ok: true };
  } catch (e) { return { error: e instanceof Error ? e.message : '저장하지 못했어요.' }; }
}

/** 고른 날짜들의 근무 기록을 지운다 (쉬는 날, 휴일) */
export async function deleteDays(period: string, dates: string[]): Promise<WorkResult> {
  try {
    const emp = await me();
    const sheet = await getSheet(period, emp.id);
    if (sheet.status !== 'draft') return { error: '이미 제출한 달이에요.' };
    sheet.entries = sheet.entries.filter((e) => !dates.includes(e.date));
    await saveSheet(sheet);
    revalidatePath('/me/work');
    return { ok: true };
  } catch (e) { return { error: e instanceof Error ? e.message : '지우지 못했어요.' }; }
}
