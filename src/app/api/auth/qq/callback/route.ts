import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getCurrentUser, setSessionCookie } from "@/lib/auth-session";
import { bindQqAccount, loginOrCreateQqUser } from "@/lib/auth-store";
import { getPublicAppUrl, safeNextPath } from "@/lib/auth-url";
import { publicQqError, qqCallbackUrl, qqStateCookieName, qqStateCookieOptions, readQqOauthState, requestQqProfile } from "@/lib/qq-login";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function redirectTo(request: Request, path: string) {
  const response = NextResponse.redirect(new URL(path, getPublicAppUrl(request) + "/"));
  response.cookies.set(qqStateCookieName, "", { ...qqStateCookieOptions(request), maxAge: 0 });
  return response;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const jar = await cookies();
  const saved = readQqOauthState(jar.get(qqStateCookieName)?.value);
  const failPath = saved?.intent === "bind" ? "/account?error=" : "/login?error=";

  try {
    const queryState = url.searchParams.get("state") || "";
    if (!saved || !queryState || saved.state !== queryState) {
      throw new Error("QQ 登录状态校验失败，请重新登录。");
    }
    if (url.searchParams.get("error")) {
      throw new Error("QQ 授权已取消。");
    }
    const code = (url.searchParams.get("code") || "").trim();
    if (!code || code.length > 512) throw new Error("QQ 登录没有返回授权码。");

    const profile = await requestQqProfile(code, qqCallbackUrl(request));
    if (saved.intent === "bind") {
      const current = await getCurrentUser();
      if (!current || current.id !== saved.userId) throw new Error("登录状态已变化，请重新绑定 QQ。");
      const bound = await bindQqAccount(current.id, profile);
      if (!bound.ok) throw new Error(bound.message);
      return redirectTo(request, "/account?qq=bound");
    }

    const user = await loginOrCreateQqUser(profile);
    if (!user) throw new Error("QQ 账号创建失败，请稍后再试。");
    const response = redirectTo(request, safeNextPath(saved.nextPath));
    setSessionCookie(response, user.id);
    return response;
  } catch (error) {
    return redirectTo(request, failPath + encodeURIComponent(publicQqError(error)));
  }
}
