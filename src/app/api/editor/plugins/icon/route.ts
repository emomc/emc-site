import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { parsePluginId, readPluginIcon } from "@/lib/editor-plugin-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const found = await readPluginIcon(parsePluginId(new URL(request.url).searchParams.get("id")));
  if (!found) return new Response("插件图标不存在。", { status: 404 });
  const info = await stat(found.path);
  const body = Readable.toWeb(createReadStream(found.path)) as ReadableStream;
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": found.type,
      "Content-Length": String(info.size),
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
