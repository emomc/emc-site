import { NextResponse } from "next/server";
import { deleteEditorPlugin, parsePluginId, requirePluginAdmin } from "@/lib/editor-plugin-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const admin = await requirePluginAdmin();
  if (!admin.ok) return NextResponse.json({ message: admin.message }, { status: admin.status });
  const body = (await request.json().catch(() => ({}))) as { id?: unknown };
  const result = await deleteEditorPlugin(parsePluginId(body.id));
  return NextResponse.json({ message: result.message }, { status: result.ok ? 200 : 404 });
}
