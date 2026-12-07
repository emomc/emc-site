import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { unbindQqAccount } from "@/lib/auth-store";

export const runtime = "nodejs";

export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ message: "请先登录。" }, { status: 401 });
    const result = await unbindQqAccount(user.id);
    if (!result.ok) return NextResponse.json({ message: result.message }, { status: 400 });
    return NextResponse.json({ message: "已解除 QQ 绑定。头像仍会保留。" });
  } catch (error) {
    console.error("[EMC auth] unbind qq failed", error);
    return NextResponse.json({ message: "解除绑定失败，请稍后再试。" }, { status: 500 });
  }
}
