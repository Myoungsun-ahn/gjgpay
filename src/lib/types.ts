export type EmpType = '근로' | '사업';

export type Employee = {
  id: string;            // stable id
  loginId: string;       // 생년월일 6자리 (+ -2 suffix if duplicate). 생년월일을 모르고 만든 계정은 원장님이 정한 아이디 (예: 이름)
  name: string;
  birth6: string;        // 모르면 '' → 직원이 서명 전에 주민등록번호를 적으면 채워짐
  type: EmpType;
  role: string;          // 강사 / 상담실 / 파트조교 / 청소 ...
  joinDate?: string;
  email?: string;        // 계약서 받을 이메일
  address?: string;      // 계약서 서명란 주소
  phone?: string;
  pwHash: string;
  mustChange: boolean;
  /** 원장님이 따로 정한 처음 비밀번호 (없으면 INITIAL_PASSWORD). 서명 안내문에 쓰고, 직원이 비밀번호를 바꾸면 지움 */
  firstPw?: string;
  active: boolean;
  contracts: Contract[];
  signRequests?: SignRequest[];
  /** 주민등록번호 (암호화, src/lib/rrn.ts). 직원이 서명 전에 직접 입력 */
  rrn?: { enc: string; at: string };
  /** 시간제 파트타이머 조교: 근무 기록 탭을 보여준다 */
  partTime?: boolean;
  /** 계약서가 없을 때 원장님이 직접 넣은 시급 */
  hourlyWage?: number;
  /** 급여 받을 계좌 (파트타이머 조교: 실장님·원장님이 입력) */
  bank?: string;
  account?: string;
  /** 범죄경력 조회한 날 (YYYY-MM-DD). 학원 종사자는 채용 전 조회가 의무 */
  checks?: { sexOffense?: string; childAbuse?: string };
  /** 퇴사일 (YYYY-MM-DD). 퇴사하면 로그인만 막고 자료는 보관. 3년 뒤부터 삭제 가능 */
  resignedAt?: string;
  createdAt: string;
};

export type Contract = { file: string; name: string; size: number; uploadedAt: string };

/** 전자 서명 요청: 원장님이 올린 계약서를 직원이 로그인해 확인하고 서명 */
export type SignRequest = {
  id: string;
  file: string;            // 원본 (contracts/<empId>/<file>)
  name: string;            // 원본 파일 이름
  contentType: string;
  createdAt: string;
  status: 'pending' | 'signed' | 'cancelled';
  signedFile?: string;     // 서명된 PDF (contracts 목록에도 들어감)
  signedAt?: string;
  /** 사이트에서 양식으로 만든 계약서 */
  form?: { template: string; title: string; values: Record<string, string> };
  sigBox?: { page: number; x: number; y: number; w: number; h: number };
  /** CCTV 조항 아래 확인 서명 칸 */
  cctvBox?: { page: number; x: number; y: number; w: number; h: number };
  /** 직원이 서명 전에 주소·연락처·이메일을 입력해야 함 (입력하면 계약서 PDF를 다시 만들고 지움) */
  needsInfo?: boolean;
  infoAt?: string;
  mails?: { at: string; to: string[]; kind: 'request' | 'signed' | 'resend'; error?: string }[];
  /** 서명 뒤 팝업에서 받은 CCTV 운영 안내 확인 */
  cctv?: { ack?: boolean; agree?: boolean; at: string; ip: string };
  audit?: { signerName: string; loginId: string; ip: string; userAgent: string; originalSha256: string; signedSha256: string };
};

export type PayItem = { label: string; amount: number; note?: string };

export type Slip = {
  employeeKey: string;   // name|birth6
  name: string;
  birth6: string;
  type: EmpType;
  role: string;
  joinDate?: string;
  pay: PayItem[];
  ded: PayItem[];
  gross: number;
  dedTotal: number;
  net: number;
  warnings: string[];
  /** 'parttime' = 파트타이머 조교 근무 기록에서 만든 명세서 (자료를 다시 올려도 유지) */
  source?: 'parttime';
};

export type IssueKind = 'biz-diff' | 'biz-missing' | 'biz-only' | 'reported-diff' | 'transfer-diff' | 'transfer-missing' | 'transfer-extra';

export type IssueOption = { key: string; label: string; adds?: 'pay' | 'ded' };

/** A difference between sources that the owner must decide on before publishing. */
export type Issue = {
  id: string;
  kind: IssueKind;
  name: string;
  employeeKey?: string;
  title: string;
  detail: string;
  expected?: number;       // what the payslip says
  actual?: number;         // what the other source says
  diff?: number;           // actual - expected
  options: IssueOption[];
  defaultLabel?: string;   // item name when a choice adds a line
  choice?: string;
  label?: string;
  memo?: string;
  resolvedAt?: string;
  before?: Slip;           // slip before the choice changed it (for undo)
  data?: { pay?: PayItem[]; ded?: PayItem[]; net?: number };
};

export type Transfer = { name: string; amount: number; text: string };

export type Payroll = {
  period: string;        // 2026-11
  payDate: string;       // 2026-11-28
  status: 'draft' | 'published';
  slips: Slip[];
  warnings: string[];
  updatedAt: string;
  publishedAt?: string;
  issues?: Issue[];
  transfers?: Transfer[];
  transferFile?: string;
};
