import { DEFAULT_SEAL_PNG } from './sealDefault';
import 'server-only';
import { readJSON, writeJSON, readFile } from './store';

export type Settings = {
  adminEmail?: string;       // 원장님 보관용 이메일 (서명 완료본을 받음)
  companyAddress?: string;   // 회사 주소 (계약서 서명란)
  workplace?: string;        // 학원 주소 (근무장소 기본값)
  ceo?: string;              // 대표이사 이름
  sealFile?: string;         // 대표이사 서명/직인 이미지 (settings/seal.png|jpg)
  /** 실장님 계정: 파트타이머 조교만 관리하는 계정. 비밀번호는 해시로만 저장 */
  manager?: ManagerAccount;
  /** 환경변수 실장 계정을 이미 한 번 썼는지 */
  managerSeeded?: boolean;
  /** 환경변수(SEED_EMPLOYEE)로 미리 등록한 직원 아이디. 한 번 등록하면 지워도 다시 생기지 않음 */
  seededEmployees?: string[];
  /** 주민등록번호 표시: 'full' 전체(기본, 원장님 2026-12-18) | 'masked' 뒷자리 가림. 계약서·명세서·관리자 화면에 같이 적용 */
  rrnDisplay?: 'full' | 'masked';
};
export type ManagerAccount = { loginId: string; name?: string; pwHash: string; active: boolean; mustChange?: boolean; updatedAt: string };
/** 실장님 아이디 규칙: 영문 소문자로 시작, 영문·숫자 4~20자 (직원 아이디인 생년월일 숫자와 겹치지 않게) */
export const MANAGER_ID_RE = /^[a-z][a-z0-9]{3,19}$/;
const P = 'data/settings.json';
export async function getSettings(): Promise<Settings> {
  const s: Settings = { ceo: '안명선', ...(await readJSON<Settings>(P, {})) };
  // 처음 한 번: 환경변수로 실장 계정을 미리 만들어 둘 수 있어요 (비밀번호는 해시로만).
  // 한 번이라도 설정에 저장되면 그 뒤로는 설정 값만 써요 (지워도 다시 생기지 않음).
  const id = process.env.MANAGER_ID, hash = process.env.MANAGER_PASSWORD_HASH;
  if (!s.manager && !s.managerSeeded && id && MANAGER_ID_RE.test(id) && hash?.startsWith('$2')) {
    s.manager = { loginId: id, pwHash: hash, active: true, mustChange: false, updatedAt: '' };
    s.managerSeeded = true;
  }
  return s;
}
export const saveSettings = (s: Settings) => writeJSON(P, s);
export async function getSeal() {
  const s = await getSettings();
  const f = s.sealFile ? await readFile(s.sealFile) : null;
  if (f) return { data: new Uint8Array(f.data), type: f.contentType };
  // 따로 올린 이미지가 없으면 대표이사 직인을 써요
  return { data: new Uint8Array(Buffer.from(DEFAULT_SEAL_PNG, 'base64')), type: 'image/png' };
}
