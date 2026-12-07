import { NextResponse } from "next/server";
import { getPublicAppUrl } from "@/lib/auth-url";

export async function readAuthBody(request: Request) {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const data = (await request.json()) as Record<string, unknown>;
    return {
      type: "json" as const,
      data: {
        name: String(data.name || ""),
        email: String(data.email || ""),
        password: String(data.password || ""),
        confirmPassword: String(data.confirmPassword || ""),
        token: String(data.token || ""),
        currentPassword: String(data.currentPassword || ""),
        newPassword: String(data.newPassword || ""),
        next: String(data.next || ""),
      },
    };
  }

  const form = await request.formData();
  const read = (key: string) => {
    const value = form.get(key);
    return typeof value === "string" ? value : "";
  };
  return {
    type: "form" as const,
    data: {
      name: read("name"),
      email: read("email"),
      password: read("password"),
      confirmPassword: read("confirmPassword"),
      token: read("token"),
      currentPassword: read("currentPassword"),
      newPassword: read("newPassword"),
      next: read("next"),
    },
  };
}

export function isFormSubmit(request: Request, type: "json" | "form") {
  if (type === "form") return true;
  const accept = request.headers.get("accept") || "";
  return accept.includes("text/html") && !accept.includes("application/json");
}

export function authRedirect(request: Request, path: string) {
  return NextResponse.redirect(new URL(path, getPublicAppUrl(request) + "/"), 303);
}