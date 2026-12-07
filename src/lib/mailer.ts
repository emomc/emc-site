import nodemailer from "nodemailer";
import { authLog } from "@/lib/auth-log";

type VerificationMailInput = {
  email: string;
  name: string;
  verificationUrl: string;
  purpose?: "register" | "bind";
};

type PasswordResetMailInput = {
  email: string;
  name: string;
  resetUrl: string;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

export function describeMailError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (/550|user not found|user unknown|mailbox unavailable|recipient rejected/i.test(message)) {
    return "这个邮箱不存在或无法接收邮件，请检查邮箱地址。";
  }
  if (/535|invalid login|authentication failed/i.test(message)) {
    return "发信服务认证失败，请稍后重试。";
  }
  if (/timeout|econn|network/i.test(message)) {
    return "确认邮件发送超时，请稍后重试。";
  }
  return "确认邮件发送失败，请稍后重试。";
}

function mailConfig() {
  const host = process.env.MAIL_HOST;
  const port = Number(process.env.MAIL_PORT || 0);
  const user = process.env.MAIL_USER;
  const password = process.env.MAIL_PASSWORD;
  const from = process.env.MAIL_FROM || user;
  return { host, port, user, password, from, ready: Boolean(host && port && user && password && from) };
}

export async function sendVerificationEmail({ email, name, verificationUrl, purpose = "register" }: VerificationMailInput) {
  const config = mailConfig();
  await authLog("mailer", "verify-start", {
    to: email,
    from: config.from,
    host: config.host,
    port: config.port,
    ready: config.ready,
    verificationUrl,
  });

  if (!config.ready) {
    await authLog("mailer", "verify-skipped-config", { to: email });
    return {
      delivered: false,
      devLink: process.env.NODE_ENV !== "production" && process.env.AUTH_DEV_SHOW_LINK === "true" ? verificationUrl : undefined,
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.port === 465,
      auth: { user: config.user, pass: config.password },
    });
    const info = await transporter.sendMail({
      from: config.from,
      to: email,
      subject: purpose === "bind" ? "EMC 绑定邮箱" : "EMC 邮箱验证",
      text:
        purpose === "bind"
          ? "你好，" + name + "。请打开以下链接，把这个邮箱绑定到你的 EMC 账号：\n" + verificationUrl + "\n链接 10 分钟内有效。"
          : "你好，" + name + "。请打开以下链接确认邮箱，确认后才会创建 EMC 账号：\n" + verificationUrl + "\n链接 10 分钟内有效。",
      html:
        "<div style=\"font-family:Arial,Helvetica,sans-serif;line-height:1.7;color:#1d1d1f\">" +
        "<p>你好，" + escapeHtml(name) + "。</p>" +
        (purpose === "bind"
          ? "<p>请点击下面的按钮，把这个邮箱绑定到你的 EMC 账号。确认后就可以使用邮箱和密码登录：</p>"
          : "<p>请点击下面的按钮确认邮箱。确认后才会创建你的 EMC 账号：</p>") +
        "<p><a href=\"" + escapeHtml(verificationUrl) + "\" style=\"display:inline-block;background:#0066cc;color:#fff;text-decoration:none;border-radius:999px;padding:11px 22px\">确认邮箱并继续</a></p>" +
        "<p style=\"color:#6e6e73\">如果按钮无法打开，也可以复制下面的链接到浏览器：<br>" + escapeHtml(verificationUrl) + "</p>" +
        "<p style=\"color:#6e6e73\">验证链接 10 分钟内有效。如果不是你本人操作，可以忽略此邮件。</p></div>",
    });
    await authLog("mailer", "verify-sent", {
      to: email,
      messageId: info.messageId,
      accepted: info.accepted,
      rejected: info.rejected,
      response: info.response,
    });
    return { delivered: true, devLink: undefined };
  } catch (error) {
    const detail = error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : { error: String(error) };
    await authLog("mailer", "verify-failed", { to: email, ...detail });
    return { delivered: false, error: describeMailError(error) };
  }
}

export async function sendPasswordResetEmail({ email, name, resetUrl }: PasswordResetMailInput) {
  const config = mailConfig();
  await authLog("mailer", "reset-start", {
    to: email,
    from: config.from,
    host: config.host,
    port: config.port,
    ready: config.ready,
    resetUrl,
  });

  if (!config.ready) {
    await authLog("mailer", "reset-skipped-config", { to: email });
    return { delivered: false };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.port === 465,
      auth: { user: config.user, pass: config.password },
    });
    const info = await transporter.sendMail({
      from: config.from,
      to: email,
      subject: "EMC 重置密码",
      text: "你好，" + name + "。请打开以下链接重置 EMC 密码：\n" + resetUrl + "\n链接 10 分钟内有效。",
      html:
        "<div style=\"font-family:Arial,Helvetica,sans-serif;line-height:1.7;color:#1d1d1f\">" +
        "<p>你好，" + escapeHtml(name) + "。</p>" +
        "<p>我们收到了重置 EMC 密码的请求，请点击下面的按钮继续：</p>" +
        "<p><a href=\"" + escapeHtml(resetUrl) + "\" style=\"display:inline-block;background:#0066cc;color:#fff;text-decoration:none;border-radius:999px;padding:11px 22px\">重置密码</a></p>" +
        "<p style=\"color:#6e6e73\">链接 10 分钟内有效。如果不是你本人操作，可以忽略此邮件。</p></div>",
    });
    await authLog("mailer", "reset-sent", {
      to: email,
      messageId: info.messageId,
      accepted: info.accepted,
      rejected: info.rejected,
      response: info.response,
    });
    return { delivered: true };
  } catch (error) {
    const detail = error instanceof Error ? { name: error.name, message: error.message } : { error: String(error) };
    await authLog("mailer", "reset-failed", { to: email, ...detail });
    return { delivered: false, error: describeMailError(error) };
  }
}
