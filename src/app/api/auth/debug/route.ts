import { NextResponse } from "next/server";
import { authLog, readAuthLogs } from "@/lib/auth-log";

export const runtime = "nodejs";

export async function GET() {
  const logs = await readAuthLogs(80);
  return NextResponse.json({ logs });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { scope?: string; event?: string; data?: Record<string, unknown> };
    await authLog(body.scope || "client", body.event || "unknown", body.data || {});
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[EMC auth] debug ingest failed", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}