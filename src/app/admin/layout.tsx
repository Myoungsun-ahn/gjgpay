import { requireAdmin } from '@/lib/auth';
import AdminNav from './AdminNav';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <><AdminNav /><main className="wide">{children}</main></>;
}
