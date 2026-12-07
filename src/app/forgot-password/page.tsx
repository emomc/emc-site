import AuthPanel from "../components/auth-panel";
import AuthShell from "../components/auth-shell";

export const dynamic = "force-dynamic";

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string; email?: string; sent?: string }> }) {
  const params = await searchParams;
  const message = params.sent === "1" ? "如果该邮箱对应已验证账号，密码重置邮件已发送，请检查邮箱。" : "";
  return (
    <AuthShell
      eyebrow="Password Reset"
      title="找回密码"
      description="提交后会向你填写的邮箱发送重置链接。点击邮件中的确认链接后，才能设置新密码。"
    >
      <AuthPanel mode="forgot" initialEmail={params.email || ""} initialError={params.error || ""} initialStatus={message} />
    </AuthShell>
  );
}