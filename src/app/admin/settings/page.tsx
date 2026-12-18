import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { COMPANY } from '@/lib/contract-templates.mjs';
import { mailConfigured } from '@/lib/mail';
import { saveManagerAccount, testMail, updateSettings } from '@/app/actions/contracts';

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
      {sp.ok === 'mgr' && <div className="okmsg" style={{ marginBottom: 12 }}>실장 계정을 저장했어요.</div>}
      {sp.ok === 'mgr-off' && <div className="okmsg" style={{ marginBottom: 12 }}>실장 계정을 지웠어요.</div>}
      {sp.err && <div className="err" style={{ marginBottom: 12 }}>{sp.err}</div>}
      <form action={updateSettings} className="card" style={{ maxWidth: 560 }}>
        <label className="field"><span>원장님 이메일 (서명 완료된 계약서를 보관용으로 받아요)</span><input name="adminEmail" type="email" defaultValue={s.adminEmail ?? ''} placeholder="이메일 주소" /></label>
        <div className="muted sm" style={{ marginBottom: 8 }}>학원 주소 (계약서에 고정): {COMPANY.address}</div>
        <label className="field"><span>주민등록번호 표시 (계약서·급여명세서·관리자 화면)</span>
          <select name="rrnDisplay" defaultValue={s.rrnDisplay ?? 'full'}><option value="full">전체 보이기 (900315-1234567)</option><option value="masked">뒷자리 가리기 (900315-1******)</option></select>
        </label>
        <div className="muted sm" style={{ marginBottom: 8 }}>주민등록번호는 직원이 서명 전에 직접 입력하고, 암호화해서 보관해요. 세무사 양식 엑셀에는 항상 전체 번호가 들어가요. 바꾸면 그 뒤에 만드는 계약서부터 적용돼요.</div>
        <label className="field"><span>대표이사 서명 또는 직인 이미지 (선택, PNG·JPG)</span><input name="seal" type="file" accept="image/png,image/jpeg" /></label>
        {s.sealFile && <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 14, marginBottom: 12 }}><input type="checkbox" name="removeSeal" value="1" /> 등록된 서명 이미지 지우기</label>}
        <p className="muted" style={{ fontSize: 13 }}>{s.sealFile ? '서명 이미지가 등록되어 있어요. 새 계약서 회사 서명 칸에 들어가요.' : '등록하지 않으면 회사 서명 칸에 기본 대표이사 직인이 찍혀요.'}</p>
        <button className="btn">저장</button>
      </form>
      <form action={saveManagerAccount} className="card" style={{ maxWidth: 560 }} id="manager">
        <b>실장 계정 (파트타이머 조교 전용)</b>
        <p className="muted" style={{ fontSize: 13, margin: '4px 0 12px' }}>
          실장님은 이 계정으로 로그인하면 <b>파트타이머 조교</b>만 볼 수 있어요: 파트타이머 조교 추가, ③ 조교 계약서 작성·카톡 서명 링크·서명본 받기, 근무시간 확인, 급여(세전)·계좌 확인, 범죄경력 조회 기록.
          정규 직원·강사, 월별 명세서, 급여 정리, 자료 올리기, 설정은 메뉴도 보이지 않고 주소로 들어와도 막혀요. 파트타이머 조교 급여를 명세서에 넣는 일은 원장님만 해요.
        </p>
        {s.manager && <p style={{ fontSize: 14 }}>{s.manager.active ? <span className="badge ok">사용 중</span> : <span className="badge warn">로그인 막음</span>} 아이디 <b>{s.manager.loginId}</b></p>}
        <label className="field"><span>아이디 (영문 소문자로 시작, 영문·숫자 4~20자)</span><input name="loginId" defaultValue={s.manager?.loginId ?? 'siljang'} autoCapitalize="none" pattern="[a-z][a-z0-9]{3,19}" required /></label>
        <label className="field"><span>이름 (선택)</span><input name="name" defaultValue={s.manager?.name ?? ''} placeholder="예: 김OO 실장" /></label>
        <label className="field"><span>{s.manager ? '비밀번호 초기화 (비워 두면 그대로)' : '비밀번호 (8자 이상)'}</span><input name="pw" type="text" autoComplete="off" minLength={8} required={!s.manager} /></label>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 14, marginBottom: 12 }}><input type="checkbox" name="active" value="1" defaultChecked={s.manager?.active ?? true} /> 로그인 허용 (끄면 바로 로그아웃돼요)</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn">{s.manager ? '저장' : '실장 계정 만들기'}</button>
          {s.manager && <button className="btn ghost" name="remove" value="1" formNoValidate>계정 지우기</button>}
        </div>
      </form>
      <div className="card" style={{ maxWidth: 560 }}>
        <b>이메일 발송</b>
        <p style={{ fontSize: 14 }}>{mailOn ? <span className="badge ok">설정 완료</span> : <span className="badge warn">설정 전</span>} {mailOn ? '양쪽 서명이 끝나면 최종 계약서가 직원과 원장님 이메일로 자동으로 나가요.' : '발송용 메일 계정이 연결되면 자동으로 켜져요.'}</p>
        {mailOn && <form action={testMail}><button className="btn sm ghost" disabled={!s.adminEmail}>원장님 이메일로 테스트 메일 보내기</button></form>}
      </div>
    </>
  );
}
