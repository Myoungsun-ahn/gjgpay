import 'server-only';
import { readJSON, writeJSON } from './store';
import type { Employee } from './types';
import { calcPay, daysInMonth, prevPeriod, type Timesheet } from './timesheet';
import { parseSchedule, type ScheduleRow } from './contractTemplates';

const sheetPath = (period: string, empId: string) => `data/timesheets/${period}/${empId}.json`;

export async function getSheet(period: string, empId: string): Promise<Timesheet> {
  const s = await readJSON<Timesheet | null>(sheetPath(period, empId), null);
  return s ?? { empId, period, entries: [], status: 'draft' };
}
export const saveSheet = (s: Timesheet) => writeJSON(sheetPath(s.period, s.empId), { ...s, updatedAt: new Date().toISOString() });

export type WageInfo = {
  wage: number | null;
  source: 'contract' | 'manual' | null;
  contractName?: string;
  contractSigned?: boolean;
  schedule: ScheduleRow[];
};

/** 파트타이머 근로계약서: ③ 시간제 조교, ⑥ 관리형 학습관 (사이트에서 만든 것) */
const PART_TIME_FORMS = ['assistant', 'studyHall'];
const assistantForms = (e: Employee) => (e.signRequests ?? []).filter((r) => r.status !== 'cancelled' && PART_TIME_FORMS.includes(r.form?.template ?? ''));

export const isPartTime = (e: Employee) => e.partTime === true || (e.partTime !== false && assistantForms(e).length > 0);

/** 원장님은 모든 직원, 실장님은 파트타이머 조교만 다룰 수 있어요. */
export const canManage = (role: 'admin' | 'manager' | 'employee' | undefined, e: Employee) => role === 'admin' || (role === 'manager' && isPartTime(e));

/** 범죄경력 조회: 채용 전 + 1년마다 다시 (원장님 규칙) */
export const CHECK_KINDS = [
  { key: 'sexOffense', label: '성범죄 경력' },
  { key: 'childAbuse', label: '아동학대 범죄전력' },
] as const;
export type CheckKey = (typeof CHECK_KINDS)[number]['key'];
/** 범죄경력 조회 동의 요청 카톡 문구 (원장님 문구, 2026-12-13) */
export const CHECK_REQUEST_TEXT = `안녕하세요.

학원에서 근무하시는 분은 성범죄, 아동학대 범죄경력 조회가 필수입니다. 온라인으로 신청 및 확인이 가능하니 동의해 주시면 감사하겠습니다.

https://crims.police.go.kr/

시설기관 아이디: ABE5V9 검증번호: 9931

- 회보서유형 선택: 성범죄경력 및 아동학대 범죄전력조회서(학원)
- 인쇄유형: 시설(기관) 출력

위와 같이 선택하셔야 합니다.

신청을 한 후에, 경찰서에서 발급하고 나서 본인 승인을 한 번 더 해야 합니다.
승인방법은
발급목록 → 본인발급내역 → 확인버튼

PC에서만 가능합니다.

감사합니다.`;

/** 이 시각 전에 등록된 파트타이머 조교는 원장님이 이미 조회를 마쳤어요 (원장님 확인, 2026-12-13). 알림은 새로 등록하는 직원에게만. */
export const CHECK_REQUIRED_FROM = '2026-12-13T08:20:00Z';
export const checkExempt = (e: Employee) => !e.createdAt || e.createdAt < CHECK_REQUIRED_FROM;

export function checkState(e: Employee, today: string) {
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  const exempt = checkExempt(e);
  return CHECK_KINDS.map((k) => {
    const date = e.checks?.[k.key];
    const status: 'missing' | 'expired' | 'ok' = exempt ? 'ok' : !date ? 'missing' : date <= yearAgo ? 'expired' : 'ok';
    return { ...k, date, status };
  });
}

/** 그 달에 적용할 시급: 서명된 조교 계약서 → 서명 기다리는 계약서 → 원장님이 직접 넣은 시급 */
export function wageFor(e: Employee, period: string): WageInfo {
  const start = `${period}-01`, end = `${period}-${String(daysInMonth(period)).padStart(2, '0')}`;
  const forms = assistantForms(e)
    .filter((r) => { const v = r.form!.values; return (!v.startDate || v.startDate <= end) && (!v.endDate || v.endDate >= start); })
    .sort((a, b) => Number(b.status === 'signed') - Number(a.status === 'signed') || b.createdAt.localeCompare(a.createdAt));
  const f = forms[0];
  const wage = f ? Number(String(f.form!.values.hourlyWage ?? '').replace(/[^\d]/g, '')) : 0;
  if (f && wage > 0) return { wage, source: 'contract', contractName: f.form!.title || f.name, contractSigned: f.status === 'signed', schedule: parseSchedule(f.form!.values.schedule) };
  if (e.hourlyWage) return { wage: e.hourlyWage, source: 'manual', schedule: [] };
  return { wage: null, source: null, schedule: [] };
}

/** 지난달 기록까지 읽어 주휴수당을 정확히 계산 */
export async function payFor(e: Employee, period: string, sheet?: Timesheet) {
  const s = sheet ?? await getSheet(period, e.id);
  const w = wageFor(e, period);
  const prev = await getSheet(prevPeriod(period), e.id);
  const calc = calcPay(period, s.entries, w.wage ?? 0, prev.entries);
  return { sheet: s, wage: w, calc };
}
