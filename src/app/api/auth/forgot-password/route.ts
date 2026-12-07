import { NextResponse } from "next/server";
import { findUserByEmail, issuePasswordReset } from "@/lib/auth-store";
import { authLog, requestMeta } from "@/lib/auth-log";
import { authRedirect, isFormSubmit, readAuthBody } from "@/lib/auth-form";
import { buildAuthUrl } from "@/lib/auth-url";
import { sendPasswordResetEmail } from "@/lib/mailer";

export const runtime = "nodejs";

const genericMessage = "如果该邮箱对应已验证账号，密码重置邮件已发送，请检查邮箱。";

export async function POST(request: Request) {
  await authLog("forgot-password", "start", requestMeta(request));
  try {
    const body = await readAuthBody(request);
    const email = body.data.email.trim().toLowerCase();
    await authLog("forgot-password", "payload", { type: body.type, email });

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      await authLog("forgot-password", "invalid-email", { email });
      if (isFormSubmit(request, body.type)) {
        return authRedirect(request, "/forgot-password?error=" + encodeURIComponent("请输入有效的邮箱地址。") + "&email=" + encodeURIComponent(email));
      }
      return NextResponse.json({ message: "请输入有效的邮箱地址。" }, { status: 400 });
    }

    const user = await findUserByEmail(email);
    if (user?.emailVerifiedAt) {
      const reset = await issuePasswordReset(user.id);
      if (reset) {
        const resetUrl = buildAuthUrl(request, "/reset-password", "token", reset.token);
        await sendPasswordResetEmail({
          email: reset.user.email,
          name: reset.user.name,
          resetUrl,
        });
        await authLog("forgot-password", "mail-sent", { to: reset.user.email, resetHost: new URL(resetUrl).origin });
      } else {
        await authLog("forgot-password", "issue-failed", { userId: user.id });
      }
    } else {
      await authLog("forgot-password", "skipped", { email, exists: Boolean(user), verified: Boolean(user?.emailVerifiedAt) });
    }

    if (isFormSubmit(request, body.type)) {
      return authRedirect(request, "/forgot-password?sent=1&email=" + encodeURIComponent(email));
    }
    return NextResponse.json({ message: genericMessage });
  } catch (error) {
    const detail = error instanceof Error ? { name: error.name, message: error.message } : { error: String(error) };
    await authLog("forgot-password", "failed", detail);
    console.error("[EMC auth] forgot password failed", error);
    const bodyType = (request.headers.get("content-type") || "").includes("application/json") ? "json" : "form";
    if (isFormSubmit(request, bodyType)) {
      return authRedirect(request, "/forgot-password?error=" + encodeURIComponent("密码重置邮件暂时无法发送，请稍后再试。"));
    }
    return NextResponse.json({ message: "密码重置邮件暂时无法发送，请稍后再试。" }, { status: 500 });
  }
}