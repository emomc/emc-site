import { createHash, randomUUID } from "node:crypto";
import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { dbReady, queryRows, toIso } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth-session";

const maxZipBytes = 300 * 1024 * 1024;

export type EditorChannel = "stable" | "preview";

export type EditorReleaseRecord = {
  id: string;
  version: string;
  channel: EditorChannel;
  notes: string;
  required: boolean;
  published: boolean;
  fileName: string;
  fileSize: number;
  sha256: string;
  createdBy: string;
  createdAt: string;
};

type ReleaseRow = {
  id: string;
  version: string;
  channel: string;
  notes: string | null;
  is_required: number;
  is_published: number;
  file_path: string;
  file_name: string;
  file_size: number | string;
  sha256: string;
  created_by: string;
  created_at: Date | string;
};

let editorSchema: Promise<void> | null = null;

export function editorUpdateRoot() {
  return path.resolve(process.cwd(), ".data", "editor-updates");
}

function ensureEditorSchema() {
  if (!editorSchema) {
    editorSchema = (async () => {
      const db = await dbReady();
      await db.query(`
        CREATE TABLE IF NOT EXISTS editor_releases (
          id CHAR(36) NOT NULL,
          version VARCHAR(40) NOT NULL,
          channel VARCHAR(20) NOT NULL DEFAULT 'stable',
          notes TEXT NULL,
          is_required TINYINT(1) NOT NULL DEFAULT 0,
          is_published TINYINT(1) NOT NULL DEFAULT 1,
          file_path VARCHAR(255) NOT NULL,
          file_name VARCHAR(255) NOT NULL,
          file_size BIGINT UNSIGNED NOT NULL DEFAULT 0,
          sha256 CHAR(64) NOT NULL,
          created_by CHAR(36) NOT NULL,
          created_at DATETIME(3) NOT NULL,
          PRIMARY KEY (id),
          UNIQUE KEY uniq_editor_release_version (version, channel),
          KEY idx_editor_release_latest (channel, is_published, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      await mkdir(editorUpdateRoot(), { recursive: true });
    })().catch((error) => {
      editorSchema = null;
      throw error;
    });
  }
  return editorSchema;
}

export function resolveEditorFile(storedName: string) {
  const root = editorUpdateRoot();
  const full = path.resolve(root, storedName);
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw new Error("Invalid editor update path");
  }
  return full;
}

export function editorPublicBase() {
  return (process.env.PUBLIC_BASE_URL || "https://www.emomc.cn").replace(/\/$/, "");
}

export function editorDownloadUrl(id: string) {
  return editorPublicBase() + "/api/editor/update/download?id=" + encodeURIComponent(id);
}

export async function requireEditorAdmin() {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, status: 401, message: "请先登录。" };
  if (user.role !== "super") return { ok: false as const, status: 403, message: "只有最高管理员可以发布编辑器更新。" };
  return { ok: true as const, user };
}

function cleanText(value: string, max: number) {
  return value.replace(/\u0000/g, "").replace(/\r\n/g, "\n").trim().slice(0, max);
}

export function parseEditorChannel(value: unknown): EditorChannel {
  return value === "preview" ? "preview" : "stable";
}

function mapRelease(row: ReleaseRow): EditorReleaseRecord {
  return {
    id: row.id,
    version: row.version,
    channel: row.channel === "preview" ? "preview" : "stable",
    notes: row.notes || "",
    required: Number(row.is_required) === 1,
    published: Number(row.is_published) === 1,
    fileName: row.file_name,
    fileSize: Number(row.file_size),
    sha256: row.sha256,
    createdBy: row.created_by,
    createdAt: toIso(row.created_at),
  };
}

function safeFileName(name: string) {
  const base = path.basename(name).replace(/[^\w.\-\u4e00-\u9fa5]+/g, "_").slice(0, 120);
  return base.toLowerCase().endsWith(".zip") ? base : (base || "update") + ".zip";
}

function isZip(data: Buffer) {
  return data.length > 4 && data[0] === 0x50 && data[1] === 0x4b && (data[2] === 0x03 || data[2] === 0x05 || data[2] === 0x07);
}

export async function listEditorReleases() {
  await ensureEditorSchema();
  const rows = await queryRows<ReleaseRow>(
    `SELECT id, version, channel, notes, is_required, is_published, file_path, file_name, file_size, sha256, created_by, created_at
     FROM editor_releases
     ORDER BY created_at DESC
     LIMIT 200`,
  );
  return rows.map(mapRelease);
}

export async function getPublishedEditorRelease(channel: EditorChannel) {
  await ensureEditorSchema();
  const rows = await queryRows<ReleaseRow>(
    `SELECT id, version, channel, notes, is_required, is_published, file_path, file_name, file_size, sha256, created_by, created_at
     FROM editor_releases
     WHERE channel = ? AND is_published = 1
     ORDER BY created_at DESC
     LIMIT 1`,
    [channel],
  );
  return rows[0] ? mapRelease(rows[0]) : null;
}

export async function readPublishedEditorFile(id: string) {
  await ensureEditorSchema();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = await queryRows<ReleaseRow>(
    `SELECT id, version, channel, notes, is_required, is_published, file_path, file_name, file_size, sha256, created_by, created_at
     FROM editor_releases
     WHERE id = ? AND is_published = 1
     LIMIT 1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  const full = resolveEditorFile(row.file_path);
  try {
    const info = await stat(full);
    if (!info.isFile()) return null;
  } catch {
    return null;
  }
  return { release: mapRelease(row), path: full };
}

export async function publishEditorRelease(input: {
  version: string;
  channel: EditorChannel;
  notes: string;
  required: boolean;
  originalName: string;
  data: Buffer;
  userId: string;
}) {
  await ensureEditorSchema();
  const version = cleanText(input.version, 40);
  const notes = cleanText(input.notes, 8000);
  if (!/^[0-9A-Za-z][0-9A-Za-z._-]{0,39}$/.test(version)) {
    return { ok: false as const, message: "版本号只能包含字母、数字、点、下划线和短横线。" };
  }
  if (!isZip(input.data) || input.data.length > maxZipBytes) {
    return { ok: false as const, message: input.data.length > maxZipBytes ? "更新包不能超过 300MB。" : "请上传 ZIP 更新包。" };
  }

  const existingRows = await queryRows<ReleaseRow>(
    `SELECT id, version, channel, notes, is_required, is_published, file_path, file_name, file_size, sha256, created_by, created_at
     FROM editor_releases WHERE version = ? AND channel = ? LIMIT 1`,
    [version, input.channel],
  );
  const existing = existingRows[0] || null;
  const id = existing?.id || randomUUID();
  const storedName = id + ".zip";
  const finalPath = resolveEditorFile(storedName);
  const tempPath = finalPath + ".uploading";
  const backupPath = finalPath + ".backup";
  const sha256 = createHash("sha256").update(input.data).digest("hex");
  const fileName = safeFileName(input.originalName);
  const createdAt = new Date();

  await mkdir(editorUpdateRoot(), { recursive: true });
  await writeFile(tempPath, input.data);
  let replacedCurrent = false;
  try {
    if (existing) {
      await rm(backupPath, { force: true });
      try {
        await rename(finalPath, backupPath);
        replacedCurrent = true;
      } catch {
        replacedCurrent = false;
      }
    }
    await rename(tempPath, finalPath);
  } catch (error) {
    await rm(tempPath, { force: true });
    if (replacedCurrent) {
      await rename(backupPath, finalPath).catch(() => undefined);
    }
    throw error;
  }

  const db = await dbReady();
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    if (existing) {
      await connection.execute(
        `UPDATE editor_releases
         SET notes = ?, is_required = ?, is_published = 1, file_path = ?, file_name = ?,
             file_size = ?, sha256 = ?, created_by = ?, created_at = ?
         WHERE id = ?`,
        [notes, input.required ? 1 : 0, storedName, fileName, input.data.length, sha256, input.userId, createdAt, id],
      );
    } else {
      await connection.execute(
        `INSERT INTO editor_releases
          (id, version, channel, notes, is_required, is_published, file_path, file_name, file_size, sha256, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
        [id, version, input.channel, notes, input.required ? 1 : 0, storedName, fileName, input.data.length, sha256, input.userId, createdAt],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    await rm(finalPath, { force: true });
    if (replacedCurrent) await rename(backupPath, finalPath).catch(() => undefined);
    throw error;
  } finally {
    connection.release();
  }
  await rm(backupPath, { force: true });
  return {
    ok: true as const,
    replaced: Boolean(existing),
    message: existing ? "编辑器更新版本已替换并重新发布。" : "编辑器更新版本已发布。",
  };
}

export async function toggleEditorRelease(id: string) {
  await ensureEditorSchema();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false as const, message: "更新版本不存在。" };
  const db = await dbReady();
  const [result] = await db.execute("UPDATE editor_releases SET is_published = IF(is_published = 1, 0, 1) WHERE id = ?", [id]);
  const changed = Number((result as { affectedRows?: number }).affectedRows || 0);
  if (!changed) return { ok: false as const, message: "更新版本不存在。" };
  return { ok: true as const, message: "更新发布状态已修改。" };
}

export async function deleteEditorRelease(id: string) {
  await ensureEditorSchema();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false as const, message: "更新版本不存在或已经删除。" };
  const rows = await queryRows<ReleaseRow>(
    `SELECT id, version, channel, notes, is_required, is_published, file_path, file_name, file_size, sha256, created_by, created_at
     FROM editor_releases WHERE id = ? LIMIT 1`,
    [id],
  );
  const row = rows[0];
  if (!row) return { ok: false as const, message: "更新版本不存在或已经删除。" };
  const db = await dbReady();
  const [result] = await db.execute("DELETE FROM editor_releases WHERE id = ?", [id]);
  if (!Number((result as { affectedRows?: number }).affectedRows || 0)) {
    return { ok: false as const, message: "更新版本不存在或已经删除。" };
  }
  await rm(resolveEditorFile(row.file_path), { force: true });
  return { ok: true as const, message: "更新版本 " + row.version + " 已删除。" };
}
