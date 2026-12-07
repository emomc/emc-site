import { createHash, randomBytes } from "node:crypto";
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ResultSetHeader } from "mysql2";
import { dbReady, queryRows, toIso } from "@/lib/db";
import { requireEditorAdmin } from "@/lib/editor-update-store";
import { readPluginPackage } from "@/lib/editor-plugin-zip";

export const pluginCategories = ["通用工具", "资源管理", "启动器", "服务器工具", "模组工具"] as const;
export const pluginLoaders = ["Forge", "Fabric", "NeoForge", "Quilt", "基岩版 Add-on", "Bukkit", "Spigot", "Paper", "Purpur", "Velocity"] as const;
export const pluginMinecraftVersions = [
  "26.1", "1.21.11", "1.21.8", "1.21.4", "1.21.1", "1.21", "1.20.6", "1.20.4", "1.20.1", "1.20",
  "1.19.4", "1.19.2", "1.18.2", "1.17.1", "1.16.5", "1.15.2", "1.14.4", "1.13.2", "1.12.2",
  "1.11.2", "1.10.2", "1.9.4", "1.8.9", "1.7.10", "1.6.4",
] as const;

const maxPackageBytes = 50 * 1024 * 1024;
const maxIconBytes = 5 * 1024 * 1024;

type PluginRow = {
  id: number | string;
  plugin_id: string;
  name: string;
  version: string;
  summary: string;
  description: string | null;
  author_name: string;
  category: string;
  mc_versions: string;
  loaders: string;
  icon_path: string;
  submitter_id: string;
  submitter_name?: string | null;
  status: string;
  file_path: string;
  file_name: string;
  file_size: number | string;
  sha256: string;
  download_count: number | string;
  total_downloads?: number | string | null;
  created_at: Date | string;
  published_at: Date | string | null;
};

export type PublicPlugin = {
  id: number;
  plugin_id: string;
  name: string;
  version: string;
  summary: string;
  description: string;
  author: string;
  category: string;
  mc_versions: string[];
  loaders: string[];
  icon_url: string;
  downloads: number;
  file_size: number;
  sha256: string;
  download_url: string;
  detail_url: string;
  published_at: string;
};

export type AdminPlugin = PublicPlugin & {
  fileName: string;
  submitterId: string;
};

export type PluginCommentItem = {
  id: number;
  author: string;
  avatar_url: string;
  content_text: string;
  like_count: number;
  created_at: string;
  edited_at: string;
};

type CommentRow = {
  id: number | string;
  author: string | null;
  content_text: string;
  like_count: number | string;
  created_at: Date | string;
  edited_at: Date | string | null;
};

let pluginSchema: Promise<void> | null = null;

export function pluginPackageRoot() {
  return path.resolve(process.cwd(), ".data", "editor-plugins");
}

export function pluginIconRoot() {
  return path.resolve(process.cwd(), ".data", "editor-plugin-icons");
}

