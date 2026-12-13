import 'server-only';
import { readJSON, writeJSON, readFile } from './store';

export type Settings = {
  adminEmail?: string;       // 원장님 보관용 이메일 (서명 완료본을 받음)
  companyAddress?: string;   // 회사 주소 (계약서 서명란)
  workplace?: string;        // 학원 주소 (근무장소 기본값)
  ceo?: string;              // 대표이사 이름
  sealFile?: string;         // 대표이사 서명/직인 이미지 (settings/seal.png|jpg)
  /** 실장님 계정: 알바(조교)만 관리하는 계정. 비밀번호는 해시로만 저장 */
  manager?: ManagerAccount;
};
export type ManagerAccount = { loginId: string; name?: string; pwHash: string; active: boolean; mustChange?: boolean; updatedAt: string };
/** 실장님 아이디 규칙: 영문 소문자로 시작, 영문·숫자 4~20자 (직원 아이디인 생년월일 숫자와 겹치지 않게) */
export const MANAGER_ID_RE = /^[a-z][a-z0-9]{3,19}$/;
const P = 'data/settings.json';
export const getSettings = async () => ({ ceo: '안명선', ...(await readJSON<Settings>(P, {})) });
export const saveSettings = (s: Settings) => writeJSON(P, s);
export async function getSeal() {
  const s = await getSettings();
  if (!s.sealFile) return null;
  const f = await readFile(s.sealFile);
  return f ? { data: new Uint8Array(f.data), type: f.contentType } : null;
}
