import { NextResponse } from "next/server";
import { requireEditorAdmin, toggleEditorRelease } from "@/lib/editor-update-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const admin = await requireEditorAdmin();
  if (!admin.ok) return NextResponse.json({ message: admin.message }, { status: admin.status });
  const body = (await request.json().catch(() => ({}))) as { id?: string };
  const result = await toggleEditorRelease(String(body.id || ""));
  return NextResponse.json({ message: result.message }, { status: result.ok ? 200 : 400 });
}
