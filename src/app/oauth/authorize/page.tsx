import { redirect } from "next/navigation";
import AuthShell from "../../components/auth-shell";
import { getCurrentUser } from "@/lib/auth-session";
import { authLog } from "@/lib/auth-log";
import { appAllowsRedirect, findAppByClientId, issueAuthorizationCode } from "@/lib/oauth-store";

export const dynamic = "force-dynamic";

export default async function OAuthAuthorizePage({
  searchParams,
}: {
  searchParams: Promise<{ client_id?: string; redirect_uri?: string; response_type?: string; state?: string; error?: string }>;
}) {
  const params = await searchParams;
  if (params.error) {
    return (
      <AuthShell eyebrow="EMC Login" title="授权失败" description="登录授权未能完成，请回到原来的网站或软件重试。">
        <p className="text-sm leading-7 text-[#6e6e73]">无法完成外部登录授权。</p>
      </AuthShell>
    );
  }

  const clientId = params.client_id || "";
  const redirectUri = params.redirect_uri || "";
  const state = params.state || "";
  const responseType = params.response_type || "code";
  const app = await findAppByClientId(clientId);

  if (responseType !== "code" || !app || !appAllowsRedirect(app, redirectUri)) {
    return (
      <AuthShell eyebrow="EMC Login" title="应用未授权" description="这个请求不是 EMC 自己的站点或软件，或回调地址不被允许。">
        <p className="text-sm leading-7 text-[#6e6e73]">仅允许 EMC 自己的网站和本地软件调用登录。</p>
      </AuthShell>
    );
  }

  const user = await getCurrentUser();
  const authorizeQuery =
    "/oauth/authorize?client_id=" +
    encodeURIComponent(clientId) +
    "&redirect_uri=" +
    encodeURIComponent(redirectUri) +
    "&response_type=code" +
    (state ? "&state=" + encodeURIComponent(state) : "");

  if (!user) {
    redirect("/login?next=" + encodeURIComponent(authorizeQuery));
  }

  const code = await issueAuthorizationCode({ clientId, userId: user.id, redirectUri });
  const back = new URL(redirectUri);
  back.searchParams.set("code", code);
  if (state) back.searchParams.set("state", state);
  await authLog("oauth", "authorized", { clientId, userId: user.id, redirectUri, mode: "auto" });
  redirect(back.toString());
}
