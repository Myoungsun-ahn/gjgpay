import 'server-only';
import { promises as fs } from 'fs';
import path from 'path';

// Private storage: Vercel Blob (private) in production, local .data folder in development.
const useBlob = !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const LOCAL = path.join(process.cwd(), '.data');

async function streamToBuffer(stream: ReadableStream<Uint8Array>) {
  const chunks: Uint8Array[] = [];
  const reader = stream.getReader();
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); }
  return Buffer.concat(chunks);
}

export async function readFile(p: string): Promise<{ data: Buffer; contentType: string } | null> {
  if (useBlob) {
    const { get } = await import('@vercel/blob');
    const r = await get(p, { access: 'private', useCache: false });
    if (!r || r.statusCode !== 200 || !r.stream) return null;
    return { data: await streamToBuffer(r.stream), contentType: r.blob.contentType ?? 'application/octet-stream' };
  }
  try {
    const data = await fs.readFile(path.join(LOCAL, p));
    const ext = path.extname(p).toLowerCase();
    const contentType = ext === '.pdf' ? 'application/pdf' : ext === '.png' ? 'image/png' : /\.jpe?g$/.test(ext) ? 'image/jpeg' : ext === '.json' ? 'application/json' : 'application/octet-stream';
    return { data, contentType };
  } catch { return null; }
}

export async function writeFile(p: string, body: Buffer | string, contentType: string) {
  if (useBlob) {
    const { put } = await import('@vercel/blob');
    await put(p, body, { access: 'private', contentType, allowOverwrite: true, addRandomSuffix: false });
    return;
  }
  const full = path.join(LOCAL, p);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, body);
}

export async function deleteFile(p: string) {
  if (useBlob) { const { del } = await import('@vercel/blob'); await del(p); return; }
  await fs.rm(path.join(LOCAL, p), { force: true });
}

export async function listFiles(prefix: string): Promise<string[]> {
  if (useBlob) {
    const { list } = await import('@vercel/blob');
    const out: string[] = []; let cursor: string | undefined;
    do { const r = await list({ prefix, cursor }); out.push(...r.blobs.map((b) => b.pathname)); cursor = r.hasMore ? r.cursor : undefined; } while (cursor);
    return out;
  }
  const dir = path.join(LOCAL, prefix);
  try { return (await fs.readdir(dir)).map((f) => path.posix.join(prefix, f)); } catch { return []; }
}

export async function readJSON<T>(p: string, fallback: T): Promise<T> {
  const f = await readFile(p);
  return f ? (JSON.parse(f.data.toString('utf8')) as T) : fallback;
}
export async function writeJSON(p: string, v: unknown) {
  await writeFile(p, JSON.stringify(v, null, 1), 'application/json');
}
