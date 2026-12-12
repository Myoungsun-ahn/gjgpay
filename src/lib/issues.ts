import type { BizPdfLine } from './parsePdf';
import type { Issue, PayItem, Payroll, Slip } from './types';

const W = (n: number) => n.toLocaleString('ko-KR');
const sum = (xs: PayItem[]) => xs.reduce((a, b) => a + b.amount, 0);
const strip = (s: string) => s.replace(/\s/g, '');
const withTotals = (s: Slip): Slip => { const gross = sum(s.pay), dedTotal = sum(s.ded); return { ...s, gross, dedTotal, net: gross - dedTotal }; };

const OTHER = { key: 'other', label: '다른 이유예요 → 명세서는 그대로 두고 메모만 남겨요' };

/** 3.3% 강사: 원장님 엑셀로 만든 명세서 vs 세무사 사업소득지급대장 */
export function bizIssues(slips: Slip[], lines: BizPdfLine[]): Issue[] {
  const issues: Issue[] = [];
  const byName = new Map<string, BizPdfLine[]>();
  for (const l of lines) byName.set(l.name, [...(byName.get(l.name) ?? []), l]);
  for (const s of slips.filter((x) => x.type === '사업')) {
    const ls = byName.get(s.name);
    byName.delete(s.name);
    if (!ls) {
      issues.push({ id: `biz-missing:${s.employeeKey}`, kind: 'biz-missing', name: s.name, employeeKey: s.employeeKey,
        title: '세무사 사업소득지급대장에 없어요', detail: `엑셀에는 ${W(s.gross)}원 지급으로 되어 있는데 세무사 대장에서 찾지 못했어요. 신고가 빠졌을 수 있어요.`,
        options: [{ key: 'keep', label: '엑셀이 맞아요 → 명세서는 그대로 (세무사에게 신고 추가 요청)' }, OTHER] });
      continue;
    }
    const pGross = ls.reduce((a, l) => a + l.pay, 0), pNet = ls.reduce((a, l) => a + l.net, 0);
    const pTax = ls.reduce((a, l) => a + l.tax, 0), pLocal = ls.reduce((a, l) => a + l.local, 0);
    if (pGross === s.gross && pNet === s.net) continue;
    const diff = pGross - s.gross;
    const pay: PayItem[] = ls.length === s.pay.length ? s.pay.map((p, i) => ({ label: p.label, amount: ls[i].pay })) : ls.map((l, i) => ({ label: i === 0 ? '월 기본급여' : '추가 지급', amount: l.pay }));
    const ded: PayItem[] = [{ label: '소득세 (3%)', amount: pTax }, { label: '지방소득세 (0.3%)', amount: pLocal }];
    issues.push({ id: `biz-diff:${s.employeeKey}`, kind: 'biz-diff', name: s.name, employeeKey: s.employeeKey,
      title: '엑셀과 세무사 사업소득지급대장 금액이 달라요',
      detail: `지급액 엑셀 ${W(s.gross)}원 · 세무사 ${W(pGross)}원 / 실지급액 엑셀 ${W(s.net)}원 · 세무사 ${W(pNet)}원`,
      expected: s.gross, actual: pGross, diff, defaultLabel: diff > 0 ? '전월 미신고분' : undefined,
      options: [
        ...(diff > 0 ? [{ key: 'prev', label: `차액 ${W(diff)}원은 전월 미신고분 등 추가 신고분이에요 → 명세서에 별도 항목으로 넣고 세금은 세무사 대장대로`, adds: 'pay' as const }] : []),
        { key: 'pdf', label: '세무사 대장이 맞아요 → 대장 금액으로 명세서를 고쳐요' },
        { key: 'keep', label: '엑셀이 맞아요 → 명세서는 그대로 (세무사 대장 수정 요청 필요)' },
        OTHER,
      ],
      data: { pay, ded, net: pNet } });
  }
  for (const [name, ls] of byName) {
    issues.push({ id: `biz-only:${name}`, kind: 'biz-only', name,
      title: '세무사 대장에만 있고 엑셀에는 없어요', detail: `세무사 사업소득지급대장에 ${W(ls.reduce((a, l) => a + l.pay, 0))}원 지급으로 신고되어 있는데 엑셀 급여대장에는 없어요.`,
      options: [{ key: 'ignore', label: '이번 달 명세서는 필요 없어요 (전월분 신고 등)' }, OTHER] });
  }
  return issues;
}

