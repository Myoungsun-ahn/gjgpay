import Link from 'next/link';
import { requireStaffReady } from '@/lib/auth';
import { canManage, isPartTime } from '@/lib/parttime';
import { getEmployees } from '@/lib/data';
import { seedEmployee } from '@/lib/seedEmployee';
import { getSettings } from '@/lib/settings';
import { mailConfigured } from '@/lib/mail';
import { addEmployee } from '@/app/actions/contracts';
import ContractBuilder from './ContractBuilder';

export const dynamic = 'force-dynamic';

export default async function NewContract({ searchParams }: { searchParams: Promise<{ emp?: string; err?: string; name?: string; role?: string }> }) {
  const { role } = await requireStaffReady();
  const isAdmin = role === 'admin';
  const sp = await searchParams;
  if (isAdmin) await seedEmployee();
  const [emps, set] = await Promise.all([getEmployees(), getSettings()]);
  const list = emps.filter((e) => e.active && canManage(role, e)).sort((a, b) => a.name.localeCompare(b.name, 'ko'))
    .map((e) => ({ id: e.id, name: e.name, birth6: e.birth6, loginId: e.loginId, mustChange: !!e.mustChange, firstPw: e.mustChange ? e.firstPw : undefined, role: e.role, type: e.type, partTime: isPartTime(e), joinDate: e.joinDate ?? '', email: e.email ?? '', address: e.address ?? '', phone: e.phone ?? '' }));
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <h1 className="page">새 계약서 만들기</h1>
        <Link className="btn sm ghost" href="/admin/contracts">목록으로</Link>
      </div>
      {!isAdmin && <div className="warn" style={{ marginBottom: 12 }}>실장 계정은 ③ 시간제 조교 계약서만 만들 수 있어요. 계약 전에 범죄경력(성범죄·아동학대) 조회를 꼭 해 주세요.</div>}
      {sp.err && <div className="err" style={{ marginBottom: 12 }}>{sp.err}</div>}
      <ContractBuilder emps={list} initialEmp={sp.emp ?? ''} settings={{ workplace: set.workplace ?? '', companyAddress: set.companyAddress ?? '' }} mailOn={mailConfigured()} only={isAdmin ? undefined : 'assistant'} />
      <details className="card" style={{ maxWidth: 560 }} open={!!sp.name && !sp.emp}>
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{isAdmin ? '목록에 없는 직원 추가 (새로 입사하는 분)' : '새 파트타이머 조교 추가'}</summary>
        <form action={addEmployee} style={{ marginTop: 12 }}>
          <label className="field"><span>이름</span><input name="name" defaultValue={sp.name ?? ''} required /></label>
          <label className="field"><span>생년월일 6자리 (로그인 아이디가 돼요{isAdmin && ', 모르면 비워 두세요'})</span><input name="birth6" inputMode="numeric" pattern="\d{6}" maxLength={6} required={!isAdmin} /></label>
          {isAdmin && <>
            <label className="field"><span>아이디 (생년월일을 모를 때만, 비우면 이름이 아이디가 돼요)</span><input name="loginId" maxLength={20} autoComplete="off" /></label>
            <label className="field"><span>처음 비밀번호 (생년월일을 모를 때만, 비우면 1234567)</span><input name="firstPw" minLength={4} maxLength={30} autoComplete="off" /></label>
            <label className="field"><span>구분</span><select name="type" defaultValue={/학습관/.test(sp.role ?? '') ? '사업' : '근로'}><option value="근로">4대보험 (근로)</option><option value="사업">3.3% (사업)</option></select></label>
            <label className="field"><span>직무</span><input name="role" defaultValue={sp.role ?? '강사'} /></label>
          </>}
          <label className="field"><span>입사일</span><input name="joinDate" type="date" /></label>
          <label className="field"><span>이메일 (선택)</span><input name="email" type="email" /></label>
          <button className="btn">추가하고 계약서 쓰기</button>
          <p className="muted" style={{ fontSize: 13 }}>처음 비밀번호는 따로 정하지 않으면 1234567이고, 첫 로그인 때 바꾸게 돼요.</p>
        </form>
      </details>
    </>
  );
}
