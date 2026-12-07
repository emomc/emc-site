import Link from "next/link";
import { redirect } from "next/navigation";
import AuthShell from "../components/auth-shell";
import ChangePasswordForm from "../components/change-password-form";
import LogoutButton from "../components/logout-button";
import { getCurrentUser } from "@/lib/auth-session";
import AccountLoginMethods from "../components/account-login-methods";

export const dynamic = "force-dynamic";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ qq?: string; email?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  const params = await searchParams;
  if (!user) redirect("/login");
  const notice =
    params.qq === "bound"
      ? "QQ 已绑定，头像已更新。"
      : params.qq === "unbound"
        ? "QQ 绑定已解除。"
        : params.email === "bound"
          ? "邮箱已绑定，现在可以用邮箱和密码登录。"
          : "";

  return (
    <AuthShell eyebrow="EMC Account" title={"你好，" + user.name} description="邮箱密码和 QQ 都可以登录。QQ 登录会同步昵称和头像。">
      <div className="space-y-6">
        <div className="flex items-center gap-4 border-b border-[#1d1d1f]/10 pb-5">
          {user.avatarUrl ? (
            <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" className="h-16 w-16 shrink-0 rounded-full object-cover" />
          ) : (
            <span className="inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#f5f5f7] text-lg font-semibold text-[#1d1d1f]">{user.name.slice(0, 1) || "E"}</span>
          )}
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.2em] text-[#7a7a7a]">Profile</p>
            <p className="mt-2 truncate text-lg font-medium">{user.name}</p>
            <p className="mt-1 truncate text-sm text-[#6e6e73]">{user.email || (user.qqBound ? "QQ 登录" : "未绑定邮箱")}</p>
            {user.role === "super" ? <p className="mt-2 text-sm font-medium text-[#0066cc]">最高管理员</p> : null}
          </div>
        </div>
        {notice ? <p className="notice">{notice}</p> : null}
        {params.error ? <p className="notice notice-alert">{params.error}</p> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="border border-[#1d1d1f]/10 p-4">
            <p className="text-xs text-[#7a7a7a]">邮箱状态</p>
            <p className="mt-2 text-sm font-medium text-[#0066cc]">{user.emailVerifiedAt ? "已验证" : user.qqBound ? "QQ 已验证" : "未验证"}</p>
          </div>
          <div className="border border-[#1d1d1f]/10 p-4">
            <p className="text-xs text-[#7a7a7a]">账号创建</p>
            <p className="mt-2 text-sm font-medium">{new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium" }).format(new Date(user.createdAt))}</p>
          </div>
        </div>
        <AccountLoginMethods email={user.email} qqBound={user.qqBound} qqNickname={user.qqNickname} canUnbind={Boolean(user.email && user.passwordLogin && user.qqBound)} />
        {user.email ? <ChangePasswordForm hasPassword={user.passwordLogin} /> : null}
        <div className="flex flex-wrap gap-3 pt-2">
          <Link href="/" className="btn-primary">返回首页</Link>
          <LogoutButton />
        </div>
      </div>
    </AuthShell>
  );
}
