import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth-session";
import { getPublicAppUrl, safeNextPath } from "@/lib/auth-url";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const next = safeNextPath(new URL(request.url).searchParams.get("next"));
  const response = NextResponse.redirect(new URL(next, getPublicAppUrl(request) + "/"));
  clearSessionCookie(response);
  return response;
}

export async function POST() {
  const response = NextResponse.json({ message: "已退出登录。" });
  clearSessionCookie(response);
  return response;
}
