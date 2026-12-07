import { NextResponse } from "next/server";
import { listPublicPlugins, publishEditorPlugin, requirePluginAdmin } from "@/lib/editor-plugin-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: cors });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const plugins = await listPublicPlugins({
    query: url.searchParams.get("q") || "",
    category: url.searchParams.get("category") || "",
    mcVersion: url.searchParams.get("mc_version") || "",
    loader: url.searchParams.get("loader") || "",
    sort: url.searchParams.get("sort") || "latest",
  });
  return NextResponse.json(
    { ok: true, api_version: 1, plugins },
    { headers: { ...cors, "Cache-Control": "public, max-age=30, stale-while-revalidate=120" } },
  );
}

export async function POST(request: Request) {
  const admin = await requirePluginAdmin();
  if (!admin.ok) return NextResponse.json({ message: admin.message }, { status: admin.status });
  try {
    const form = await request.formData();
    const file = form.get("plugin_package");
    const icon = form.get("plugin_icon");
    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json({ message: "请选择 .emcplugin 插件包。" }, { status: 400 });
    }
    const saved = await publishEditorPlugin({
      packageName: file.name || "plugin.emcplugin",
      packageData: Buffer.from(await file.arrayBuffer()),
      iconData: icon instanceof File && icon.size > 0 ? Buffer.from(await icon.arrayBuffer()) : null,
      summary: String(form.get("summary") || ""),
      description: String(form.get("description") || ""),
      author: String(form.get("author") || ""),
      category: String(form.get("category") || ""),
      mcVersions: form.getAll("mc_versions").map(String),
      loaders: form.getAll("loaders").map(String),
      userId: admin.user.id,
    });
    if (!saved.ok) return NextResponse.json({ message: saved.message }, { status: 400 });
    return NextResponse.json({ message: saved.message, replaced: saved.replaced });
  } catch (error) {
    console.error("editor plugin publish failed", error);
    return NextResponse.json({ message: "插件发布失败，请稍后再试。" }, { status: 500 });
  }
}
