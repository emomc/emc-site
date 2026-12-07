import { createHash, timingSafeEqual } from "node:crypto";

export function getDianpingSearchApiToken() {
  const token = process.env.DIANPING_SEARCH_API_TOKEN;
  return token && token.length >= 32 ? token : undefined;
}

export function isBearerTokenAuthorized(request: Request, expectedToken: string) {
  const authorization = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(\S+)$/i.exec(authorization);
  if (!match) return false;

  const expectedHash = createHash("sha256").update(expectedToken).digest();
  const providedHash = createHash("sha256").update(match[1]).digest();
  return timingSafeEqual(expectedHash, providedHash);
}
