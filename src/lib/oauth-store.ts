import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { execute, queryRows, toIso, toSqlDate } from "@/lib/db";

const codeWindowMs = 5 * 60 * 1000;
const tokenWindowMs = 30 * 24 * 60 * 60 * 1000;

export type OAuthApp = {
  name: string;
  clientId: string;
  clientSecret: string;
  redirectUris: string[];
  allowEmomcHosts: boolean;
  allowLocalhost: boolean;
};

type OAuthAuthCode = {
  codeHash: string;
  clientId: string;
  userId: string;
  redirectUri: string;
  expiresAt: string;
  consumed: boolean;
};

type OAuthAccessToken = {
  tokenHash: string;
  clientId: string;
  userId: string;
  expiresAt: string;
};

type CodeRow = {
  code_hash: string;
  client_id: string;
  user_id: string;
  redirect_uri: string;
  expires_at: Date | string;
  consumed: number;
};

type TokenRow = {
  token_hash: string;
  client_id: string;
  user_id: string;
  expires_at: Date | string;
};

function hashValue(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function randomSecret() {
  return randomBytes(32).toString("hex");
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const editorClientId = "emc_editor";

function editorOAuthApp(): OAuthApp {
  return {
    name: "EMC Editor",
    clientId: editorClientId,
    clientSecret: "",
    redirectUris: [],
    allowEmomcHosts: false,
    allowLocalhost: true,
  };
}

function mapCode(row: CodeRow): OAuthAuthCode {
  return {
    codeHash: row.code_hash,
    clientId: row.client_id,
    userId: row.user_id,
    redirectUri: row.redirect_uri,
    expiresAt: toIso(row.expires_at),
    consumed: Boolean(row.consumed),
  };
}

function mapToken(row: TokenRow): OAuthAccessToken {
  return {
    tokenHash: row.token_hash,
    clientId: row.client_id,
    userId: row.user_id,
    expiresAt: toIso(row.expires_at),
  };
}

async function ensureSelfApp(): Promise<OAuthApp> {
  return {
    name: "EMC Self",
    clientId: process.env.OAUTH_CLIENT_ID || "emc_self_" + randomBytes(8).toString("hex"),
    clientSecret: process.env.OAUTH_CLIENT_SECRET || randomSecret(),
    redirectUris: (process.env.OAUTH_REDIRECT_URIS || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
    allowEmomcHosts: true,
    allowLocalhost: true,
  };
}

export async function findAppByClientId(clientId: string) {
  if (clientId === editorClientId) return editorOAuthApp();
  const app = await ensureSelfApp();
  return app.clientId === clientId ? app : null;
}

export function verifyAppSecret(app: OAuthApp, secret: string) {
  if (!app.clientSecret) return secret === "" || secret === editorClientId;
  return safeEqual(hashValue(app.clientSecret), hashValue(secret));
}

export function appAllowsRedirect(app: OAuthApp, redirectUri: string) {
  try {
    const url = new URL(redirectUri);
    if (url.username || url.password || url.hash) return false;
    if (app.redirectUris.includes(redirectUri)) return true;
    if (app.allowLocalhost && url.protocol === "http:" && /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url.host)) {
      return true;
    }
    if (app.allowEmomcHosts && url.protocol === "https:" && /(^|\.)emomc\.cn$/i.test(url.hostname)) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function issueAuthorizationCode(input: { clientId: string; userId: string; redirectUri: string }) {
  await execute("DELETE FROM oauth_codes WHERE expires_at <= UTC_TIMESTAMP(3) OR consumed = 1");
  const code = randomSecret();
  await execute(
    "INSERT INTO oauth_codes (code_hash, client_id, user_id, redirect_uri, expires_at, consumed) VALUES (?, ?, ?, ?, ?, 0)",
    [hashValue(code), input.clientId, input.userId, input.redirectUri, toSqlDate(new Date(Date.now() + codeWindowMs).toISOString())],
  );
  return code;
}

export async function consumeAuthorizationCode(input: { code: string; clientId: string; redirectUri: string }) {
  const codeHash = hashValue(input.code);
  const rows = await queryRows<CodeRow>("SELECT * FROM oauth_codes WHERE code_hash = ? LIMIT 1", [codeHash]);
  const record = rows[0] ? mapCode(rows[0]) : null;
  if (!record || record.consumed) return { ok: false as const, reason: "invalid" as const };
  if (record.clientId !== input.clientId || record.redirectUri !== input.redirectUri) {
    return { ok: false as const, reason: "mismatch" as const };
  }
  if (Date.parse(record.expiresAt) <= Date.now()) {
    return { ok: false as const, reason: "expired" as const };
  }

  await execute("UPDATE oauth_codes SET consumed = 1 WHERE code_hash = ?", [codeHash]);
  await execute("DELETE FROM oauth_tokens WHERE expires_at <= UTC_TIMESTAMP(3)");
  const token = randomSecret();
  await execute("INSERT INTO oauth_tokens (token_hash, client_id, user_id, expires_at) VALUES (?, ?, ?, ?)", [
    hashValue(token),
    record.clientId,
    record.userId,
    toSqlDate(new Date(Date.now() + tokenWindowMs).toISOString()),
  ]);
  return { ok: true as const, accessToken: token, userId: record.userId, expiresIn: tokenWindowMs / 1000 };
}

export async function findAccessToken(token: string) {
  const rows = await queryRows<TokenRow>("SELECT * FROM oauth_tokens WHERE token_hash = ? LIMIT 1", [hashValue(token)]);
  const record = rows[0] ? mapToken(rows[0]) : null;
  if (!record) return null;
  if (Date.parse(record.expiresAt) <= Date.now()) return null;
  return record;
}

export async function getSelfOAuthApp() {
  return ensureSelfApp();
}
