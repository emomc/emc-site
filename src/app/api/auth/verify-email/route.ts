import { NextResponse } from "next/server";
import { verifyEmailToken } from "@/lib/auth-store";
import { authLog, requestMeta } from "@/lib/auth-log";
import { authRedirect } from "@/lib/auth-form";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") || "";
  await authLog("verify-email", "start", { ...requestMeta(request), tokenLength: token.length });
  if (!token) {
    await authLog("verify-email", "missing-token", {});
    return authRedirect(request, "/verify-email?status=invalid");
  }

  try {
    const result = await verifyEmailToken(token);
    if (!result.ok) {
      await authLog("verify-email", "rejected", { reason: result.reason });
      return authRedirect(request, "/verify-email?status=" + result.reason);
    }
    await authLog("verify-email", "success", { email: result.user.email, userId: result.user.id });
    return authRedirect(request, "/login?verified=1");
  } catch (error) {
    const detail = error instanceof Error ? { name: error.name, message: error.message } : { error: String(error) };
    await authLog("verify-email", "failed", detail);
    console.error("[EMC auth] verify email failed", error);
    return authRedirect(request, "/verify-email?status=error");
  }
}