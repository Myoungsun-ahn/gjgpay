import { getSession, getStaff } from '@/lib/auth';
import { findSignRequest } from '@/lib/sign';
import { readFile } from '@/lib/store';
import { canManage } from '@/lib/parttime';

export const runtime = 'nodejs';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const s0 = await getSession();
  const s = s0?.role === 'manager' ? await getStaff() : s0;
  const found = await findSignRequest(id);
  if (!found || found.req.status === 'cancelled') return new Response('없는 링크예요.', { status: 404 });
  if (!s || (s.role === 'employee' && s.id !== found.emp.id) || (s.role === 'manager' && !canManage(s.role, found.emp))) return new Response('권한이 없어요.', { status: 401 });
  const f = await readFile(`contracts/${found.emp.id}/${found.req.file}`);
  if (!f) return new Response('파일이 없어요.', { status: 404 });
  return new Response(new Uint8Array(f.data), { headers: { 'content-type': found.req.contentType, 'content-disposition': `${new URL(req.url).searchParams.has('dl') ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(found.req.name)}`, 'cache-control': 'private, no-store' } });
}
