export function getPublicAppUrl(request?: Request) {
  const configuredUrl = process.env.APP_URL?.trim();
  if (configuredUrl) {
    return configuredUrl.replace(/\/+$/, "");
  }

  if (request) {
    const host = (request.headers.get("x-forwarded-host") || request.headers.get("host") || "").split(",")[0].trim();
    const protocol = (request.headers.get("x-forwarded-proto") || "https").split(",")[0].trim();
    if (host && !/^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(host)) {
      return protocol + "://" + host;
    }
  }

  return "https://www.emomc.cn";
}

export function buildAuthUrl(request: Request, pathname: string, parameter: string, value: string) {
  const url = new URL(pathname, getPublicAppUrl(request) + "/");
  url.searchParams.set(parameter, value);
  return url.toString();
}
export function safeNextPath(value?: string | null) {
  if (!value) return "/account";
  if (!value.startsWith("/")) return "/account";
  if (value.startsWith("//")) return "/account";
  return value;
}
