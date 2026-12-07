import AuthPanel from "../components/auth-panel";
import AuthShell from "../components/auth-shell";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ verified?: string; reset?: string; error?: string; email?: string; next?: string }>;
}) {
  const params = await searchParams;
  const message =
    params.verified === "1"
      ? "邮箱验证成功，请登录 EMC。"
      : params.reset === "1"
        ? "密码已更新，请使用新密码登录。"
        : "";

  return (
    <AuthShell eyebrow="Welcome Back" title="登录 EMC" description="可以使用已验证的邮箱，也可以使用 QQ。QQ 登录会带上头像。">
      <AuthPanel
        mode="login"
        initialEmail={params.email || ""}
        initialStatus={message}
        initialError={params.error || ""}
        initialNext={params.next || ""}
      />
    </AuthShell>
  );
}
