import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { getPublicAppUrl, safeNextPath } from "@/lib/auth-url";
import { buildQqAuthorizeUrl, createQqOauthState, publicQqError, qqAuthorizeConfigured, qqCallbackUrl, qqStateCookieName, qqStateCookieOptions } from "@/lib/qq-login";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function redirectTo(request: Request, path: string) {
  return NextResponse.redirect(new URL(path, getPublicAppUrl(request) + "/"));
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const intent = url.searchParams.get("intent") === "bind" ? "bind" : "login";
  const nextPath = intent === "bind" ? "/account" : safeNextPath(url.searchParams.get("next"));
  const failPath = intent === "bind" ? "/account?error=" : "/login?error=";

  try {
    if (!qqAuthorizeConfigured()) {
      throw new Error("QQ 登录尚未配置。请先在 QQ 互联登记回调地址，再填写应用编号和密钥。");
    }
    let userId = "";
    if (intent === "bind") {
      const user = await getCurrentUser();
      if (!user) return redirectTo(request, "/login?next=/account&error=" + encodeURIComponent("请先登录后再绑定 QQ。"));
      userId = user.id;
    }

    const state = createQqOauthState({ intent, userId, nextPath });
    const redirectUri = qqCallbackUrl(request);
    const mobile = /Mobile|Android|iPhone|iPad/i.test(request.headers.get("user-agent") || "");
    const loginUrl = buildQqAuthorizeUrl(redirectUri, state.state, mobile);
    const response = NextResponse.redirect(loginUrl);
    response.cookies.set(qqStateCookieName, state.token, qqStateCookieOptions(request));
    return response;
  } catch (error) {
    const jar = await cookies();
    jar.delete(qqStateCookieName);
    return redirectTo(request, failPath + encodeURIComponent(publicQqError(error)));
  }
}
