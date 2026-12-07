import { createPendingRegistration, findUserByEmail, validateRegistration } from "@/lib/auth-store";
import { authLog } from "@/lib/auth-log";
import { buildAuthUrl } from "@/lib/auth-url";
import { sendVerificationEmail } from "@/lib/mailer";

export async function registerAccount(
  input: { name: string; email: string; password: string; confirmPassword?: string },
  request: Request,
) {
  if (input.confirmPassword && input.password !== input.confirmPassword) {
    return { ok: false as const, status: 400, code: undefined, message: "两次输入的密码不一致。", email: input.email };
  }

  const validation = validateRegistration({
    name: input.name,
    email: input.email,
    password: input.password,
  });
  if (!validation.ok) {
    await authLog("register", "validation-failed", { message: validation.message, email: input.email });
    return { ok: false as const, status: 400, code: undefined, message: validation.message, email: input.email };
  }

  const existingUser = await findUserByEmail(validation.email);
  if (existingUser) {
    await authLog("register", "rejected-exists", { email: validation.email });
    return { ok: false as const, status: 409, message: "该邮箱已经注册，请直接登录。", email: validation.email, code: "EMAIL_EXISTS" };
  }

  const created = await createPendingRegistration(validation);
  await authLog("register", "pending-created", { email: created.pending.email, pendingId: created.pending.id });

  const verificationUrl = buildAuthUrl(request, "/verify-email", "token", created.token);
  await authLog("register", "mail-start", {
    to: created.pending.email,
    from: process.env.MAIL_FROM || process.env.MAIL_USER,
    verificationHost: new URL(verificationUrl).origin,
  });

  const mail = await sendVerificationEmail({
    email: created.pending.email,
    name: created.pending.name,
    verificationUrl,
  });

  await authLog("register", "mail-result", {
    to: created.pending.email,
    delivered: mail.delivered,
    error: mail.error,
  });

  if (!mail.delivered) {
    return {
      ok: false as const,
      status: 400,
      code: "MAIL_FAILED",
      message: mail.error || "确认邮件发送失败。待验证记录已保留，请稍后重新发送确认邮件。",
      email: created.pending.email,
    };
  }

  return {
    ok: true as const,
    status: 201,
    email: created.pending.email,
    delivered: true,
    message: "验证邮件已发送。点击邮件中的确认链接后，账号才会创建。",
  };
}