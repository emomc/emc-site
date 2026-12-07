import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { incrementPluginDownload, parsePluginId, readPublishedPluginFile } from "@/lib/editor-plugin-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const id = parsePluginId(new URL(request.url).searchParams.get("id"));
  const found = await readPublishedPluginFile(id);
  if (!found) return new Response("插件文件不存在。", { status: 404 });
  await incrementPluginDownload(found.id);
  const info = await stat(found.path);
  const encoded = encodeURIComponent(found.fileName);
  const body = Readable.toWeb(createReadStream(found.path)) as ReadableStream;
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(info.size),
      "Content-Disposition": "attachment; filename=\"" + encoded + "\"; filename*=UTF-8''" + encoded,
      "Cache-Control": "private, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
