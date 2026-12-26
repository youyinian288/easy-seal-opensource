export interface ZipEntryInput {
  name: string;
  data: Uint8Array;
  modifiedAt?: Date;
}

// 预计算 CRC-32 表（IEEE 802.3 多项式 0xedb88320）
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

export function dedupeEntryNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((rawName) => {
    const sanitized = rawName.replace(/[\\/\0]/g, "_").trim();
    const clean = !sanitized || sanitized === "." || sanitized === ".." ? "document.pdf" : sanitized;
    const baseKey = clean.toLowerCase();
    if (!used.has(baseKey)) {
      used.add(baseKey);
      return clean;
    }
    const dot = clean.lastIndexOf(".");
    const stem = dot > 0 ? clean.slice(0, dot) : clean;
    const ext = dot > 0 ? clean.slice(dot) : "";
    let suffix = 2;
    let candidate = `${stem} (${suffix})${ext}`;
    while (used.has(candidate.toLowerCase())) {
      suffix += 1;
      candidate = `${stem} (${suffix})${ext}`;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

interface PreparedZipEntry {
  nameBytes: Uint8Array;
  data: Uint8Array;
  crc: number;
  dosTime: number;
  dosDate: number;
  localHeaderOffset: number;
}

function buildZipLayout(entries: ZipEntryInput[]) {
  if (entries.length > 0xffff) {
    throw new Error("ZIP archive entry count exceeds ZIP32 limit (65535)");
  }
  const encoder = new TextEncoder();
  const uniqueNames = dedupeEntryNames(entries.map((e) => e.name));
  const prepared: PreparedZipEntry[] = [];
  let offset = 0;

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const nameBytes = encoder.encode(uniqueNames[i]);
    if (nameBytes.length > 0xffff) {
      throw new Error("ZIP entry filename exceeds 65535 bytes");
    }
    const { dosTime, dosDate } = toDosTimeDate(entry.modifiedAt ?? new Date());
    prepared.push({
      nameBytes,
      data: entry.data,
      crc: crc32(entry.data),
      dosTime,
      dosDate,
      localHeaderOffset: offset,
    });
    offset += 30 + nameBytes.length + entry.data.length;
  }

  const centralDirectoryStart = offset;
  let centralDirectorySize = 0;
  for (const item of prepared) {
    centralDirectorySize += 46 + item.nameBytes.length;
  }
  if (centralDirectoryStart + centralDirectorySize + 22 > 0xffffffff) {
    throw new Error("ZIP archive size exceeds ZIP32 limit (4 GiB)");
  }
  return { prepared, centralDirectoryStart, centralDirectorySize };
}

function writeLocalHeader(item: PreparedZipEntry): Uint8Array {
  const header = new Uint8Array(30 + item.nameBytes.length);
  const view = new DataView(header.buffer);
  let pos = 0;
  view.setUint32(pos, 0x04034b50, true); pos += 4;
  view.setUint16(pos, 20, true); pos += 2;
  view.setUint16(pos, 0x0800, true); pos += 2;
  view.setUint16(pos, 0, true); pos += 2;
  view.setUint16(pos, item.dosTime, true); pos += 2;
  view.setUint16(pos, item.dosDate, true); pos += 2;
  view.setUint32(pos, item.crc, true); pos += 4;
  view.setUint32(pos, item.data.length, true); pos += 4;
  view.setUint32(pos, item.data.length, true); pos += 4;
  view.setUint16(pos, item.nameBytes.length, true); pos += 2;
  view.setUint16(pos, 0, true); pos += 2;
  header.set(item.nameBytes, pos);
  return header;
}

function writeCentralDirectoryAndEocd(
  prepared: PreparedZipEntry[],
  centralDirectoryStart: number,
  centralDirectorySize: number,
): Uint8Array {
  const trailer = new Uint8Array(centralDirectorySize + 22);
  const view = new DataView(trailer.buffer);
  let cdPos = 0;

  for (const item of prepared) {
    view.setUint32(cdPos, 0x02014b50, true); cdPos += 4;
    view.setUint16(cdPos, 20, true); cdPos += 2;
    view.setUint16(cdPos, 20, true); cdPos += 2;
    view.setUint16(cdPos, 0x0800, true); cdPos += 2;
    view.setUint16(cdPos, 0, true); cdPos += 2;
    view.setUint16(cdPos, item.dosTime, true); cdPos += 2;
    view.setUint16(cdPos, item.dosDate, true); cdPos += 2;
    view.setUint32(cdPos, item.crc, true); cdPos += 4;
    view.setUint32(cdPos, item.data.length, true); cdPos += 4;
    view.setUint32(cdPos, item.data.length, true); cdPos += 4;
    view.setUint16(cdPos, item.nameBytes.length, true); cdPos += 2;
    view.setUint16(cdPos, 0, true); cdPos += 2;
    view.setUint16(cdPos, 0, true); cdPos += 2;
    view.setUint16(cdPos, 0, true); cdPos += 2;
    view.setUint16(cdPos, 0, true); cdPos += 2;
    view.setUint32(cdPos, 0, true); cdPos += 4;
    view.setUint32(cdPos, item.localHeaderOffset, true); cdPos += 4;
    trailer.set(item.nameBytes, cdPos); cdPos += item.nameBytes.length;
  }

  view.setUint32(cdPos, 0x06054b50, true); cdPos += 4;
  view.setUint16(cdPos, 0, true); cdPos += 2;
  view.setUint16(cdPos, 0, true); cdPos += 2;
  view.setUint16(cdPos, prepared.length, true); cdPos += 2;
  view.setUint16(cdPos, prepared.length, true); cdPos += 2;
  view.setUint32(cdPos, centralDirectorySize, true); cdPos += 4;
  view.setUint32(cdPos, centralDirectoryStart, true); cdPos += 4;
  view.setUint16(cdPos, 0, true);
  return trailer;
}

/**
 * 纯客户端构建标准 PKZIP（STORE 模式 + UTF-8 文件名标记 0x0800），无任何外部依赖。
 */
export function createZipBytes(entries: ZipEntryInput[]): Uint8Array {
  const { prepared, centralDirectoryStart, centralDirectorySize } = buildZipLayout(entries);
  const output = new Uint8Array(centralDirectoryStart + centralDirectorySize + 22);
  for (const item of prepared) {
    const header = writeLocalHeader(item);
    output.set(header, item.localHeaderOffset);
    output.set(item.data, item.localHeaderOffset + header.length);
  }
  output.set(
    writeCentralDirectoryAndEocd(prepared, centralDirectoryStart, centralDirectorySize),
    centralDirectoryStart,
  );
  return output;
}

/**
 * 分段拼接 ZIP Blob，避免在大批量 PDF 打包时额外复制整块连续内存。
 */
export function createZipBlob(entries: ZipEntryInput[]): Blob {
  const { prepared, centralDirectoryStart, centralDirectorySize } = buildZipLayout(entries);
  const parts: BlobPart[] = [];
  for (const item of prepared) {
    parts.push(writeLocalHeader(item) as BlobPart);
    parts.push(item.data as BlobPart);
  }
  parts.push(
    writeCentralDirectoryAndEocd(prepared, centralDirectoryStart, centralDirectorySize) as BlobPart,
  );
  return new Blob(parts, { type: "application/zip" });
}
