import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { createEmailBind, validatePassword } from "@/lib/auth-store";
import { buildAuthUrl } from "@/lib/auth-url";
import { sendVerificationEmail } from "@/lib/mailer";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ message: "请先登录。" }, { status: 401 });
    const body = (await request.json()) as { email?: string; password?: string; confirmPassword?: string };
    const email = (body.email || "").trim().toLowerCase();
    const password = body.password || "";
    if (password !== (body.confirmPassword || "")) {
      return NextResponse.json({ message: "两次输入的密码不一致。" }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ message: "请输入有效的邮箱地址。" }, { status: 400 });
    }
    const passwordCheck = validatePassword(password);
    if (!passwordCheck.ok) return NextResponse.json({ message: passwordCheck.message }, { status: 400 });

    const created = await createEmailBind(user.id, email, passwordCheck.password);
    if (!created.ok) return NextResponse.json({ message: created.message }, { status: 409 });

    const verificationUrl = buildAuthUrl(request, "/verify-email", "token", created.token);
    const mail = await sendVerificationEmail({
      email,
      name: user.name,
      verificationUrl,
      purpose: "bind",
    });
    if (!mail.delivered) {
      return NextResponse.json({ message: mail.error || "确认邮件发送失败，请稍后重试。", email }, { status: 400 });
    }
    return NextResponse.json({ message: "确认邮件已发送。请在 10 分钟内打开邮件，完成邮箱绑定。", email });
  } catch (error) {
    console.error("[EMC auth] bind email failed", error);
    return NextResponse.json({ message: "绑定邮箱失败，请稍后再试。" }, { status: 500 });
  }
}
