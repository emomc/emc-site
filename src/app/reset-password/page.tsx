import AuthPanel from "../components/auth-panel";
import AuthShell from "../components/auth-shell";

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const params = await searchParams;
  const token = params.token || "";

  return (
    <AuthShell
      eyebrow="Password Reset"
      title="设置新密码"
      description={token ? "请设置新的登录密码。完成后需要重新登录。" : "重置链接无效，请重新申请找回密码邮件。"}
    >
      {token ? (
        <AuthPanel mode="reset" initialToken={token} initialError={params.error || ""} />
      ) : (
        <AuthPanel mode="forgot" initialError={params.error || "重置链接无效，请重新申请。"} />
      )}
    </AuthShell>
  );
}