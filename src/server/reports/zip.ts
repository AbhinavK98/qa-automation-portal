import { inflateRawSync } from "node:zlib";
import { getRange, headObject } from "../storage/minio.js";
import { HttpError } from "../http/errors.js";

export interface ZipEntry {
  name: string;
  compression: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

const EOCD = 0x06054b50;
const ZIP64_EOCD = 0x06064b50;
const ZIP64_LOCATOR = 0x07064b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

function u16(buf: Buffer, off: number): number {
  return buf.readUInt16LE(off);
}
function u32(buf: Buffer, off: number): number {
  return buf.readUInt32LE(off);
}
function u64(buf: Buffer, off: number): bigint {
  return buf.readBigUInt64LE(off);
}

export async function parseCentralDirectory(objectKey: string): Promise<Map<string, ZipEntry>> {
  const { size } = await headObject(objectKey);
  const tailLen = Math.min(size, 65_536);
  const tail = await getRange(objectKey, size - tailLen, size - 1);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i -= 1) {
    if (u32(tail, i) === EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new HttpError(400, "Invalid payload");

  let cdOffset = u32(tail, eocd + 16);
  let cdSize = u32(tail, eocd + 12);
  let entriesCount = u16(tail, eocd + 10);

  if (cdOffset === 0xffffffff || cdSize === 0xffffffff) {
    let loc = -1;
    for (let i = eocd - 20; i >= 0; i -= 1) {
      if (u32(tail, i) === ZIP64_LOCATOR) {
        loc = i;
        break;
      }
    }
    if (loc < 0) throw new HttpError(400, "Invalid payload");
    const zip64Offset = Number(u64(tail, loc + 8));
    const abs = size - tailLen + zip64Offset;
    const z64 = await getRange(objectKey, abs, abs + 55);
    if (u32(z64, 0) !== ZIP64_EOCD) throw new HttpError(400, "Invalid payload");
    entriesCount = Number(u64(z64, 32));
    cdSize = Number(u64(z64, 40));
    cdOffset = Number(u64(z64, 48));
  }

  const cd = await getRange(objectKey, cdOffset, cdOffset + cdSize - 1);
  const map = new Map<string, ZipEntry>();
  let p = 0;
  for (let n = 0; n < entriesCount && p + 46 <= cd.length; n += 1) {
    if (u32(cd, p) !== CENTRAL) break;
    const compression = u16(cd, p + 10);
    const compressedSize = u32(cd, p + 20);
    const uncompressedSize = u32(cd, p + 24);
    const nameLen = u16(cd, p + 28);
    const extraLen = u16(cd, p + 30);
    const commentLen = u16(cd, p + 32);
    const localHeaderOffset = u32(cd, p + 42);
    const name = cd.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    map.set(name, {
      name,
      compression,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return map;
}

export function reportRoot(entries: Map<string, ZipEntry>): string {
  for (const name of entries.keys()) {
    if (name.endsWith("index.html") && !name.includes("../")) {
      const idx = name.lastIndexOf("index.html");
      return name.slice(0, idx);
    }
  }
  return "";
}

export function safeJoin(root: string, rel: string): string {
  const combined = `${root}${rel}`.replace(/\\/g, "/");
  if (combined.includes("..") || combined.startsWith("/")) {
    throw new HttpError(400, "Path traversal rejected");
  }
  return combined;
}

export async function readZipFile(objectKey: string, entry: ZipEntry): Promise<Buffer> {
  const header = await getRange(objectKey, entry.localHeaderOffset, entry.localHeaderOffset + 29);
  if (u32(header, 0) !== LOCAL) throw new HttpError(400, "Invalid payload");
  const nameLen = u16(header, 26);
  const extraLen = u16(header, 28);
  const dataStart = entry.localHeaderOffset + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.compressedSize - 1;
  const payload = await getRange(objectKey, dataStart, dataEnd);
  if (entry.compression === 0) return payload;
  if (entry.compression === 8) return inflateRawSync(payload);
  throw new HttpError(400, "Invalid payload");
}

export function guessContentType(name: string): string {
  if (name.endsWith(".html")) return "text/html; charset=utf-8";
  if (name.endsWith(".js")) return "application/javascript; charset=utf-8";
  if (name.endsWith(".css")) return "text/css; charset=utf-8";
  if (name.endsWith(".json")) return "application/json; charset=utf-8";
  if (name.endsWith(".svg")) return "image/svg+xml";
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
  return "application/octet-stream";
}

export const REPORT_CSP =
  "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' 'self'; style-src 'unsafe-inline' 'self'; img-src data: blob: 'self'; font-src 'self' data:; connect-src 'self'";
