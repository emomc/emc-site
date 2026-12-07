import { NextResponse } from "next/server";
import { authLog, requestMeta } from "@/lib/auth-log";
import { authRedirect, isFormSubmit, readAuthBody } from "@/lib/auth-form";
import { registerAccount } from "@/lib/auth-register";

export const runtime = "nodejs";

export async function POST(request: Request) {
  await authLog("register", "start", requestMeta(request));
  try {
    const body = await readAuthBody(request);
    await authLog("register", "payload", {
      type: body.type,
      name: body.data.name,
      email: body.data.email,
      hasPassword: Boolean(body.data.password),
      passwordLength: body.data.password.length,
    });

    const result = await registerAccount(body.data, request);
    if (isFormSubmit(request, body.type)) {
      if (!result.ok && result.code === "MAIL_FAILED") {
        return authRedirect(request, "/verify-email?status=mail&email=" + encodeURIComponent(result.email || body.data.email));
      }
      if (!result.ok) {
        return authRedirect(request, "/register?error=" + encodeURIComponent(result.message) + "&email=" + encodeURIComponent(result.email || body.data.email));
      }
      return authRedirect(request, "/verify-email?sent=1&email=" + encodeURIComponent(result.email));
    }

    if (!result.ok) {
      return NextResponse.json({ message: result.message, email: result.email, code: result.code }, { status: result.status });
    }
    return NextResponse.json(
      {
        message: result.message,
        email: result.email,
        delivered: result.delivered,
      },
      { status: result.status },
    );
  } catch (error) {
    const detail = error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : { error: String(error) };
    await authLog("register", "failed", detail);
    console.error("[EMC auth] register failed", error);
    const bodyType = (request.headers.get("content-type") || "").includes("application/json") ? "json" : "form";
    if (isFormSubmit(request, bodyType)) {
      return authRedirect(request, "/register?error=" + encodeURIComponent("注册服务暂时不可用，请稍后再试。"));
    }
    return NextResponse.json({ message: "注册服务暂时不可用，请稍后再试。" }, { status: 500 });
  }
}