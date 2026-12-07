import { NextResponse } from "next/server";
import { findAccessToken, findAppByClientId } from "@/lib/oauth-store";
import { findUserById, toPublicUser } from "@/lib/auth-store";

export const runtime = "nodejs";

function cors(origin: string | null) {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
  };
  if (origin) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: cors(request.headers.get("origin")) });
}

export async function GET(request: Request) {
  const headers = cors(request.headers.get("origin"));
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ error: "invalid_token" }, { status: 401, headers });
  }

  const record = await findAccessToken(token);
  if (!record) {
    return NextResponse.json({ error: "invalid_token" }, { status: 401, headers });
  }

  const app = await findAppByClientId(record.clientId);
  const user = await findUserById(record.userId);
  if (!app || !user) {
    return NextResponse.json({ error: "invalid_token" }, { status: 401, headers });
  }

  const profile = toPublicUser(user);
  const loginMethods = [
    profile.passwordLogin && profile.email ? "password" : "",
    profile.qqBound ? "qq" : "",
  ].filter(Boolean);
  return NextResponse.json(
    {
      id: profile.id,
      name: profile.name,
      email: profile.email,
      role: profile.role,
      email_verified: Boolean(profile.emailVerifiedAt) || profile.qqBound,
      avatar: profile.avatarUrl,
      qq_bound: profile.qqBound,
      login_methods: loginMethods,
      created_at: profile.createdAt,
    },
    { headers },
  );
}
