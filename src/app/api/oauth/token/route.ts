import { NextResponse } from "next/server";
import { consumeAuthorizationCode, findAppByClientId, verifyAppSecret } from "@/lib/oauth-store";
import { authLog } from "@/lib/auth-log";

export const runtime = "nodejs";

function cors(request: Request) {
  const origin = request.headers.get("origin");
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  if (origin) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

async function readTokenBody(request: Request) {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const body = (await request.json()) as Record<string, string>;
    return {
      grantType: body.grant_type || "",
      code: body.code || "",
      redirectUri: body.redirect_uri || "",
      clientId: body.client_id || "",
      clientSecret: body.client_secret || "",
    };
  }
  const form = await request.formData();
  const read = (key: string) => String(form.get(key) || "");
  return {
    grantType: read("grant_type"),
    code: read("code"),
    redirectUri: read("redirect_uri"),
    clientId: read("client_id"),
    clientSecret: read("client_secret"),
  };
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: cors(request) });
}

export async function POST(request: Request) {
  const headers = cors(request);
  try {
    const body = await readTokenBody(request);
    await authLog("oauth-token", "start", { grantType: body.grantType, clientId: body.clientId });
    if (body.grantType !== "authorization_code") {
      return NextResponse.json({ error: "unsupported_grant_type" }, { status: 400, headers });
    }

    const app = await findAppByClientId(body.clientId);
    if (!app || !verifyAppSecret(app, body.clientSecret)) {
      return NextResponse.json({ error: "invalid_client" }, { status: 401, headers });
    }

    const result = await consumeAuthorizationCode({
      code: body.code,
      clientId: body.clientId,
      redirectUri: body.redirectUri,
    });
    if (!result.ok) {
      return NextResponse.json({ error: "invalid_grant" }, { status: 400, headers });
    }

    await authLog("oauth-token", "issued", { clientId: body.clientId, userId: result.userId });
    return NextResponse.json(
      {
        access_token: result.accessToken,
        token_type: "Bearer",
        expires_in: result.expiresIn,
      },
      { headers },
    );
  } catch (error) {
    await authLog("oauth-token", "failed", { message: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: "server_error" }, { status: 500, headers });
  }
}