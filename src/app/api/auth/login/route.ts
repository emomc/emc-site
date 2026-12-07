import { NextResponse } from "next/server";
import { authenticateUser, findUserByEmail, matchPendingPassword, toPublicUser } from "@/lib/auth-store";
import { setSessionCookie } from "@/lib/auth-session";
import { authLog, requestMeta } from "@/lib/auth-log";
import { authRedirect, isFormSubmit, readAuthBody } from "@/lib/auth-form";
import { safeNextPath } from "@/lib/auth-url";

export const runtime = "nodejs";

export async function POST(request: Request) {
  await authLog("login", "start", requestMeta(request));
  try {
    const body = await readAuthBody(request);
    const email = body.data.email.trim();
    await authLog("login", "payload", { type: body.type, email, hasPassword: Boolean(body.data.password) });
    const user = await authenticateUser(email, body.data.password);
    if (!user) {
      const existing = await findUserByEmail(email);
      if (existing && !existing.passwordLogin) {
        const message = "这个账号还没有设置密码，请使用 QQ 登录，或先在账号页绑定邮箱并设置密码。";
        if (isFormSubmit(request, body.type)) {
          return authRedirect(request, "/login?error=" + encodeURIComponent(message) + "&email=" + encodeURIComponent(email));
        }
        return NextResponse.json({ message }, { status: 401 });
      }
      const pending = await matchPendingPassword(email, body.data.password);
      if (pending) {
        await authLog("login", "rejected-unverified", { email: pending.email, pendingId: pending.id });
        if (isFormSubmit(request, body.type)) {
          return authRedirect(request, "/verify-email?email=" + encodeURIComponent(pending.email));
        }
        return NextResponse.json({ message: "请先完成邮箱验证，账号尚未创建。", code: "EMAIL_NOT_VERIFIED", email: pending.email }, { status: 403 });
      }
      await authLog("login", "rejected-invalid", { email });
      if (isFormSubmit(request, body.type)) {
        return authRedirect(request, "/login?error=" + encodeURIComponent("邮箱或密码不正确。") + "&email=" + encodeURIComponent(email));
      }
      return NextResponse.json({ message: "邮箱或密码不正确。" }, { status: 401 });
    }

    const next = safeNextPath(body.data.next);
    await authLog("login", "success", { email: user.email, userId: user.id, next });
    if (isFormSubmit(request, body.type)) {
      const response = authRedirect(request, next);
      setSessionCookie(response, user.id);
      return response;
    }
    const response = NextResponse.json({ user: toPublicUser(user), next });
    setSessionCookie(response, user.id);
    return response;
  } catch (error) {
    const detail = error instanceof Error ? { name: error.name, message: error.message } : { error: String(error) };
    await authLog("login", "failed", detail);
    console.error("[EMC auth] login failed", error);
    const bodyType = (request.headers.get("content-type") || "").includes("application/json") ? "json" : "form";
    if (isFormSubmit(request, bodyType)) {
      return authRedirect(request, "/login?error=" + encodeURIComponent("登录服务暂时不可用，请稍后再试。"));
    }
    return NextResponse.json({ message: "登录服务暂时不可用，请稍后再试。" }, { status: 500 });
  }
}
