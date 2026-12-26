import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { findSignRequest } from '@/lib/sign';
import { logout } from '@/app/actions/auth';
import { isTemplate, selfFields } from '@/lib/contractTemplates';
import SignClient from './SignClient';
import InfoForm from './InfoForm';

export const dynamic = 'force-dynamic';

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="wrap">
      <div className="topbar"><img className="logo" src="/logo.png" alt="규장각" /></div>
      {children}
    </main>
  );
}

export default async function SignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = await findSignRequest(id);
  if (!found || found.req.status === 'cancelled') return <Shell><div className="card">이 서명 링크는 없거나 취소되었어요. 원장님께 문의해 주세요.</div></Shell>;
  const s = await getSession();
  if (!s) redirect(`/?next=/sign/${id}`);
  const { emp, req } = found;
  if (s.role === 'admin' || s.role === 'manager') return <Shell><div className="card">관리자로 로그인되어 있어요. 이 링크는 {emp.name} 선생님 본인이 로그인해서 서명하는 화면이에요.<br /><br /><a className="btn sm ghost" href={`/api/sign/${id}/file`} target="_blank">원본 계약서 보기</a></div></Shell>;
  if (s.id !== emp.id) return <Shell><div className="card">본인 계약서가 아니에요. 다른 분 계정으로 로그인되어 있어요.<form action={logout} style={{ marginTop: 12 }}><button className="btn sm">로그아웃하고 다시 로그인</button></form></div></Shell>;
  if (s.mustChange) redirect(`/password?next=/sign/${id}`);
  if (req.status === 'signed') {
    return <Shell><div className="card"><div className="okmsg">서명을 마쳤어요.</div><p>서명된 계약서는 내 화면의 "근로계약서"에 보관돼 있어요.</p><Link className="btn sm" href="/me">내 화면으로</Link></div></Shell>;
  }
  if (req.needsInfo) {
    const fv = req.form?.values ?? {};
    const tid = req.form?.template ?? '';
    const askBank = isTemplate(tid) && selfFields(tid).some((f) => f.key === 'account');
    return <Shell><InfoForm id={id} name={emp.name} hasRrn={!!emp.rrn?.enc} askBank={askBank} initial={{ address: fv.empAddress || emp.address || '', phone: fv.empPhone || emp.phone || '', email: fv.empEmail || emp.email || '', bank: fv.bank || emp.bank || '', account: fv.account || emp.account || '' }} /></Shell>;
  }
  return <Shell><SignClient id={id} name={emp.name} fileName={req.name} contentType={req.contentType} /></Shell>;
}
