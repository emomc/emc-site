import AuthPanel from "../components/auth-panel";
import AuthShell from "../components/auth-shell";

export const dynamic = "force-dynamic";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ error?: string; email?: string }> }) {
  const params = await searchParams;
  return (
    <AuthShell
      eyebrow="EMC Account"
      title="创建你的 EMC 账号"
      description="可以用 QQ 直接登录。邮箱注册仍需点击确认链接后才会创建账号。"
    >
      <AuthPanel mode="register" initialEmail={params.email || ""} initialError={params.error || ""} />
    </AuthShell>
  );
}
