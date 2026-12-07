import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ message: "未登录。", code: "UNAUTHENTICATED" }, { status: 401 });
  }
  return NextResponse.json({ user });
}