function ensurePluginSchema() {
  if (!pluginSchema) {
    pluginSchema = (async () => {
      const db = await dbReady();
      await db.query(`
        CREATE TABLE IF NOT EXISTS editor_plugins (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          plugin_id VARCHAR(120) NOT NULL,
          name VARCHAR(120) NOT NULL,
          version VARCHAR(40) NOT NULL,
          summary VARCHAR(255) NOT NULL DEFAULT '',
          description TEXT NULL,
          author_name VARCHAR(120) NOT NULL DEFAULT '',
          category VARCHAR(40) NOT NULL DEFAULT '通用工具',
          mc_versions TEXT NOT NULL,
          loaders TEXT NOT NULL,
          icon_path VARCHAR(255) NOT NULL DEFAULT '',
          submitter_id CHAR(36) NOT NULL,
          status VARCHAR(20) NOT NULL DEFAULT 'published',
          file_path VARCHAR(255) NOT NULL,
          file_name VARCHAR(255) NOT NULL,
          file_size BIGINT UNSIGNED NOT NULL DEFAULT 0,
          sha256 CHAR(64) NOT NULL,
          download_count INT UNSIGNED NOT NULL DEFAULT 0,
          created_at DATETIME(3) NOT NULL,
          published_at DATETIME(3) NULL,
          PRIMARY KEY (id),
          UNIQUE KEY uniq_editor_plugin_version (plugin_id, version),
          KEY idx_editor_plugin_status (status, published_at),
          KEY idx_editor_plugin_category (category)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      await db.query(`
        CREATE TABLE IF NOT EXISTS editor_plugin_comments (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          plugin_id VARCHAR(120) NOT NULL,
          user_id CHAR(36) NOT NULL,
          content_text TEXT NOT NULL,
          like_count INT UNSIGNED NOT NULL DEFAULT 0,
          created_at DATETIME(3) NOT NULL,
          edited_at DATETIME(3) NULL,
          PRIMARY KEY (id),
          KEY idx_editor_comment_plugin (plugin_id, created_at, id),
          KEY idx_editor_comment_user (user_id, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      await mkdir(pluginPackageRoot(), { recursive: true });
      await mkdir(pluginIconRoot(), { recursive: true });
    })().catch((error) => {
      pluginSchema = null;
      throw error;
    });
  }
  return pluginSchema;
}

export async function requirePluginAdmin() {
  const admin = await requireEditorAdmin();
  if (!admin.ok && admin.status === 403) {
    return { ok: false as const, status: 403, message: "只有最高管理员可以发布编辑器插件。" };
  }
  return admin;
}

export function pluginPublicBase() {
  return (process.env.PUBLIC_BASE_URL || "https://www.emomc.cn").replace(/\/$/, "");
}

export function parsePluginId(value: unknown) {
  const text = String(value ?? "").trim();
  if (!/^\d+$/.test(text)) return 0;
  const id = Number(text);
  return Number.isSafeInteger(id) && id > 0 && id <= 0xffffffff ? id : 0;
}

function csv(values: readonly string[]) {
  return values.join(",");
}

function csvValues(value: string) {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

function cleanText(value: string, max: number) {
  return value.replace(/\u0000/g, "").replace(/\r\n/g, "\n").trim().slice(0, max);
}

function pickAllowed(values: string[], allowed: readonly string[]) {
  const set = new Set(allowed);
  return values.map((item) => item.trim()).filter((item, index, all) => set.has(item) && all.indexOf(item) === index);
}

function safePackageName(name: string) {
  const base = path.basename(name).replace(/[^\w.\-\u4e00-\u9fa5]+/g, "_").slice(0, 120);
  return base.toLowerCase().endsWith(".emcplugin") ? base : (base || "plugin") + ".emcplugin";
}

function imageExtension(data: Buffer) {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "jpg";
  if (data.length >= 8 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) return "png";
  if (data.length >= 6 && (data.toString("ascii", 0, 6) === "GIF87a" || data.toString("ascii", 0, 6) === "GIF89a")) return "gif";
  if (data.length >= 12 && data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP") return "webp";
  return "";
}

function resolveStored(root: string, storedName: string) {
  if (!/^[\w.-]+$/.test(storedName)) throw new Error("Invalid plugin file");
  const full = path.resolve(root, storedName);
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error("Invalid plugin file");
  return full;
}

function numberValue(value: number | string | null | undefined) {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function mapPublic(row: PluginRow): PublicPlugin {
  const id = numberValue(row.id);
  const base = pluginPublicBase();
  const author = row.author_name || row.submitter_name || "";
  return {
    id,
    plugin_id: row.plugin_id,
    name: row.name,
    version: row.version,
    summary: row.summary || "",
    description: row.description || "",
    author,
    category: row.category,
    mc_versions: csvValues(row.mc_versions || ""),
    loaders: csvValues(row.loaders || ""),
    icon_url: row.icon_path ? base + "/api/editor/plugins/icon?id=" + id : "",
    downloads: numberValue(row.total_downloads ?? row.download_count),
    file_size: numberValue(row.file_size),
    sha256: row.sha256,
    download_url: base + "/api/editor/plugins/download?id=" + id,
    detail_url: base + "/plugins/" + id,
    published_at: toIso(row.published_at || row.created_at),
  };
}

const publicSelect = `
  SELECT p.id, p.plugin_id, p.name, p.version, p.summary, p.description, p.author_name, p.category,
         p.mc_versions, p.loaders, p.icon_path, p.submitter_id, p.status, p.file_path, p.file_name,
         p.file_size, p.sha256, p.download_count, p.created_at, p.published_at,
         u.name AS submitter_name, COALESCE(ds.total_downloads, 0) AS total_downloads
  FROM editor_plugins p
  LEFT JOIN users u ON u.id = p.submitter_id
  LEFT JOIN (
    SELECT plugin_id, SUM(download_count) AS total_downloads
    FROM editor_plugins
    WHERE status = 'published'
    GROUP BY plugin_id
  ) ds ON ds.plugin_id = p.plugin_id
`;

export async function listPublicPlugins(input: {
  query?: string;
  category?: string;
  mcVersion?: string;
  loader?: string;
  sort?: string;
} = {}) {
  await ensurePluginSchema();
  const where = [
    "p.status = 'published'",
    `NOT EXISTS (
      SELECT 1 FROM editor_plugins newer
      WHERE newer.plugin_id = p.plugin_id AND newer.status = 'published'
        AND (COALESCE(newer.published_at, newer.created_at) > COALESCE(p.published_at, p.created_at)
          OR (COALESCE(newer.published_at, newer.created_at) = COALESCE(p.published_at, p.created_at) AND newer.id > p.id))
    )`,
  ];
  const params: string[] = [];
  const query = cleanText(input.query || "", 80);
  if (query) {
    where.push("(LOCATE(?, p.name) > 0 OR LOCATE(?, p.plugin_id) > 0 OR LOCATE(?, p.summary) > 0 OR LOCATE(?, p.description) > 0 OR LOCATE(?, p.author_name) > 0)");
    params.push(query, query, query, query, query);
  }
  if (pluginCategories.includes(input.category as (typeof pluginCategories)[number])) {
    where.push("p.category = ?");
    params.push(String(input.category));
  }
  if (pluginMinecraftVersions.includes(input.mcVersion as (typeof pluginMinecraftVersions)[number])) {
    where.push("EXISTS (SELECT 1 FROM editor_plugins vm WHERE vm.plugin_id = p.plugin_id AND vm.status = 'published' AND FIND_IN_SET(?, vm.mc_versions) > 0)");
    params.push(String(input.mcVersion));
  }
  if (pluginLoaders.includes(input.loader as (typeof pluginLoaders)[number])) {
    where.push("EXISTS (SELECT 1 FROM editor_plugins vl WHERE vl.plugin_id = p.plugin_id AND vl.status = 'published' AND FIND_IN_SET(?, vl.loaders) > 0)");
    params.push(String(input.loader));
  }
  const order = input.sort === "downloads"
    ? "total_downloads DESC, p.name ASC"
    : input.sort === "name"
      ? "p.name ASC"
      : "COALESCE(p.published_at, p.created_at) DESC";
  const rows = await queryRows<PluginRow>(publicSelect + " WHERE " + where.join(" AND ") + " ORDER BY " + order + " LIMIT 500", params);
  return rows.map(mapPublic);
}

export async function getPublishedPlugin(id: number) {
  await ensurePluginSchema();
  if (!id) return null;
  const rows = await queryRows<PluginRow>(publicSelect + " WHERE p.id = ? AND p.status = 'published' LIMIT 1", [id]);
  return rows[0] ? mapPublic(rows[0]) : null;
}

export async function listPluginVersions(pluginId: string) {
  await ensurePluginSchema();
  const rows = await queryRows<PluginRow>(
    publicSelect + " WHERE p.plugin_id = ? AND p.status = 'published' ORDER BY COALESCE(p.published_at, p.created_at) DESC, p.id DESC",
    [pluginId],
  );
  return rows.map(mapPublic);
}

export async function listAdminPlugins() {
  await ensurePluginSchema();
  const rows = await queryRows<PluginRow>(
    publicSelect + " ORDER BY COALESCE(p.published_at, p.created_at) DESC, p.id DESC LIMIT 500",
  );
  return rows.map((row) => ({ ...mapPublic(row), fileName: row.file_name, submitterId: row.submitter_id }));
}

async function latestIcon(pluginId: string) {
  const rows = await queryRows<PluginRow>(
    "SELECT icon_path FROM editor_plugins WHERE plugin_id = ? AND icon_path <> '' ORDER BY COALESCE(published_at, created_at) DESC, id DESC LIMIT 1",
    [pluginId],
  );
  return rows[0]?.icon_path || "";
}

export async function publishEditorPlugin(input: {
  packageName: string;
  packageData: Buffer;
  iconData: Buffer | null;
  summary: string;
  description: string;
  author: string;
  category: string;
  mcVersions: string[];
  loaders: string[];
  userId: string;
}) {
  await ensurePluginSchema();
  const extension = path.extname(input.packageName).toLowerCase();
  if (extension !== ".emcplugin") return { ok: false as const, message: "只允许上传 .emcplugin 插件包。" };
  if (input.packageData.length <= 0 || input.packageData.length > maxPackageBytes) {
    return { ok: false as const, message: input.packageData.length > maxPackageBytes ? "插件包不能超过 50 MB。" : "请选择 .emcplugin 插件包。" };
  }
  const parsed = readPluginPackage(input.packageData);
  if (!parsed.ok) return parsed;

  const category = pluginCategories.includes(input.category as (typeof pluginCategories)[number]) ? input.category : "通用工具";
  const mcVersions = pickAllowed(input.mcVersions, pluginMinecraftVersions);
  const loaders = pickAllowed(input.loaders, pluginLoaders);
  if (mcVersions.length === 0) return { ok: false as const, message: "至少选择一个兼容的 MC 版本。" };
  if (loaders.length === 0) return { ok: false as const, message: "至少选择一个模组加载器或运行平台。" };

  let iconExt = "";
  if (input.iconData && input.iconData.length > 0) {
    if (input.iconData.length > maxIconBytes) return { ok: false as const, message: "插件图标不能超过 5 MB。" };
    iconExt = imageExtension(input.iconData);
    if (!iconExt) return { ok: false as const, message: "插件图标只允许 jpg、png、webp 或 gif。" };
  }
  const previousIcon = await latestIcon(parsed.manifest.id);
  if (!previousIcon && !iconExt) return { ok: false as const, message: "首次发布插件必须上传图标。" };

  const existingRows = await queryRows<PluginRow>(
    "SELECT id, file_path, icon_path, download_count FROM editor_plugins WHERE plugin_id = ? AND version = ? LIMIT 1",
    [parsed.manifest.id, parsed.manifest.version],
  );
  const existing = existingRows[0] || null;
  const stamp = randomBytes(12).toString("hex");
  const storedPackage = "plugin-" + stamp + ".emcplugin";
  const storedIcon = iconExt ? "icon-" + stamp + "." + iconExt : previousIcon;
  const summary = cleanText(input.summary || parsed.manifest.description, 255);
  const description = cleanText(input.description || parsed.manifest.description, 8000);
  const author = cleanText(input.author || parsed.manifest.author, 120);
  const now = new Date();
  const sha256 = createHash("sha256").update(input.packageData).digest("hex");
  const fileName = safePackageName(input.packageName);

  await mkdir(pluginPackageRoot(), { recursive: true });
  await mkdir(pluginIconRoot(), { recursive: true });
  await writeFile(resolveStored(pluginPackageRoot(), storedPackage), input.packageData);
  if (iconExt && input.iconData) await writeFile(resolveStored(pluginIconRoot(), storedIcon), input.iconData);

  const db = await dbReady();
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    if (existing) {
      await connection.execute(
        `UPDATE editor_plugins
         SET name = ?, summary = ?, description = ?, author_name = ?, category = ?, mc_versions = ?, loaders = ?,
             icon_path = ?, submitter_id = ?, status = 'published', file_path = ?, file_name = ?, file_size = ?,
             sha256 = ?, published_at = ?
         WHERE id = ?`,
        [
          parsed.manifest.name, summary, description, author, category, csv(mcVersions), csv(loaders),
          storedIcon, input.userId, storedPackage, fileName, input.packageData.length, sha256, now, numberValue(existing.id),
        ],
      );
    } else {
      await connection.execute(
        `INSERT INTO editor_plugins
          (plugin_id, name, version, summary, description, author_name, category, mc_versions, loaders, icon_path,
           submitter_id, status, file_path, file_name, file_size, sha256, download_count, created_at, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?, ?, 0, ?, ?)`,
        [
          parsed.manifest.id, parsed.manifest.name, parsed.manifest.version, summary, description, author, category,
          csv(mcVersions), csv(loaders), storedIcon, input.userId, storedPackage, fileName, input.packageData.length,
          sha256, now, now,
        ],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    await rm(resolveStored(pluginPackageRoot(), storedPackage), { force: true });
    if (iconExt) await rm(resolveStored(pluginIconRoot(), storedIcon), { force: true });
    const duplicate = typeof error === "object" && error !== null && (error as { code?: string }).code === "ER_DUP_ENTRY";
    if (duplicate) return { ok: false as const, message: "相同插件 ID 和版本已经提交过。" };
    throw error;
  } finally {
    connection.release();
  }

  if (existing && existing.file_path && existing.file_path !== storedPackage) {
    await rm(resolveStored(pluginPackageRoot(), existing.file_path), { force: true }).catch(() => undefined);
  }
  if (existing && iconExt && existing.icon_path && existing.icon_path !== storedIcon) {
    const stillUsed = await queryRows<{ id: number }>("SELECT id FROM editor_plugins WHERE icon_path = ? LIMIT 1", [existing.icon_path]);
    if (stillUsed.length === 0) await rm(resolveStored(pluginIconRoot(), existing.icon_path), { force: true }).catch(() => undefined);
  }
  return { ok: true as const, replaced: Boolean(existing), message: existing ? "插件版本已替换并重新发布。" : "插件已发布，并已加入客户端插件市场。" };
}

export async function deleteEditorPlugin(id: number) {
  await ensurePluginSchema();
  if (!id) return { ok: false as const, message: "插件不存在或已经删除。" };
  const rows = await queryRows<PluginRow>("SELECT id, plugin_id, file_path, icon_path, version FROM editor_plugins WHERE id = ? LIMIT 1", [id]);
  const row = rows[0];
  if (!row) return { ok: false as const, message: "插件不存在或已经删除。" };
  const db = await dbReady();
  const [result] = await db.execute<ResultSetHeader>("DELETE FROM editor_plugins WHERE id = ?", [id]);
  if (!result.affectedRows) return { ok: false as const, message: "插件不存在或已经删除。" };
  await rm(resolveStored(pluginPackageRoot(), row.file_path), { force: true }).catch(() => undefined);
  if (row.icon_path) {
    const stillUsed = await queryRows<{ id: number }>("SELECT id FROM editor_plugins WHERE icon_path = ? LIMIT 1", [row.icon_path]);
    if (stillUsed.length === 0) await rm(resolveStored(pluginIconRoot(), row.icon_path), { force: true }).catch(() => undefined);
  }
  const remaining = await queryRows<{ id: number }>("SELECT id FROM editor_plugins WHERE plugin_id = ? LIMIT 1", [row.plugin_id]);
  if (remaining.length === 0) await db.execute("DELETE FROM editor_plugin_comments WHERE plugin_id = ?", [row.plugin_id]);
  return { ok: true as const, message: "插件版本 " + row.version + " 已删除。" };
}

export async function readPublishedPluginFile(id: number) {
  await ensurePluginSchema();
  if (!id) return null;
  const rows = await queryRows<PluginRow>(
    "SELECT id, plugin_id, name, version, file_path, file_name, file_size, sha256, status FROM editor_plugins WHERE id = ? AND status = 'published' LIMIT 1",
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  const full = resolveStored(pluginPackageRoot(), row.file_path);
  try {
    const info = await stat(full);
    if (!info.isFile()) return null;
  } catch {
    return null;
  }
  return { id: numberValue(row.id), fileName: row.file_name, path: full };
}

export async function incrementPluginDownload(id: number) {
  const db = await dbReady();
  await db.execute("UPDATE editor_plugins SET download_count = download_count + 1 WHERE id = ? AND status = 'published'", [id]);
}

export async function readPluginIcon(id: number) {
  await ensurePluginSchema();
  if (!id) return null;
  const rows = await queryRows<PluginRow>("SELECT icon_path FROM editor_plugins WHERE id = ? AND status = 'published' AND icon_path <> '' LIMIT 1", [id]);
  const stored = rows[0]?.icon_path || "";
  if (!stored) return null;
  const full = resolveStored(pluginIconRoot(), stored);
  try {
    const info = await stat(full);
    if (!info.isFile()) return null;
  } catch {
    return null;
  }
  const extension = path.extname(stored).slice(1).toLowerCase();
  const type = extension === "png" ? "image/png" : extension === "gif" ? "image/gif" : extension === "webp" ? "image/webp" : "image/jpeg";
  return { path: full, type };
}

function mapComment(row: CommentRow): PluginCommentItem {
  return {
    id: numberValue(row.id),
    author: row.author || "用户",
    avatar_url: "",
    content_text: row.content_text,
    like_count: numberValue(row.like_count),
    created_at: toIso(row.created_at),
    edited_at: row.edited_at ? toIso(row.edited_at) : "",
  };
}

export async function listPluginComments(pluginKey: string, page: number, perPage: number) {
  await ensurePluginSchema();
  const safePage = Math.max(1, Math.min(10000, page || 1));
  const safePerPage = Math.max(1, Math.min(100, perPage || 20));
  const offset = (safePage - 1) * safePerPage;
  const totals = await queryRows<{ total: number | string }>("SELECT COUNT(*) AS total FROM editor_plugin_comments WHERE plugin_id = ?", [pluginKey]);
  const total = numberValue(totals[0]?.total);
  const pages = Math.max(1, Math.ceil(total / safePerPage));
  const db = await dbReady();
  const [rows] = await db.query(
    `SELECT c.id, c.content_text, c.like_count, c.created_at, c.edited_at, u.name AS author
     FROM editor_plugin_comments c
     LEFT JOIN users u ON u.id = c.user_id
     WHERE c.plugin_id = ?
     ORDER BY c.created_at ASC, c.id ASC
     LIMIT ${safePerPage} OFFSET ${offset}`,
    [pluginKey],
  );
  return { page: safePage, pages, total, comments: (rows as CommentRow[]).map(mapComment) };
}

export async function addPluginComment(input: { pluginKey: string; userId: string; content: string }) {
  await ensurePluginSchema();
  const content = input.content.replace(/\u0000/g, "").replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/[ \t]{2,}/g, " ").trim();
  const length = Array.from(content).length;
  if (length < 2 || length > 500) return { ok: false as const, status: 422, message: "评论内容需要为 2 到 500 个字。" };
  const recent = await queryRows<{ total: number | string }>(
    "SELECT COUNT(*) AS total FROM editor_plugin_comments WHERE user_id = ? AND created_at >= ?",
    [input.userId, new Date(Date.now() - 60_000)],
  );
  if (numberValue(recent[0]?.total) >= 5) return { ok: false as const, status: 429, message: "评论发送过于频繁，请稍后再试。" };
  const db = await dbReady();
  const [result] = await db.execute<ResultSetHeader>(
    "INSERT INTO editor_plugin_comments (plugin_id, user_id, content_text, like_count, created_at) VALUES (?, ?, ?, 0, ?)",
    [input.pluginKey, input.userId, content, new Date()],
  );
  const rows = await queryRows<CommentRow>(
    `SELECT c.id, c.content_text, c.like_count, c.created_at, c.edited_at, u.name AS author
     FROM editor_plugin_comments c LEFT JOIN users u ON u.id = c.user_id WHERE c.id = ? LIMIT 1`,
    [result.insertId],
  );
  const totals = await queryRows<{ total: number | string }>("SELECT COUNT(*) AS total FROM editor_plugin_comments WHERE plugin_id = ?", [input.pluginKey]);
  return { ok: true as const, total: numberValue(totals[0]?.total), comment: rows[0] ? mapComment(rows[0]) : null };
}