/** 4대보험 직원: 엑셀 월급여 신고 vs 세무사 급여대장 지급합계 */
export function reportedIssue(s: Slip, reported: number, pdfGross: number): Issue {
  const diff = pdfGross - reported;
  return { id: `reported-diff:${s.employeeKey}`, kind: 'reported-diff', name: s.name, employeeKey: s.employeeKey,
    title: '엑셀 신고 금액과 세무사 급여대장 지급합계가 달라요',
    detail: `엑셀 월급여 신고 ${W(reported)}원 · 세무사 지급합계 ${W(pdfGross)}원 (명세서는 세무사 대장 기준으로 만들었어요)`,
    expected: reported, actual: pdfGross, diff, defaultLabel: diff > 0 ? '전월 미신고분' : undefined,
    options: [
      ...(diff > 0 ? [{ key: 'prev', label: `차액 ${W(diff)}원은 전월 미신고분이에요 → 기본급에서 떼어 별도 항목으로 보여줘요`, adds: 'pay' as const }] : []),
      { key: 'keep', label: '세무사 대장이 맞아요 → 지금 명세서 그대로' },
      OTHER,
    ] };
}

/** Compares each payslip's 실지급액 with the bank transfers. Keeps decisions already made. */
export function reconcileTransfers(pr: Payroll) {
  const old = pr.issues ?? [];
  const keep = old.filter((i) => !i.kind.startsWith('transfer'));
  if (!pr.transfers) { pr.issues = keep; return; }
  const prev = new Map(old.filter((i) => i.kind.startsWith('transfer')).map((i) => [i.id, i]));
  const out: Issue[] = [];
  const names = pr.slips.map((s) => s.name).sort((a, b) => b.length - a.length);
  const got = new Map<string, number>();
  const extra: { t: (typeof pr.transfers)[number]; i: number }[] = [];
  pr.transfers.forEach((t, i) => {
    const txt = strip(t.text);
    const n = names.find((nm) => txt.includes(nm));
    if (n) got.set(n, (got.get(n) ?? 0) + t.amount); else extra.push({ t, i });
  });
  for (const s of pr.slips) {
    const paid = got.get(s.name);
    if (paid === undefined) {
      const id = `transfer-missing:${s.employeeKey}`;
      out.push(prev.get(id) ?? { id, kind: 'transfer-missing', name: s.name, employeeKey: s.employeeKey,
        title: '이체 내역에 없어요', detail: `명세서 실지급액 ${W(s.net)}원인데 이체 파일에서 이 이름을 찾지 못했어요.`, expected: s.net,
        options: [{ key: 'unpaid', label: '아직 안 보냈어요 → 이체 필요로 기록' }, { key: 'paid-other', label: '다른 방법으로 지급했어요 (다른 이름·계좌, 현금 등)' }, OTHER] });
      continue;
    }
    const id = `transfer-diff:${s.employeeKey}`;
    const p = prev.get(id);
    if (paid === s.net) { if (p?.resolvedAt && p.choice === 'prev') out.push(p); continue; }
    const diff = paid - s.net;
    if (p && p.actual === paid && p.expected === s.net) { out.push(p); continue; }
    if (p?.resolvedAt && p.choice !== 'prev') { out.push({ ...p, expected: s.net, actual: paid, diff }); continue; }
    out.push({ id, kind: 'transfer-diff', name: s.name, employeeKey: s.employeeKey,
      title: diff > 0 ? '명세서보다 많이 이체했어요' : '명세서보다 적게 이체했어요',
      detail: `명세서 실지급액 ${W(s.net)}원 · 실제 이체 ${W(paid)}원 (차이 ${diff > 0 ? '+' : ''}${W(diff)}원)`,
      expected: s.net, actual: paid, diff, defaultLabel: diff > 0 ? '전월 미신고분' : '기타 공제',
      options: [
        { key: 'slip', label: `명세서가 맞아요 → 이체가 잘못됐어요 (${diff > 0 ? `${W(diff)}원 돌려받기` : `${W(-diff)}원 추가 이체`} 필요)` },
        diff > 0
          ? { key: 'prev', label: `이체에 전월 미신고분 등 추가분 ${W(diff)}원이 들어 있어요 → 명세서에 별도 지급 항목으로 넣어요`, adds: 'pay' }
          : { key: 'prev', label: `이체에서 뺀 금액 ${W(-diff)}원이 있어요 → 명세서에 공제 항목으로 넣어요`, adds: 'ded' },
        OTHER,
      ] });
  }
  for (const { t, i } of extra) {
    const id = `transfer-extra:${strip(t.text)}:${t.amount}:${i}`;
    out.push(prev.get(id) ?? { id, kind: 'transfer-extra', name: t.text,
      title: '명세서에 없는 사람에게 이체했어요', detail: `이체 내역 "${t.text}" ${W(t.amount)}원과 맞는 명세서를 찾지 못했어요.`, actual: t.amount,
      options: [{ key: 'ignore', label: '급여 이체가 아니에요 (무시)' }, { key: 'missing-slip', label: '명세서가 빠졌어요 → 엑셀에 추가하고 다시 올릴게요' }, OTHER] });
  }
  pr.issues = [...keep, ...out];
}

