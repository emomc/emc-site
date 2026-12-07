import {
  SearchProviderHttpError,
  SearchProviderNotConfiguredError,
  SearchResponseTooLargeError,
  getConfiguredSearchProvider,
  searchDianping,
} from "@/lib/dianping-search";
import { getDianpingSearchApiToken, isBearerTokenAuthorized } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonResponse(value: unknown, status = 200) {
  return Response.json(value, {
    status,
    headers: {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

function errorResponse(status: number, message: string, online = false) {
  return jsonResponse({
    online,
    searchSucceeded: false,
    provider: getConfiguredSearchProvider(),
    error: message,
    searchedAt: new Date().toISOString(),
    resultCount: 0,
    results: [],
  }, status);
}

export async function GET(request: Request) {
  const accessToken = getDianpingSearchApiToken();
  if (!accessToken) {
    return errorResponse(503, "Dianping search API is not configured.");
  }
  if (!isBearerTokenAuthorized(request, accessToken)) {
    return jsonResponse({ error: "Unauthorized." }, 401);
  }

  const params = new URL(request.url).searchParams;
  const keyword = (params.get("keyword") || "").trim();
  const city = (params.get("city") || "呼和浩特").trim();
  const rawLimit = params.get("limit");
  const limit = rawLimit === null ? 5 : Number(rawLimit);

  if (!keyword || keyword.length > 80) {
    return errorResponse(400, "keyword is required and must be 1-80 characters.");
  }
  if (!city || city.length > 80) {
    return errorResponse(400, "city must be 1-80 characters.");
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 10) {
    return errorResponse(400, "limit must be an integer from 1 to 10.");
  }

  try {
    return jsonResponse(await searchDianping({ city, keyword, limit }));
  } catch (error) {
    if (error instanceof SearchProviderNotConfiguredError) {
      return errorResponse(503, "Configure SEARCHAPI_API_KEY or SEARXNG_BASE_URL.");
    }
    if (error instanceof SearchProviderHttpError) {
      return errorResponse(502, `Search provider returned HTTP ${error.status}.`, true);
    }
    if (error instanceof SearchResponseTooLargeError) {
      return errorResponse(502, "Search provider response exceeded the 1 MB limit.", true);
    }
    return errorResponse(502, "Could not reach the live search provider.");
  }
}
