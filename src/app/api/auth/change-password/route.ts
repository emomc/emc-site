import { NextResponse } from "next/server";
import { authenticateUser, changePassword, findUserById, validatePassword } from "@/lib/auth-store";
import { getCurrentUser } from "@/lib/auth-session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ message: "请先登录。" }, { status: 401 });
    }

    const body = (await request.json()) as { currentPassword?: string; newPassword?: string };
    const currentPassword = body.currentPassword || "";
    const validation = validatePassword(body.newPassword || "");
    if (!validation.ok) {
      return NextResponse.json({ message: validation.message }, { status: 400 });
    }

    const fullUser = await findUserById(user.id);
    if (!fullUser) return NextResponse.json({ message: "请先登录。" }, { status: 401 });
    if (fullUser.passwordLogin) {
      const authenticatedUser = await authenticateUser(fullUser.email, currentPassword);
      if (!authenticatedUser || authenticatedUser.id !== fullUser.id) {
        return NextResponse.json({ message: "当前密码不正确。" }, { status: 400 });
      }
    }

    await changePassword(user.id, validation.password);
    return NextResponse.json({ message: "密码已更新，下次登录请使用新密码。" });
  } catch (error) {
    console.error("[EMC auth] change password failed", error);
    return NextResponse.json({ message: "密码修改失败，请稍后再试。" }, { status: 500 });
  }
}
