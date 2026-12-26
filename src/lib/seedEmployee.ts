import 'server-only';
import bcrypt from 'bcryptjs';
import { getEmployees, saveEmployees } from './data';
import { getSettings, saveSettings } from './settings';

type Seed = { name: string; loginId: string; firstPw: string; type?: '근로' | '사업'; role?: string; joinDate?: string };

/**
 * 원장님 요청으로 새 직원 한 명을 미리 등록해 둘 때 써요. 이름·처음 비밀번호는 저장소에 남기지 않고 환경변수 SEED_EMPLOYEE(JSON)로만 넣어요.
 * 원장님이 '새 계약서 만들기'를 열 때 한 번만 등록하고, 같은 아이디나 이름이 이미 있으면 등록하지 않아요.
 */
export async function seedEmployee() {
  const raw = process.env.SEED_EMPLOYEE;
  if (!raw) return;
  let x: Seed;
  try { x = JSON.parse(raw); } catch { return; }
  const name = String(x?.name ?? '').trim(), loginId = String(x?.loginId ?? '').normalize('NFC'), firstPw = String(x?.firstPw ?? '');
  if (!name || !/^[가-힣A-Za-z0-9_-]{2,20}$/.test(loginId) || firstPw.length < 4) return;
  const set = await getSettings();
  if (set.seededEmployees?.includes(loginId)) return;
  if (loginId === (process.env.ADMIN_ID ?? 'admin') || loginId === set.manager?.loginId) return;
  const emps = await getEmployees();
  if (!emps.some((e) => e.loginId === loginId || e.name === name)) {
    emps.push({ id: crypto.randomUUID().slice(0, 8), loginId, name, birth6: '', type: x.type === '사업' ? '사업' : '근로', role: x.role || '강사', joinDate: x.joinDate,
      pwHash: await bcrypt.hash(firstPw, 10), mustChange: true, firstPw, active: true, contracts: [], createdAt: new Date().toISOString() });
    await saveEmployees(emps);
  }
  await saveSettings({ ...set, seededEmployees: [...(set.seededEmployees ?? []), loginId] });
}
