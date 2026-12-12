import 'server-only';
import { readJSON, writeJSON, readFile } from './store';

export type Settings = {
  adminEmail?: string;       // 원장님 보관용 이메일 (서명 완료본을 받음)
  companyAddress?: string;   // 회사 주소 (계약서 서명란)
  workplace?: string;        // 학원 주소 (근무장소 기본값)
  ceo?: string;              // 대표이사 이름
  sealFile?: string;         // 대표이사 서명/직인 이미지 (settings/seal.png|jpg)
};
const P = 'data/settings.json';
export const getSettings = async () => ({ ceo: '안명선', ...(await readJSON<Settings>(P, {})) });
export const saveSettings = (s: Settings) => writeJSON(P, s);
export async function getSeal() {
  const s = await getSettings();
  if (!s.sealFile) return null;
  const f = await readFile(s.sealFile);
  return f ? { data: new Uint8Array(f.data), type: f.contentType } : null;
}