export const openIssues = (pr: Payroll) => (pr.issues ?? []).filter((i) => !i.resolvedAt);

/** Applies (or undoes, when choice is null) the owner's decision. */
export function resolveIssue(pr: Payroll, id: string, choice: string | null, label?: string, memo?: string) {
  const is = (pr.issues ?? []).find((i) => i.id === id);
  if (!is) throw new Error('이미 정리된 항목이에요. 화면을 새로고침해 주세요.');
  const idx = is.employeeKey ? pr.slips.findIndex((s) => s.employeeKey === is.employeeKey) : -1;
  if (is.before && idx >= 0) pr.slips[idx] = is.before;
  is.before = undefined;
  if (!choice) { is.choice = undefined; is.resolvedAt = undefined; is.label = undefined; is.memo = undefined; reconcileTransfers(pr); return; }
  if (!is.options.some((o) => o.key === choice)) throw new Error('고를 수 없는 선택이에요.');
  const name = (label ?? '').trim() || is.defaultLabel || '추가 항목';
  if (idx >= 0) {
    const s = pr.slips[idx];
    let next: Slip | null = null;
    if (is.kind === 'biz-diff' && choice === 'prev' && is.data) next = { ...s, pay: [...s.pay, { label: name, amount: is.diff! }], ded: is.data.ded! };
    if (is.kind === 'biz-diff' && choice === 'pdf' && is.data) next = { ...s, pay: is.data.pay!, ded: is.data.ded! };
    if (is.kind === 'reported-diff' && choice === 'prev') {
      const pay = s.pay.map((p, i) => (i === 0 ? { ...p, amount: p.amount - is.diff! } : p));
      next = { ...s, pay: [...pay, { label: name, amount: is.diff! }] };
    }
    if (is.kind === 'transfer-diff' && choice === 'prev') {
      next = is.diff! > 0 ? { ...s, pay: [...s.pay, { label: name, amount: is.diff! }] } : { ...s, ded: [...s.ded, { label: name, amount: -is.diff! }] };
    }
    if (next) { is.before = s; pr.slips[idx] = { ...withTotals(next), warnings: s.warnings }; }
  }
  is.choice = choice; is.label = is.options.find((o) => o.key === choice)?.adds ? name : undefined;
  is.memo = (memo ?? '').trim() || undefined; is.resolvedAt = new Date().toISOString();
  reconcileTransfers(pr);
}
