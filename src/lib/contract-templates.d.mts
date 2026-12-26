// 타입 선언: 문구 원본은 contract-templates.mjs (다른 스레드가 관리, 문구는 그 파일에서만 고친다)
export type TplField = {
  key: string; label: string; type: 'text' | 'email' | 'date' | 'checkbox' | 'number' | 'select' | 'time' | 'money' | 'percent' | 'schedule';
  required?: boolean; source?: 'employee' | 'settings' | 'self'; help?: string; default?: unknown; options?: string[]; optionLabels?: string[];
  suggestions?: string[]; showIf?: string; min?: number; max?: number;
};
export type TplValues = Record<string, unknown>;
export type RenderedBlock = { p?: string; items?: string[]; start?: number; table?: { head: string[]; rows: string[][] } };
export type RenderedContract = {
  title: string; subtitle: string; preamble: string; intro: string | null;
  articles: { title: string; blocks: RenderedBlock[]; confirm?: { lines: string[] } }[];
  date: string; signers: { role: string; lines: string[] }[]; warnings: string[];
};
export type Template = { id: string; title: string; subtitle: string; partyLabel: string; companyLabel?: string; preconditions?: string[]; fields: TplField[] };
export const CCTV_KEEP_DAYS: number;
export const CCTV_NOTICE: { title: string; rows: [string, string][] };
export const COMPANY: { name: string; ceoTitle: string; ceoName: string; address: string };
export const MIN_WAGE: Record<number, number>;
export const CONTRACT_TEMPLATES: Record<'regular' | 'ratio' | 'assistant' | 'consignment' | 'consignmentFixed' | 'studyHall', Template>;
export const TEMPLATE_ORDER: ('regular' | 'ratio' | 'assistant' | 'consignment' | 'consignmentFixed' | 'studyHall')[];
export const TEMPLATE_LABELS: Record<string, string>;
export function applyDefaults(typeId: string, values: TplValues, opts?: { employee?: { name?: string; birth6?: string; joinDate?: string }; settings?: { companyAddress?: string }; today?: string }): TplValues;
export function fieldsFor(typeId: string): TplField[];
export function scheduleHours(row: { start?: string; end?: string; breakStart?: string; breakEnd?: string }): number;
export function annualLeaveDays(joinDate?: string, onDate?: string): number | null;
export function derive(typeId: string, v: TplValues): Record<string, unknown> & { warnings?: string[]; legalMinLeaveAllowance?: number; weeklyHours?: number };
export function renderContract(typeId: string, values: TplValues, opts?: { blank?: (label: string) => string }): RenderedContract;
export function toMarkdown(doc: RenderedContract, opts?: { headingLevel?: number }): string;
export function missingRequired(typeId: string, values: TplValues): { key: string; label: string }[];
export const TASK_TEXT: string;
