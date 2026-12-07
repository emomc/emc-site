import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { readPublishedEditorFile } from "@/lib/editor-update-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function streamResponse(filePath: string, fileName: string, start: number, end: number, size: number, status: number) {
  const encoded = encodeURIComponent(fileName);
  const nodeStream = createReadStream(filePath, { start, end });
  const body = Readable.toWeb(nodeStream) as ReadableStream;
  const headers = new Headers({
    "Content-Type": "application/zip",
    "Content-Length": String(end - start + 1),
    "Content-Disposition": "attachment; filename=\"" + encoded + "\"; filename*=UTF-8''" + encoded,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=0",
    "X-Content-Type-Options": "nosniff",
  });
  if (status === 206) headers.set("Content-Range", "bytes " + start + "-" + end + "/" + size);
  return new Response(body, { status, headers });
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") || "";
  const found = await readPublishedEditorFile(id);
  if (!found) return new Response("更新文件不存在。", { status: 404 });
  const info = await stat(found.path);
  const size = info.size;
  const range = request.headers.get("range");
  if (!range) return streamResponse(found.path, found.release.fileName, 0, size - 1, size, 200);
  const match = /^bytes=(\d+)-(\d*)$/.exec(range.trim());
  if (!match) {
    return new Response("Range Not Satisfiable", { status: 416, headers: { "Content-Range": "bytes */" + size } });
  }
  const start = Number(match[1]);
  const end = match[2] ? Number(match[2]) : size - 1;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || start >= size) {
    return new Response("Range Not Satisfiable", { status: 416, headers: { "Content-Range": "bytes */" + size } });
  }
  return streamResponse(found.path, found.release.fileName, start, Math.min(end, size - 1), size, 206);
}
