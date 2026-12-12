import { getSession } from '@/lib/auth';
import { getEmployees } from '@/lib/data';
import { readFile } from '@/lib/store';

export const runtime = 'nodejs';

export async function GET(req: Request, ctx: { params: Promise<{ emp: string; file: string }> }) {
  const { emp, file } = await ctx.params;
  const s = await getSession();
  if (!s || (s.role === 'employee' && (s.id !== emp || s.mustChange))) return new Response('권한이 없어요.', { status: 401 });
  const e = (await getEmployees()).find((x) => x.id === emp);
  const c = e?.contracts.find((x) => x.file === decodeURIComponent(file));
  if (!e || !c) return new Response('파일이 없어요.', { status: 404 });
  const f = await readFile(`contracts/${e.id}/${c.file}`);
  if (!f) return new Response('파일이 없어요.', { status: 404 });
  return new Response(new Uint8Array(f.data), { headers: { 'content-type': f.contentType, 'content-disposition': `${new URL(req.url).searchParams.has('dl') ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(c.name)}`, 'cache-control': 'private, no-store' } });
}
