import { NextResponse } from 'next/server';
import { renderContractPdf } from '@/lib/contractPdf';
import { initialValues, render, toBlocks } from '@/lib/contractTemplates';

export const runtime = 'nodejs';

/** 운영 서버에서 계약서 PDF(한글 글꼴 포함)가 만들어지는지 확인 — 가짜 이름으로 만들고 바로 버림 */
export async function GET() {
  try {
    const v = initialValues('regular', { name: '테스트', birth6: '000101' }, { companyAddress: '주소' }, '2027-01-01');
    Object.assign(v, { startDate: '2027-01-01', duty: '강의', startTime: '13:00', endTime: '22:00', breakStart: '17:00', breakEnd: '18:00', baseSalary: '3000000', leaveAllowance: '200000', empAddress: '주소', empPhone: '010', empEmail: 'a@b.c' });
    const { bytes, sigBox } = await renderContractPdf(toBlocks(render('regular', v)), { title: 'health', docId: 'health' });
    return NextResponse.json({ ok: true, bytes: bytes.length, sigBox: !!sigBox });
  } catch (e) { return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 }); }
}
