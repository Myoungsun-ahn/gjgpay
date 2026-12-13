import { requireStaff } from '@/lib/auth';
import AdminNav from './AdminNav';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await requireStaff();
  return <><AdminNav role={s.role} /><main className="wide">{children}</main></>;
}
