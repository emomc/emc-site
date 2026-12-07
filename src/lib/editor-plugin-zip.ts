import { inflateRawSync } from "node:zlib";

export type PluginManifest = {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  entryAssembly: string;
};

export type PluginPackageResult =
  | { ok: true; manifest: PluginManifest }
  | { ok: false; message: string };

type ZipEntry = {
  name: string;
  method: number;
  flags: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
};

const maxEntries = 4000;
const maxDeclaredBytes = 200 * 1024 * 1024;
const maxManifestBytes = 256 * 1024;

function fail(message: string): PluginPackageResult {
  return { ok: false, message };
}

function findEocd(data: Buffer) {
  const min = Math.max(0, data.length - (22 + 65535));
  for (let offset = data.length - 22; offset >= min; offset -= 1) {
    if (data.readUInt32LE(offset) !== 0x06054b50) continue;
    const commentLength = data.readUInt16LE(offset + 20);
    if (offset + 22 + commentLength === data.length) return offset;
  }
  return -1;
}

function listEntries(data: Buffer): ZipEntry[] | PluginPackageResult {
  if (data.length < 22 || data.readUInt32LE(0) !== 0x04034b50) return fail("插件包无法打开或已经损坏。");
  const eocd = findEocd(data);
  if (eocd < 0) return fail("插件包无法打开或已经损坏。");
  if (data.readUInt16LE(eocd + 4) !== 0 || data.readUInt16LE(eocd + 6) !== 0) {
    return fail("插件包无法打开或已经损坏。");
  }
  const total = data.readUInt16LE(eocd + 10);
  const directorySize = data.readUInt32LE(eocd + 12);
  const directoryOffset = data.readUInt32LE(eocd + 16);
  if (total > maxEntries || directoryOffset === 0xffffffff || directoryOffset + directorySize > data.length) {
    return fail("插件包无法打开或已经损坏。");
  }

  const entries: ZipEntry[] = [];
  let cursor = directoryOffset;
  let declared = 0;
  for (let index = 0; index < total; index += 1) {
    if (cursor + 46 > data.length || data.readUInt32LE(cursor) !== 0x02014b50) return fail("插件包无法打开或已经损坏。");
    const flags = data.readUInt16LE(cursor + 8);
    const method = data.readUInt16LE(cursor + 10);
    const compressedSize = data.readUInt32LE(cursor + 20);
    const uncompressedSize = data.readUInt32LE(cursor + 24);
    const nameLength = data.readUInt16LE(cursor + 28);
    const extraLength = data.readUInt16LE(cursor + 30);
    const commentLength = data.readUInt16LE(cursor + 32);
    const localOffset = data.readUInt32LE(cursor + 42);
    const name = data.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8").replace(/\\/g, "/");
    if (name.includes("\0") || name.split("/").includes("..")) return fail("插件包包含不安全的文件路径。");
    declared += uncompressedSize;
    if (declared > maxDeclaredBytes) return fail("插件包解压后过大。");
    entries.push({ name, method, flags, compressedSize, uncompressedSize, localOffset });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

function readEntry(data: Buffer, entry: ZipEntry, maxOut: number) {
  if (entry.flags & 1) return null;
  if (entry.uncompressedSize > maxOut) return null;
  if (entry.localOffset + 30 > data.length || data.readUInt32LE(entry.localOffset) !== 0x04034b50) return null;
  const nameLength = data.readUInt16LE(entry.localOffset + 26);
  const extraLength = data.readUInt16LE(entry.localOffset + 28);
  const start = entry.localOffset + 30 + nameLength + extraLength;
  const end = start + entry.compressedSize;
  if (end > data.length) return null;
  const compressed = data.subarray(start, end);
  if (entry.method === 0) return Buffer.from(compressed);
  if (entry.method !== 8) return null;
  try {
    const output = inflateRawSync(compressed);
    return output.length > maxOut ? null : output;
  } catch {
    return null;
  }
}

function entryExists(data: Buffer, entries: ZipEntry[], name: string) {
  const wanted = name.toLowerCase();
  const entry = entries.find((item) => item.name.toLowerCase() === wanted && !item.name.endsWith("/"));
  if (!entry || entry.uncompressedSize <= 0 || entry.uncompressedSize > 80 * 1024 * 1024) return false;
  if (entry.localOffset + 30 > data.length || data.readUInt32LE(entry.localOffset) !== 0x04034b50) return false;
  const nameLength = data.readUInt16LE(entry.localOffset + 26);
  const extraLength = data.readUInt16LE(entry.localOffset + 28);
  const end = entry.localOffset + 30 + nameLength + extraLength + entry.compressedSize;
  return end <= data.length && (entry.method === 0 || entry.method === 8) && (entry.flags & 1) === 0;
}

export function readPluginPackage(data: Buffer): PluginPackageResult {
  const listed = listEntries(data);
  if (!Array.isArray(listed)) return listed;
  const manifestEntry = listed.find((entry) => entry.name === "plugin.json");
  if (!manifestEntry) return fail("插件包根目录缺少 plugin.json。");
  const manifestBytes = readEntry(data, manifestEntry, maxManifestBytes);
  if (!manifestBytes) return fail("plugin.json 无法读取。");

  let parsed: unknown;
  try {
    parsed = JSON.parse(manifestBytes.toString("utf8"));
  } catch {
    return fail("plugin.json 格式无效。");
  }
  if (!parsed || typeof parsed !== "object") return fail("plugin.json 格式无效。");
  const source = parsed as Record<string, unknown>;
  const id = String(source.id || "").trim();
  const name = String(source.name || "").replace(/\u0000/g, "").trim();
  const version = String(source.version || "").trim();
  const entryAssembly = String(source.entryAssembly || "").replace(/\\/g, "/").split("/").pop()?.trim() || "";
  if (!/^[A-Za-z0-9._-]{2,80}$/.test(id) || !name || !version || !entryAssembly) {
    return fail("插件清单缺少有效的 id、name、version 或 entryAssembly。");
  }
  if (!/^[0-9A-Za-z][0-9A-Za-z._+-]{0,39}$/.test(version) || entryAssembly === "." || entryAssembly === ".." || entryAssembly.length > 180) {
    return fail("插件清单缺少有效的 id、name、version 或 entryAssembly。");
  }
  if (!entryExists(data, listed, entryAssembly)) return fail("插件包根目录缺少入口程序集。");
  return {
    ok: true,
    manifest: {
      id,
      name: name.slice(0, 120),
      version,
      description: String(source.description || "").replace(/\u0000/g, "").trim().slice(0, 8000),
      author: String(source.author || "").replace(/\u0000/g, "").trim().slice(0, 120),
      entryAssembly,
    },
  };
}
