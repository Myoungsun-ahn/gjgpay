import { NextResponse } from 'next/server';
import { getStaff } from '@/lib/auth';
import { canManage, isPartTime } from '@/lib/parttime';
import { getEmployees, saveEmployees } from '@/lib/data';
import { CONTRACT_TEMPLATES, blockingWarnings, initialValues, isTemplate, missingFields, render, toBlocks, type Values } from '@/lib/contractTemplates';
import { renderContractPdf } from '@/lib/contractPdf';
import { getSeal, getSettings } from '@/lib/settings';
import { isEmail } from '@/lib/mail';
import { checkEmailAddress } from '@/lib/emailCheck';
import { mailContract } from '@/lib/contractMail';
import { writeFile } from '@/lib/store';

export const runtime = 'nodejs';
export const maxDuration = 60;

const KIND: Record<string, string> = { regular: '정규직', ratio: '비율제강사', assistant: '시간제조교', consignment: '업무위탁', consignmentFixed: '업무위탁고정' };

/** 양식으로 계약서를 만들고 PDF 저장 + 서명 요청 생성 (+ 직원 이메일로 서명 요청 발송) */
export async function POST(req: Request) {
  const s = await getStaff();
  if (!s) return NextResponse.json({ error: '관리자로 로그인해 주세요.' }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { empId?: string; template?: string; values?: Values; preconditions?: boolean[] } | null;
  const tid = body?.template ?? '';
  if (!body || !isTemplate(tid)) return NextResponse.json({ error: '계약서 종류를 골라 주세요.' }, { status: 400 });
  const tpl = CONTRACT_TEMPLATES[tid];
  const emps = await getEmployees();
  const e = emps.find((x) => x.id === body.empId);
  if (!e || !canManage(s.role, e)) return NextResponse.json({ error: '직원을 골라 주세요.' }, { status: 400 });
  // 실장님은 ③ 시간제 조교 계약서만 만들 수 있어요
  // 파트타이머 조교에게 ④ 업무위탁계약서는 막아요 (파트타이머 조교 목록에서 빼면 쓸 수 있음)
  if ((tid === 'consignment' || tid === 'consignmentFixed') && isPartTime(e)) return NextResponse.json({ error: `${e.name} 님은 파트타이머 조교라서 ④·⑤ 업무위탁계약서를 쓸 수 없어요. ③ 시간제 조교 계약서를 써 주세요. 강사라면 파트타이머 조교 근무 화면에서 '파트타이머 조교 목록에서 빼기'를 먼저 해 주세요.` }, { status: 400 });
  if (s.role === 'manager' && tid !== 'assistant') return NextResponse.json({ error: '실장님 계정은 ③ 시간제 조교 계약서만 만들 수 있어요.' }, { status: 403 });
  const set = await getSettings();
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

  // 입력값: 기본값 위에 관리자가 넣은 값. 성명·생년월일은 직원 정보로 고정.
  const v: Values = initialValues(tid, e, set, today);
  for (const [k, x] of Object.entries(body.values ?? {})) v[k] = String(x ?? '').slice(0, 3000);
  const fixed = initialValues(tid, { name: e.name, birth6: e.birth6 }, set, today);
  v.empName = fixed.empName; v.empBirth = fixed.empBirth; if (e.joinDate) v.joinDate = e.joinDate;

  const miss = missingFields(tid, v);
  if (miss.length) return NextResponse.json({ error: `빈 항목이 있어요: ${miss.join(', ')}` }, { status: 400 });
  if (v.empEmail && !isEmail(v.empEmail)) return NextResponse.json({ error: '직원 이메일 형식이 맞지 않아요.' }, { status: 400 });
  if (v.empEmail) {
    // 없는 도메인·메일을 받지 않는 도메인(Null MX)·예시 주소는 막고, 오타면 고친 주소를 알려 줌. DNS 일시 장애는 막지 않음.
    const c = await checkEmailAddress(v.empEmail);
    if (c.status === 'invalid') return NextResponse.json({ error: `직원 이메일을 확인해 주세요: ${c.message}` }, { status: 400 });
  }
  if (tpl.preconditions?.length && !(body.preconditions?.length === tpl.preconditions.length && body.preconditions.every(Boolean)))
    return NextResponse.json({ error: '업무위탁계약 확인 사항을 모두 체크해야 저장할 수 있어요. 하나라도 아니면 ②나 ③ 근로계약서를 써 주세요.' }, { status: 400 });
  const doc = render(tid, v);
  const block = blockingWarnings(doc.warnings);
  if (block.length) return NextResponse.json({ error: block.join(' ') }, { status: 400 });

  // 직원 정보 저장 (다음 계약서에 자동으로 채워짐)
  e.email = v.empEmail || e.email; e.address = v.empAddress || e.address; e.phone = v.empPhone || e.phone;

  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  const title = `${tpl.title.replace(/\s/g, '')}_${KIND[tid]}_${e.name}_${(v.startDate || v.contractDate || today).replace(/-/g, '')}`;
  const { bytes, sigBox, cctvBox } = await renderContractPdf(toBlocks(doc), { title: `${tpl.title} (${tpl.subtitle})`, docId: id, seal: await getSeal() });
  const file = `sign-${id}-original.pdf`;
  await writeFile(`contracts/${e.id}/${file}`, Buffer.from(bytes), 'application/pdf');
  const r = { id, file, name: `${title}.pdf`, contentType: 'application/pdf', createdAt: new Date().toISOString(), status: 'pending' as const,
    form: { template: tid, title, values: v }, sigBox: sigBox ?? undefined, cctvBox: cctvBox ?? undefined };
  (e.signRequests ??= []).push(r);

  const origin = new URL(req.url).origin;
  let mail: { ok: boolean; error?: string; to?: string[] } | null = null;
  await saveEmployees(emps);
  return NextResponse.json({ ok: true, id, title, signUrl: `${origin}/sign/${id}`, mail, warnings: doc.warnings });
}
