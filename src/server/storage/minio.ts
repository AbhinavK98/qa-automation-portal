import { mkdir, open, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { cfg, useMemoryDb } from "../config.js";
import { getGoogleAccessToken } from "../firebase/google-auth.js";

const memory = new Map<string, Buffer>();
const LOCAL_ROOT = resolve(process.cwd(), "data/storage");

function useFirebaseStorage(): boolean {
  return !useMemoryDb && Boolean(cfg.FIREBASE_STORAGE_BUCKET);
}

function localPath(key: string): string {
  return join(LOCAL_ROOT, key.replace(/^\/+/, ""));
}

export async function ensureBucket(): Promise<void> {
  if (useMemoryDb || useFirebaseStorage()) return;
  await mkdir(LOCAL_ROOT, { recursive: true });
}

export async function putObject(key: string, body: Buffer, contentType: string): Promise<void> {
  if (useMemoryDb) {
    memory.set(key, body);
    return;
  }
  if (useFirebaseStorage()) {
    const token = await getGoogleAccessToken();
    const url = `https://storage.googleapis.com/upload/storage/v1/b/${encodeURIComponent(cfg.FIREBASE_STORAGE_BUCKET)}/o?uploadType=media&name=${encodeURIComponent(key)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": contentType,
      },
      body: new Uint8Array(body),
    });
    if (!res.ok) throw new Error(`Firebase storage put failed (${res.status})`);
    return;
  }
  const dest = localPath(key);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, body);
}

export async function headObject(key: string): Promise<{ size: number }> {
  if (useMemoryDb || memory.has(key)) {
    const buf = memory.get(key);
    if (!buf) throw new Error("Not found");
    return { size: buf.length };
  }
  if (useFirebaseStorage()) {
    const token = await getGoogleAccessToken();
    const url = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(cfg.FIREBASE_STORAGE_BUCKET)}/o/${encodeURIComponent(key)}`;
    const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
    if (res.status === 404) throw new Error("Not found");
    if (!res.ok) throw new Error(`Firebase storage head failed (${res.status})`);
    const meta = (await res.json()) as { size?: string };
    return { size: Number(meta.size ?? 0) };
  }
  const st = await stat(localPath(key));
  return { size: st.size };
}

export async function getRange(key: string, start: number, end: number): Promise<Buffer> {
  if (useMemoryDb || memory.has(key)) {
    const buf = memory.get(key);
    if (!buf) throw new Error("Not found");
    return buf.subarray(start, end + 1);
  }
  if (useFirebaseStorage()) {
    const token = await getGoogleAccessToken();
    const url = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(cfg.FIREBASE_STORAGE_BUCKET)}/o/${encodeURIComponent(key)}?alt=media`;
    const res = await fetch(url, {
      headers: {
        authorization: `Bearer ${token}`,
        range: `bytes=${start}-${end}`,
      },
    });
    if (!res.ok) throw new Error(`Firebase storage range failed (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }
  const fh = await open(localPath(key), "r");
  try {
    const len = Math.max(0, end - start + 1);
    const buf = Buffer.alloc(len);
    const { bytesRead } = await fh.read(buf, 0, len, start);
    return buf.subarray(0, bytesRead);
  } finally {
    await fh.close();
  }
}

export async function getObject(key: string): Promise<Buffer> {
  if (useMemoryDb || memory.has(key)) {
    const buf = memory.get(key);
    if (!buf) throw new Error("Not found");
    return buf;
  }
  if (!useFirebaseStorage()) {
    return readFile(localPath(key));
  }
  const { size } = await headObject(key);
  if (size === 0) return Buffer.alloc(0);
  return getRange(key, 0, size - 1);
}

export async function presignGet(key: string, _seconds = 120): Promise<string> {
  if (useMemoryDb || !useFirebaseStorage()) {
    return `/api/downloads/memory/${encodeURIComponent(key)}`;
  }
  return `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(cfg.FIREBASE_STORAGE_BUCKET)}/o/${encodeURIComponent(key)}?alt=media`;
}

export function memoryPut(key: string, body: Buffer): void {
  memory.set(key, body);
}

export function artifactKey(projectId: string, runId: string, artifactId: string): string {
  return `artifacts/${projectId}/${runId}/${artifactId}.zip`;
}
