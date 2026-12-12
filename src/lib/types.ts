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

export type Payroll = {
  period: string;        // 2026-11
  payDate: string;       // 2026-11-28
  status: 'draft' | 'published';
  slips: Slip[];
  warnings: string[];
  updatedAt: string;
  publishedAt?: string;
};
