export type EmpType = '근로' | '사업';

export type Employee = {
  id: string;            // stable id
  loginId: string;       // 생년월일 6자리 (+ -2 suffix if duplicate)
  name: string;
  birth6: string;
  type: EmpType;
  role: string;          // 강사 / 상담실 / 파트강사 / 청소 ...
  joinDate?: string;
  pwHash: string;
  mustChange: boolean;
  active: boolean;
  contracts: Contract[];
  createdAt: string;
};

export type Contract = { file: string; name: string; size: number; uploadedAt: string };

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
