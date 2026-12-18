import { NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { getStaff } from '@/lib/auth';
import { getEmployees } from '@/lib/data';
import { isPartTime, payFor } from '@/lib/parttime';
import { dateLabel, sortEntries, STATUS_LABEL, workMinutes } from '@/lib/timesheet';

export const runtime = 'nodejs';

/** 파트타이머 조교 근무 요약 + 일자별 기록 엑셀 (급여대장에 옮겨 적기용) */
export async function GET(_: Request, ctx: { params: Promise<{ period: string }> }) {
  const s = await getStaff();
  if (!s) return NextResponse.json({ error: '권한이 없어요.' }, { status: 401 });
  const { period } = await ctx.params;
  if (!/^\d{4}-\d{2}$/.test(period)) return NextResponse.json({ error: '귀속월이 맞지 않아요.' }, { status: 400 });
  const emps = (await getEmployees()).filter((e) => e.active && isPartTime(e)).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const sum: (string | number)[][] = [['이름', '생년월일', '상태', '근무일수', '근무시간', '시급', '근무수당', '주휴수당', '지급 합계', '소득세(3%)', '지방소득세(0.3%)', '실지급', '은행', '계좌번호']];
  const detail: (string | number)[][] = [['이름', '일자', '출근', '퇴근', '휴게(분)', '근무시간']];
  for (const e of emps) {
    const { sheet, wage, calc } = await payFor(e, period);
    if (!sheet.entries.length) continue;
    sum.push([e.name, e.birth6, STATUS_LABEL[sheet.status], calc.days, Math.round(calc.minutes / 6) / 10, wage.wage ?? '', calc.basePay, calc.holidayPay, calc.gross, calc.incomeTax, calc.localTax, calc.net, e.bank ?? '', e.account ?? '']);
    for (const x of sortEntries(sheet.entries)) detail.push([e.name, dateLabel(x.date), x.start, x.end, x.breakMin, Math.round(workMinutes(x) / 6) / 10]);
  }
  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.aoa_to_sheet(sum); ws1['!cols'] = [8, 9, 8, 8, 8, 8, 10, 10, 10, 12, 10, 10, 8, 16].map((w) => ({ wch: w + 2 }));
  const ws2 = XLSX.utils.aoa_to_sheet(detail); ws2['!cols'] = [8, 10, 7, 7, 8, 8].map((w) => ({ wch: w + 2 }));
  XLSX.utils.book_append_sheet(wb, ws1, '요약');
  XLSX.utils.book_append_sheet(wb, ws2, '일자별');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  const name = encodeURIComponent(`파트타이머조교_근무_${period}.xlsx`);
  return new NextResponse(new Uint8Array(buf), { headers: {
    'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'content-disposition': `attachment; filename="parttime_${period}.xlsx"; filename*=UTF-8''${name}`,
  } });
}
