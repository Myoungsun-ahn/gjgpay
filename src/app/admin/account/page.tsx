import { redirect } from 'next/navigation';
import { requireStaff } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import ManagerPasswordForm from './ManagerPasswordForm';

export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const s = await requireStaff();
  if (s.role !== 'manager') redirect('/admin/settings');
  const m = (await getSettings()).manager;
  return (
    <div style={{ maxWidth: 440 }}>
      <h1 className="page">내 비밀번호</h1>
      <p className="muted">아이디: <b>{m?.loginId}</b></p>
      <ManagerPasswordForm first={!!m?.mustChange} />
    </div>
  );
}
