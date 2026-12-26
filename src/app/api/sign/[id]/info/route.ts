import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getEmployees, saveEmployees } from '@/lib/data';
import { findSignRequest } from '@/lib/sign';
import { initialValues, isTemplate, missingFields, render, selfFields, toBlocks, CONTRACT_TEMPLATES } from '@/lib/contractTemplates';
import { renderContractPdf } from '@/lib/contractPdf';
import { getSeal, getSettings } from '@/lib/settings';
import { isEmail } from '@/lib/mail';
import { checkEmailAddress } from '@/lib/emailCheck';
import { writeFile } from '@/lib/store';
import { cleanRrn, decryptRrn, displayRrn, encryptRrn } from '@/lib/rrn';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** 직원이 서명 전에 주소·연락처·이메일·주민등록번호를 입력 → 계약서 PDF를 그 내용으로 다시 만든다 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const s = await getSession();
  const found = await findSignRequest(id);
  if (!found || found.req.status === 'cancelled') return NextResponse.json({ error: '없는 링크예요.' }, { status: 404 });
  const { emp, req: r } = found;
  if (!s || s.role !== 'employee' || s.id !== emp.id || s.mustChange) return NextResponse.json({ error: '본인 계정으로 로그인해 주세요.' }, { status: 401 });
  if (r.status !== 'pending') return NextResponse.json({ error: '이미 서명한 계약서예요.' }, { status: 409 });
  const tid = r.form?.template ?? '';
  if (!r.form || !isTemplate(tid)) return NextResponse.json({ error: '이 계약서는 정보 입력이 필요 없어요.' }, { status: 400 });

  const b = (await req.json().catch(() => null)) as { address?: string; phone?: string; email?: string; rrn?: string; bank?: string; account?: string } | null;
  const address = String(b?.address ?? '').trim().slice(0, 200);
  const phone = String(b?.phone ?? '').trim().slice(0, 30);
  const email = String(b?.email ?? '').trim().slice(0, 200);
  if (!address) return NextResponse.json({ error: '주소를 적어 주세요.' }, { status: 400 });
  if (!/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(phone.replace(/\s/g, ''))) return NextResponse.json({ error: '연락처를 010-1234-5678처럼 적어 주세요.' }, { status: 400 });
  if (!isEmail(email)) return NextResponse.json({ error: '이메일 형식이 맞지 않아요.' }, { status: 400 });
  const c = await checkEmailAddress(email);
  if (c.status === 'invalid') return NextResponse.json({ error: `이메일을 확인해 주세요: ${c.message}` }, { status: 400 });

  // 급여 계좌: 계좌가 들어가는 계약서(⑥)만
  const askBank = selfFields(tid).some((f) => f.key === 'account');
  const bank = String(b?.bank ?? '').trim().slice(0, 20);
  const account = String(b?.account ?? '').replace(/[^\d-]/g, '').slice(0, 30);
  if (askBank && !bank) return NextResponse.json({ error: '급여 받을 은행을 적어 주세요.' }, { status: 400 });
  if (askBank && account.replace(/-/g, '').length < 8) return NextResponse.json({ error: '계좌번호를 확인해 주세요.' }, { status: 400 });

  // 주민등록번호: 새로 적었으면 확인, 안 적었으면 이미 저장된 번호를 씀
  let rrnEnc = emp.rrn?.enc;
  if (String(b?.rrn ?? '').trim()) {
    const d = cleanRrn(String(b?.rrn));
    if (!d) return NextResponse.json({ error: '주민등록번호 13자리를 확인해 주세요.' }, { status: 400 });
    if (emp.birth6 && d.slice(0, 6) !== emp.birth6) return NextResponse.json({ error: `주민등록번호 앞자리가 생년월일(${emp.birth6})과 달라요. 생년월일이 틀렸다면 학원에 알려 주세요.` }, { status: 400 });
    rrnEnc = encryptRrn(d);
  }
  if (!decryptRrn(rrnEnc)) return NextResponse.json({ error: '주민등록번호를 적어 주세요.' }, { status: 400 });

  const set = await getSettings();
  // 생년월일을 모르고 만든 계정: 주민등록번호로 생년월일을 채움
  const birth6 = emp.birth6 || decryptRrn(rrnEnc)!.slice(0, 6);
  const empBirth: Record<string, string> = emp.birth6 ? {} : { empBirth: initialValues(tid, { name: emp.name, birth6 }, set, '').empBirth };
  const v = { ...r.form.values, ...empBirth, empAddress: address, empPhone: phone, empEmail: email, ...(askBank ? { bank, account } : {}) };
  const miss = missingFields(tid, v);
  if (miss.length) return NextResponse.json({ error: `빈 항목이 있어요: ${miss.join(', ')}. 학원에 알려 주세요.` }, { status: 400 });
  // 주민번호는 PDF에만 넣고 계약서 입력값(form.values)에는 저장하지 않음
  const shown = displayRrn({ rrn: { enc: rrnEnc!, at: '' } }, set.rrnDisplay ?? 'full');
  const doc = render(tid, { ...v, ...(shown ? { empRrn: shown } : {}) });
  const tpl = CONTRACT_TEMPLATES[tid];
  const { bytes, sigBox, cctvBox } = await renderContractPdf(toBlocks(doc), { title: `${tpl.title} (${tpl.subtitle})`, docId: r.id, seal: await getSeal() });
  await writeFile(`contracts/${emp.id}/${r.file}`, Buffer.from(bytes), 'application/pdf');

  const emps = await getEmployees();
  const e = emps.find((x) => x.id === emp.id)!;
  const rr = e.signRequests!.find((x) => x.id === r.id)!;
  if (rr.status !== 'pending') return NextResponse.json({ error: '이미 서명한 계약서예요.' }, { status: 409 });
  const at = new Date().toISOString();
  Object.assign(rr, { form: { ...rr.form!, values: v }, needsInfo: false, infoAt: at, sigBox: sigBox ?? undefined, cctvBox: cctvBox ?? undefined });
  e.address = address; e.phone = phone; e.email = email;
  if (!e.birth6) e.birth6 = birth6;
  if (askBank) { e.bank = bank; e.account = account; }
  if (rrnEnc !== e.rrn?.enc) e.rrn = { enc: rrnEnc!, at };
  await saveEmployees(emps);
  return NextResponse.json({ ok: true, suggestion: c.suggestion });
}
