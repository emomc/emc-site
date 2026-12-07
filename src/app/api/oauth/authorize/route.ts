import { appAllowsRedirect, findAppByClientId, issueAuthorizationCode } from "@/lib/oauth-store";
import { getCurrentUser } from "@/lib/auth-session";
import { authRedirect } from "@/lib/auth-form";
import { authLog } from "@/lib/auth-log";

export const runtime = "nodejs";

function denyUrl(redirectUri: string, state: string) {
  const url = new URL(redirectUri);
  url.searchParams.set("error", "access_denied");
  if (state) url.searchParams.set("state", state);
  return url.toString();
}

export async function POST(request: Request) {
  const form = await request.formData();
  const clientId = String(form.get("client_id") || "");
  const redirectUri = String(form.get("redirect_uri") || "");
  const state = String(form.get("state") || "");
  const decision = String(form.get("decision") || "deny");

  const app = await findAppByClientId(clientId);
  if (!app || !appAllowsRedirect(app, redirectUri)) {
    return authRedirect(request, "/oauth/authorize?error=invalid_client");
  }

  if (decision !== "allow") {
    await authLog("oauth", "denied", { clientId, redirectUri });
    return Response.redirect(denyUrl(redirectUri, state), 303);
  }

  const user = await getCurrentUser();
  if (!user) {
    const next = "/oauth/authorize?client_id=" + encodeURIComponent(clientId) + "&redirect_uri=" + encodeURIComponent(redirectUri) + "&response_type=code" + (state ? "&state=" + encodeURIComponent(state) : "");
    return authRedirect(request, "/login?next=" + encodeURIComponent(next));
  }

  const code = await issueAuthorizationCode({ clientId, userId: user.id, redirectUri });
  const url = new URL(redirectUri);
  url.searchParams.set("code", code);
  if (state) url.searchParams.set("state", state);
  await authLog("oauth", "authorized", { clientId, userId: user.id, redirectUri });
  return Response.redirect(url.toString(), 303);
}