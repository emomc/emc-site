import { NextResponse } from "next/server";
import { editorDownloadUrl, getPublishedEditorRelease, parseEditorChannel, publishEditorRelease, requireEditorAdmin } from "@/lib/editor-update-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function payload(channel: string) {
  return getPublishedEditorRelease(parseEditorChannel(channel)).then((release) => {
    if (!release) return { ok: true, update: null };
    return {
      ok: true,
      update: {
        id: release.id,
        version: release.version,
        channel: release.channel,
        notes: release.notes,
        required: release.required,
        sha256: release.sha256,
        file_size: release.fileSize,
        download_url: editorDownloadUrl(release.id),
      },
    };
  });
}

export async function GET(request: Request) {
  const channel = new URL(request.url).searchParams.get("channel") || "stable";
  return NextResponse.json(await payload(channel), {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const admin = await requireEditorAdmin();
  if (!admin.ok) return NextResponse.json({ message: admin.message }, { status: admin.status });
  try {
    const form = await request.formData();
    const file = form.get("update_package");
    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json({ message: "请选择 ZIP 更新包。" }, { status: 400 });
    }
    const saved = await publishEditorRelease({
      version: String(form.get("version") || ""),
      channel: parseEditorChannel(form.get("channel")),
      notes: String(form.get("notes") || ""),
      required: ["1", "on", "true"].includes(String(form.get("is_required") || "")),
      originalName: file.name || "update.zip",
      data: Buffer.from(await file.arrayBuffer()),
      userId: admin.user.id,
    });
    if (!saved.ok) return NextResponse.json({ message: saved.message }, { status: 400 });
    return NextResponse.json({ message: saved.message, replaced: saved.replaced });
  } catch (error) {
    console.error("editor update publish failed", error);
    return NextResponse.json({ message: "更新版本发布失败，请稍后再试。" }, { status: 500 });
  }
}
