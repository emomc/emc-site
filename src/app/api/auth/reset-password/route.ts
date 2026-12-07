import { NextResponse } from "next/server";
import { resetPassword, validatePassword } from "@/lib/auth-store";
import { authLog, requestMeta } from "@/lib/auth-log";
import { authRedirect, isFormSubmit, readAuthBody } from "@/lib/auth-form";

export const runtime = "nodejs";

export async function POST(request: Request) {
  await authLog("reset-password", "start", requestMeta(request));
  try {
    const body = await readAuthBody(request);
    const token = body.data.token.trim();
    if (body.data.confirmPassword && body.data.password !== body.data.confirmPassword) {
      if (isFormSubmit(request, body.type)) {
        return authRedirect(request, "/reset-password?token=" + encodeURIComponent(token) + "&error=" + encodeURIComponent("两次输入的密码不一致。"));
      }
      return NextResponse.json({ message: "两次输入的密码不一致。" }, { status: 400 });
    }

    const validation = validatePassword(body.data.password);
    if (!token) {
      if (isFormSubmit(request, body.type)) {
        return authRedirect(request, "/forgot-password?error=" + encodeURIComponent("重置链接无效，请重新申请。"));
      }
      return NextResponse.json({ message: "重置链接无效，请重新申请。" }, { status: 400 });
    }
    if (!validation.ok) {
      if (isFormSubmit(request, body.type)) {
        return authRedirect(request, "/reset-password?token=" + encodeURIComponent(token) + "&error=" + encodeURIComponent(validation.message));
      }
      return NextResponse.json({ message: validation.message }, { status: 400 });
    }

    const result = await resetPassword(token, validation.password);
    if (!result.ok) {
      const message = result.reason === "expired" ? "重置链接已过期，请重新申请。" : "重置链接无效，请重新申请。";
      if (isFormSubmit(request, body.type)) {
        return authRedirect(request, "/forgot-password?error=" + encodeURIComponent(message));
      }
      return NextResponse.json({ message }, { status: 400 });
    }

    await authLog("reset-password", "success", { email: result.user.email });
    if (isFormSubmit(request, body.type)) {
      return authRedirect(request, "/login?reset=1");
    }
    return NextResponse.json({ message: "密码已更新，请使用新密码登录。" });
  } catch (error) {
    const detail = error instanceof Error ? { name: error.name, message: error.message } : { error: String(error) };
    await authLog("reset-password", "failed", detail);
    console.error("[EMC auth] reset password failed", error);
    const bodyType = (request.headers.get("content-type") || "").includes("application/json") ? "json" : "form";
    if (isFormSubmit(request, bodyType)) {
      return authRedirect(request, "/forgot-password?error=" + encodeURIComponent("密码重置失败，请稍后再试。"));
    }
    return NextResponse.json({ message: "密码重置失败，请稍后再试。" }, { status: 500 });
  }
}