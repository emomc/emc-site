import AuthShell from "../components/auth-shell";
import VerifyWaiting from "../components/verify-waiting";
import { verifyEmailToken } from "@/lib/auth-store";
import { authLog } from "@/lib/auth-log";

export const dynamic = "force-dynamic";

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; sent?: string; status?: string; token?: string }>;
}) {
  const params = await searchParams;

  if (params.token) {
    const result = await verifyEmailToken(params.token);
    if (result.ok) {
      await authLog("verify-email-page", "success", { email: result.user.email, userId: result.user.id });
      return (
        <AuthShell eyebrow="Verified" title={result.bound ? "邮箱已绑定" : "邮箱验证成功"} description={result.bound ? "这个邮箱已经绑定到你的 EMC 账号。" : "请返回原来发起验证的页面继续。"}>
          <div className="space-y-4">
            <p className="notice">
              {result.bound ? "邮箱绑定成功。返回账号页后，就可以用邮箱和密码登录。" : "已经成功验证。请返回原来的页面，不必在这个窗口登录。"}
            </p>
            <p className="text-sm leading-7 text-[#6e6e73]">{result.bound ? "如果账号页还开着，刷新后就能看到新的登录方式。" : "如果原来的页面还开着，它会自动变成注册成功。这个页面可以关闭。"}</p>
          </div>
        </AuthShell>
      );
    }

    await authLog("verify-email-page", "rejected", { reason: result.reason });
    const failText =
      result.reason === "expired"
        ? "确认链接已过期。请返回原来的页面，重新发送确认邮件。"
        : "确认链接无效。请返回原来的页面，重新发送确认邮件。";
    return (
      <AuthShell eyebrow="Verification" title="验证未完成" description="请回到原来发起验证的页面继续。">
        <p className="notice notice-alert">{failText}</p>
      </AuthShell>
    );
  }

  const notice =
    params.status === "expired"
      ? "确认链接已过期，请重新发送确认邮件。"
      : params.status === "invalid"
        ? "确认链接无效，请重新发送确认邮件。"
        : params.status === "error"
          ? "邮箱验证暂时失败，请稍后重试。"
          : params.status === "mail"
            ? "确认邮件发送失败，待验证记录已保留。请重新发送确认邮件。"
            : params.sent === "1"
              ? "确认邮件已发送到 " + (params.email || "你的邮箱") + "。请在 10 分钟内完成验证。"
              : "账号尚未激活。请打开邮箱中的确认链接，完成验证后再登录。";

  return (
    <AuthShell eyebrow="Email Verification" title="确认你的邮箱" description="点击邮件中的确认链接后，账号才会创建。此页面会等待验证结果。">
      <VerifyWaiting initialEmail={params.email || ""} initialNotice={notice} />
    </AuthShell>
  );
}
