import { NextResponse } from "next/server";
import { findPendingByEmail, findUserByEmail, refreshPendingVerification } from "@/lib/auth-store";
import { authLog, requestMeta } from "@/lib/auth-log";
import { authRedirect, isFormSubmit, readAuthBody } from "@/lib/auth-form";
import { buildAuthUrl } from "@/lib/auth-url";
import { sendVerificationEmail } from "@/lib/mailer";

export const runtime = "nodejs";

export async function POST(request: Request) {
  await authLog("resend", "start", requestMeta(request));
  try {
    const body = await readAuthBody(request);
    const email = body.data.email.trim();
    await authLog("resend", "payload", { type: body.type, email });

    const user = await findUserByEmail(email);
    const pending = await findPendingByEmail(email);
    if (user || !pending) {
      await authLog("resend", "skipped", { email, exists: Boolean(user), hasPending: Boolean(pending) });
      if (isFormSubmit(request, body.type)) {
        return authRedirect(request, "/verify-email?sent=1&email=" + encodeURIComponent(email));
      }
      return NextResponse.json({ message: "如果该邮箱正在等待验证，新的确认邮件已发送。" });
    }

    const verification = await refreshPendingVerification(email);
    if (!verification) {
      await authLog("resend", "issue-failed", { email });
      if (isFormSubmit(request, body.type)) {
        return authRedirect(request, "/verify-email?status=error&email=" + encodeURIComponent(email));
      }
      return NextResponse.json({ message: "发送确认邮件失败，请稍后再试。" }, { status: 500 });
    }

    const verificationUrl = buildAuthUrl(request, "/verify-email", "token", verification.token);
    const mail = await sendVerificationEmail({
      email: verification.pending.email,
      name: verification.pending.name,
      verificationUrl,
    });
    await authLog("resend", "mail-result", { to: verification.pending.email, delivered: mail.delivered, error: mail.error });

    if (isFormSubmit(request, body.type)) {
      return authRedirect(request, "/verify-email?sent=1&email=" + encodeURIComponent(verification.pending.email));
    }
    return NextResponse.json({
      message: mail.delivered ? "新的确认邮件已发送。" : mail.error || "确认链接已生成。",
      email: verification.pending.email,
      delivered: mail.delivered,
      expiresAt: verification.pending.expiresAt,
    });
  } catch (error) {
    const detail = error instanceof Error ? { name: error.name, message: error.message } : { error: String(error) };
    await authLog("resend", "failed", detail);
    console.error("[EMC auth] resend verification failed", error);
    const bodyType = (request.headers.get("content-type") || "").includes("application/json") ? "json" : "form";
    if (isFormSubmit(request, bodyType)) {
      return authRedirect(request, "/verify-email?status=error");
    }
    return NextResponse.json({ message: "确认邮件服务暂时不可用。" }, { status: 500 });
  }
}