import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getPublicAppUrl } from "@/lib/auth-url";

export const qqCallbackPath = "/api/auth/qq/callback";
export const qqStateCookieName = "emc_qq_state";
const qqStateTtlMs = 10 * 60 * 1000;

export type QqProfile = {
  socialUid: string;
  nickname: string;
  avatarUrl: string;
};

export type QqOauthState = {
  state: string;
  intent: "login" | "bind";
  userId: string;
  nextPath: string;
  expiresAt: number;
};

function sessionSecret() {
  const secret = process.env.AUTH_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET is required in production.");
  }
  return "emc-development-secret-change-me";
}

function sign(payload: string) {
  return createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
}

function qqCredentials() {
  return {
    appId: (process.env.QQ_APP_ID || "").trim(),
    appKey: (process.env.QQ_APP_KEY || "").trim(),
  };
}

export function qqAuthorizeConfigured() {
  return Boolean(qqCredentials().appId);
}

export function qqLoginConfigured() {
  const { appId, appKey } = qqCredentials();
  return Boolean(appId && appKey);
}

export function qqCallbackUrl(request?: Request) {
  return getPublicAppUrl(request) + qqCallbackPath;
}

export function qqStateCookieOptions(request: Request) {
  return {
    httpOnly: true,
    secure: getPublicAppUrl(request).startsWith("https://"),
    sameSite: "lax" as const,
    path: "/",
    maxAge: Math.floor(qqStateTtlMs / 1000),
  };
}

export function createQqOauthState(input: { intent: "login" | "bind"; userId: string; nextPath: string }) {
  const state = randomBytes(16).toString("hex");
  const payload: QqOauthState = {
    state,
    intent: input.intent,
    userId: input.userId,
    nextPath: input.nextPath,
    expiresAt: Date.now() + qqStateTtlMs,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return { state, token: body + "." + sign(body) };
}

export function readQqOauthState(token: string | undefined) {
  if (!token) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const expected = Buffer.from(sign(body));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<QqOauthState>;
    if (!parsed.state || (parsed.intent !== "login" && parsed.intent !== "bind")) return null;
    if (!parsed.expiresAt || Date.now() > parsed.expiresAt) return null;
    return {
      state: parsed.state,
      intent: parsed.intent,
      userId: parsed.userId || "",
      nextPath: parsed.nextPath || "/account",
      expiresAt: parsed.expiresAt,
    } satisfies QqOauthState;
  } catch {
    return null;
  }
}

export function publicQqError(error: unknown) {
  const message = error instanceof Error ? error.message : "QQ 登录失败，请稍后再试。";
  if (!message || message.length > 80 || /appkey|appid|secret|client_secret/i.test(message)) {
    return "QQ 登录失败，请稍后再试。";
  }
  return message;
}

export function buildQqAuthorizeUrl(redirectUri: string, state: string, mobile: boolean) {
  const { appId } = qqCredentials();
  if (!appId) throw new Error("QQ 登录尚未配置。请先在 QQ 互联登记回调地址，再填写应用编号和密钥。");
  const url = new URL("https://graph.qq.com/oauth2.0/authorize");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", appId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", "get_user_info");
  if (mobile) url.searchParams.set("display", "mobile");
  return url.toString();
}

function parseQqPayload(body: string) {
  const trimmed = body.trim();
  if (!trimmed) throw new Error("QQ 登录接口没有返回内容。");
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return JSON.parse(trimmed) as Record<string, unknown>;
  }
  const callback = trimmed.match(/^[A-Za-z0-9_]+\(([\s\S]*)\)\s*;?$/);
  if (callback) return JSON.parse(callback[1]) as Record<string, unknown>;
  const params = new URLSearchParams(trimmed);
  if ([...params.keys()].length > 0) return Object.fromEntries(params.entries()) as Record<string, unknown>;
  throw new Error("QQ 登录接口返回格式不正确。");
}

async function fetchQqPayload(url: URL) {
  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(12000) });
  } catch {
    throw new Error("QQ 登录接口连接失败，请稍后再试。");
  }
  const body = await response.text();
  try {
    return parseQqPayload(body);
  } catch {
    throw new Error("QQ 登录接口返回格式不正确。");
  }
}

