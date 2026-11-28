import { deflateRawSync } from "node:zlib";

interface FileSpec {
  name: string;
  data: Buffer;
}

function u16(n: number): Buffer {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n);
  return b;
}
function u32(n: number): Buffer {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
}

export function buildZip(files: FileSpec[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name);
    const compressed = deflateRawSync(file.data);
    const local = Buffer.concat([
      u32(0x04034b50),
      u16(20),
      u16(0),
      u16(8),
      u16(0),
      u16(0),
      u32(0),
      u32(compressed.length),
      u32(file.data.length),
      u16(name.length),
      u16(0),
      name,
      compressed,
    ]);
    const central = Buffer.concat([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0),
      u16(8),
      u16(0),
      u16(0),
      u32(0),
      u32(compressed.length),
      u32(file.data.length),
      u16(name.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      name,
    ]);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(files.length),
    u16(files.length),
    u32(cd.length),
    u32(offset),
    u16(0),
  ]);
  return Buffer.concat([...locals, cd, eocd]);
}

export function sampleAllureZip(): Buffer {
  const index = Buffer.from(
    `<!doctype html><html><head><link rel="stylesheet" href="styles.css"><title>Allure</title></head><body><h1>Allure report</h1><p id="status">passed</p><script src="app.js"></script></body></html>`,
  );
  const css = Buffer.from(`body{font-family:sans-serif;background:#111;color:#eee}h1{color:#f0b429}`);
  const js = Buffer.from(`document.getElementById('status').textContent='passed (viewer)';`);
  return buildZip([
    { name: "allure-report/index.html", data: index },
    { name: "allure-report/styles.css", data: css },
    { name: "allure-report/app.js", data: js },
  ]);
}
