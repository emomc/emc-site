import { NextResponse } from "next/server";
import { queryRows } from "@/lib/db";
import { findAccessToken } from "@/lib/oauth-store";
import { addPluginComment, getPublishedPlugin, listPluginComments, parsePluginId } from "@/lib/editor-plugin-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function json(body: unknown, status = 200, cache = "public, max-age=15, stale-while-revalidate=60") {
  return NextResponse.json(body, { status, headers: { ...cors, "Cache-Control": cache } });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: cors });
}

async function pluginFrom(source: { id?: unknown; plugin_id?: unknown }) {
  const id = parsePluginId(source.id);
  if (id) return getPublishedPlugin(id);
  return null;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const plugin = await pluginFrom({ id: url.searchParams.get("id"), plugin_id: url.searchParams.get("plugin_id") });
  if (!plugin) return json({ ok: false, message: "插件不存在。" }, 404, "no-store");
  const page = await listPluginComments(plugin.plugin_id, Number(url.searchParams.get("page") || 1), Number(url.searchParams.get("per_page") || 20));
  return json({ ok: true, api_version: 1, plugin_id: plugin.plugin_id, ...page });
}

export async function POST(request: Request) {
  let payload: { id?: unknown; content?: unknown } = {};
  try {
    payload = (await request.json()) as { id?: unknown; content?: unknown };
  } catch {
    return json({ ok: false, message: "评论内容无效。" }, 400, "no-store");
  }
  const plugin = await pluginFrom(payload);
  if (!plugin) return json({ ok: false, message: "插件不存在。" }, 404, "no-store");
  const header = request.headers.get("authorization") || "";
  const token = /^Bearer\s+(\S+)/i.exec(header)?.[1] || "";
  const access = token ? await findAccessToken(token) : null;
  if (!access) return json({ ok: false, message: "登录凭证无效或已过期，请重新登录启动器。" }, 401, "no-store");
  const users = await queryRows<{ id: string; name: string }>("SELECT id, name FROM users WHERE id = ? LIMIT 1", [access.userId]);
  if (!users[0]) return json({ ok: false, message: "登录凭证无效或已过期，请重新登录启动器。" }, 401, "no-store");
  const saved = await addPluginComment({ pluginKey: plugin.plugin_id, userId: users[0].id, content: String(payload.content || "") });
  if (!saved.ok) return json({ ok: false, message: saved.message }, saved.status, "no-store");
  return json({ ok: true, api_version: 2, plugin_id: plugin.plugin_id, total: saved.total, comment: saved.comment }, 201, "no-store");
}