function qqErrorMessage(data: Record<string, unknown>, fallback: string) {
  const description = String(data.error_description || data.msg || "").trim();
  if (/redirect_uri|callback|回调/i.test(description)) {
    return "QQ 回调地址未通过。请在 QQ 互联后台填写完全相同的回调地址。";
  }
  if (/appid|app id|应用/i.test(description) && /不符|不匹配|不一致|不存在/.test(description)) {
    return "QQ 应用编号和授权结果不一致。请确认 QQ_APP_ID、QQ_APP_KEY 属于同一个 QQ 互联应用。";
  }
  if (description && description.length <= 80 && !/secret|appkey/i.test(description)) return description;
  return fallback;
}

export function sanitizeSocialUid(value: unknown) {
  const uid = String(value ?? "").trim();
  if (!uid || uid.length > 64 || !/^[\w-]+$/.test(uid)) return "";
  return uid;
}

export function sanitizeNickname(value: unknown) {
  const name = String(value ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40);
  return name.length >= 2 ? name : "QQ用户";
}

export function sanitizeAvatar(value: unknown) {
  const avatar = String(value ?? "").trim();
  if (!avatar || avatar.length > 500) return "";
  try {
    const url = new URL(avatar);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    if (url.username || url.password) return "";
    if (url.protocol === "http:" && /(^|\.)qlogo\.cn$/i.test(url.hostname)) url.protocol = "https:";
    return url.toString();
  } catch {
    return "";
  }
}

function pickAvatar(data: Record<string, unknown>) {
  for (const key of ["figureurl_qq_2", "figureurl_qq_1", "figureurl_2", "figureurl_1", "figureurl"]) {
    const avatar = sanitizeAvatar(data[key]);
    if (avatar) return avatar;
  }
  return "";
}

export async function requestQqProfile(code: string, redirectUri: string): Promise<QqProfile> {
  const { appId, appKey } = qqCredentials();
  if (!appId || !appKey) throw new Error("QQ 登录尚未配置。请先在 QQ 互联登记回调地址，再填写应用编号和密钥。");

  const tokenUrl = new URL("https://graph.qq.com/oauth2.0/token");
  tokenUrl.searchParams.set("grant_type", "authorization_code");
  tokenUrl.searchParams.set("client_id", appId);
  tokenUrl.searchParams.set("client_secret", appKey);
  tokenUrl.searchParams.set("code", code);
  tokenUrl.searchParams.set("redirect_uri", redirectUri);
  tokenUrl.searchParams.set("fmt", "json");
  const token = await fetchQqPayload(tokenUrl);
  const accessToken = String(token.access_token || "");
  if (!accessToken || token.error) throw new Error(qqErrorMessage(token, "QQ 授权码无效或已过期，请重新登录。"));

  // OpenID and the app id that owns this token both come from /me.
  // get_user_info rejects oauth_consumer_key when it is not that app id.
  const openidUrl = new URL("https://graph.qq.com/oauth2.0/me");
  openidUrl.searchParams.set("access_token", accessToken);
  openidUrl.searchParams.set("fmt", "json");
  const identity = await fetchQqPayload(openidUrl);
  const socialUid = sanitizeSocialUid(identity.openid);
  const tokenAppId = String(identity.client_id || "").trim();
  if (!socialUid || identity.error) throw new Error(qqErrorMessage(identity, "QQ 没有返回用户标识。"));
  if (!/^\d{1,32}$/.test(tokenAppId)) throw new Error("QQ 没有返回应用编号。");
  if (tokenAppId !== appId) {
    throw new Error("QQ 应用编号和授权结果不一致。请确认 QQ_APP_ID、QQ_APP_KEY 属于同一个 QQ 互联应用。");
  }

  const infoUrl = new URL("https://graph.qq.com/user/get_user_info");
  infoUrl.searchParams.set("access_token", accessToken);
  infoUrl.searchParams.set("oauth_consumer_key", tokenAppId);
  infoUrl.searchParams.set("openid", socialUid);
  const info = await fetchQqPayload(infoUrl);
  if (Number(info.ret) !== 0) throw new Error(qqErrorMessage(info, "QQ 没有返回用户资料。"));
  return {
    socialUid,
    nickname: sanitizeNickname(info.nickname),
    avatarUrl: pickAvatar(info),
  };
}
