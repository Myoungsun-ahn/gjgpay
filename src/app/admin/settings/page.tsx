import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { mailConfigured } from '@/lib/mail';
import { testMail, updateSettings } from '@/app/actions/contracts';

export const dynamic = 'force-dynamic';

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const s = await getSettings();
  const mailOn = mailConfigured();
  return (
    <>
      <h1 className="page">설정</h1>
      {sp.ok === '1' && <div className="okmsg" style={{ marginBottom: 12 }}>저장했어요.</div>}
      {sp.ok === 'mail' && <div className="okmsg" style={{ marginBottom: 12 }}>테스트 메일을 보냈어요. 메일함을 확인해 주세요.</div>}
      {sp.err && <div className="err" style={{ marginBottom: 12 }}>{sp.err}</div>}
      <form action={updateSettings} className="card" style={{ maxWidth: 560 }}>
        <label className="field"><span>원장님 이메일 (서명 완료된 계약서를 보관용으로 받아요)</span><input name="adminEmail" type="email" defaultValue={s.adminEmail ?? ''} placeholder="이메일 주소" /></label>
        <label className="field"><span>회사 주소 (계약서 서명란)</span><input name="companyAddress" defaultValue={s.companyAddress ?? ''} /></label>
        <label className="field"><span>학원 주소 (근무장소 기본값)</span><input name="workplace" defaultValue={s.workplace ?? ''} /></label>
        <label className="field"><span>대표이사 서명 또는 직인 이미지 (선택, PNG·JPG)</span><input name="seal" type="file" accept="image/png,image/jpeg" /></label>
        {s.sealFile && <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 14, marginBottom: 12 }}><input type="checkbox" name="removeSeal" value="1" /> 등록된 서명 이미지 지우기</label>}
        <p className="muted" style={{ fontSize: 13 }}>{s.sealFile ? '서명 이미지가 등록되어 있어요. 새 계약서 회사 서명 칸에 들어가요.' : '등록하지 않으면 회사 서명 칸에 "전자계약 승인"이라고 찍혀요.'}</p>
        <button className="btn">저장</button>
      </form>
      <div className="card" style={{ maxWidth: 560 }}>
        <b>이메일 발송</b>
        <p style={{ fontSize: 14 }}>{mailOn ? <span className="badge ok">설정 완료</span> : <span className="badge warn">설정 전</span>} {mailOn ? '계약서를 만들거나 서명이 끝나면 이메일이 자동으로 나가요.' : '발송용 메일 계정이 연결되면 자동으로 켜져요.'}</p>
        {mailOn && <form action={testMail}><button className="btn sm ghost" disabled={!s.adminEmail}>원장님 이메일로 테스트 메일 보내기</button></form>}
      </div>
    </>
  );
}
