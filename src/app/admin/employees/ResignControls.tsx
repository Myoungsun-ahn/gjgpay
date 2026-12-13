import { canDelete, deletableFrom } from '@/lib/data';
import type { Employee } from '@/lib/types';
import { deleteEmployee, resignEmployee, toggleActive, undoResign } from '@/app/actions/admin';
import ConfirmButton from './ConfirmButton';

const dot = (d: string) => d.replace(/-/g, '.');

/** 퇴사 처리 / 퇴사 취소 / (퇴사 3년 뒤) 삭제 */
export default function ResignControls({ e, isAdmin }: { e: Employee; isAdmin: boolean }) {
  const id = <input type="hidden" name="id" value={e.id} />;
  if (e.active) return (
    <form action={resignEmployee} style={{ display: 'inline' }}>{id}
      <ConfirmButton msg={`${e.name} 님을 퇴사 처리할까요? 로그인만 막고 계약서·명세서·근무 기록은 그대로 보관해요.`} className="btn sm ghost">퇴사 처리</ConfirmButton>
    </form>
  );
  if (!e.resignedAt) return (
    <span style={{ display: 'inline-flex', gap: 6 }}>
      <form action={toggleActive} style={{ display: 'inline' }}>{id}<ConfirmButton msg={`${e.name} 님 로그인을 다시 허용할까요?`} className="btn sm ghost">다시 허용</ConfirmButton></form>
      <form action={resignEmployee} style={{ display: 'inline' }}>{id}<ConfirmButton msg={`${e.name} 님을 퇴사 처리할까요? 자료는 보관돼요.`} className="btn sm ghost">퇴사 처리</ConfirmButton></form>
    </span>
  );
  const from = deletableFrom(e.resignedAt);
  const ok = canDelete(e);
  return (
    <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
      <form action={undoResign} style={{ display: 'inline' }}>{id}<ConfirmButton msg={`${e.name} 님 퇴사를 취소하고 로그인을 다시 허용할까요?`} className="btn sm ghost">퇴사 취소</ConfirmButton></form>
      {isAdmin && (ok
        ? <form action={deleteEmployee} style={{ display: 'inline' }}>{id}<ConfirmButton msg={`${e.name} 님 계정과 계약서 파일, 근무 기록을 완전히 지울까요? 되돌릴 수 없어요. (월별 명세서는 남아요)`} className="btn sm danger">삭제</ConfirmButton></form>
        : <button type="button" className="btn sm ghost" disabled title={`근로계약서·임금 서류는 퇴사 후 3년 보관해야 해서 ${dot(from)}부터 지울 수 있어요.`}>삭제 ({dot(from)}부터)</button>)}
    </span>
  );
}

export function ResignBadge({ e }: { e: Employee }) {
  if (e.active) return null;
  return <span className="badge" style={{ marginLeft: 6 }}>{e.resignedAt ? `퇴사 ${dot(e.resignedAt)}` : '로그인 막음'}</span>;
}
