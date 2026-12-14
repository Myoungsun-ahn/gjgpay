import 'server-only';
import { readJSON, writeJSON } from './store';
import { emptyLog, type MailLog } from './mailLog';

// 계약서 이메일 발송 기록은 직원 자료(employees.json)와 따로 둔다.
// 반송 확인이 이메일 상태만 바꾸고 계약서 서명 상태는 건드리지 않게 하려는 것.
const P = 'data/mail-log.json';

export async function getMailLog(): Promise<MailLog> {
  const l = await readJSON<Partial<MailLog>>(P, {});
  return { ...emptyLog(), ...l };
}
export const saveMailLog = (l: MailLog) => writeJSON(P, l);

/** 최신 기록을 다시 읽어 고친 뒤 저장 (동시에 쓰는 경우를 줄이려고 매번 새로 읽음) */
export async function updateMailLog<T>(fn: (l: MailLog) => T | Promise<T>): Promise<T> {
  const l = await getMailLog();
  const r = await fn(l);
  await saveMailLog(l);
  return r;
}
