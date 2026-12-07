const MAX_RESPONSE_BYTES = 1024 * 1024;

type JsonRecord = Record<string, unknown>;

export interface DianpingSearchInput {
  city: string;
  keyword: string;
  limit: number;
}

export interface DianpingSearchResult {
  title: string;
  url: string;
  snippet: string;
}

export interface DianpingSearchResponse {
  online: true;
  searchSucceeded: true;
  provider: "SearchApi.io (Baidu)" | "SearXNG";
  city: string;
  keyword: string;
  query: string;
  searchedAt: string;
  resultCount: number;
  results: DianpingSearchResult[];
}

export class SearchProviderNotConfiguredError extends Error {}

export class SearchProviderHttpError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Search provider returned HTTP ${status}`);
    this.status = status;
  }
}

export class SearchResponseTooLargeError extends Error {}

export function getConfiguredSearchProvider() {
  if (process.env.SEARCHAPI_API_KEY?.trim()) return "SearchApi.io (Baidu)";
  if (process.env.SEARXNG_BASE_URL?.trim()) return "SearXNG";
  return "未配置";
}

function getSearxngEndpoint() {
  const configuredUrl = process.env.SEARXNG_BASE_URL?.trim();
  if (!configuredUrl) throw new SearchProviderNotConfiguredError();

  let baseUrl: URL;
  try {
    baseUrl = new URL(configuredUrl);
  } catch {
    throw new SearchProviderNotConfiguredError();
  }

  const localHosts = new Set(["127.0.0.1", "localhost", "[::1]"]);
  if (
    (baseUrl.protocol !== "https:" && !(baseUrl.protocol === "http:" && localHosts.has(baseUrl.hostname))) ||
    baseUrl.username ||
    baseUrl.password ||
    baseUrl.search ||
    baseUrl.hash
  ) {
    throw new SearchProviderNotConfiguredError();
  }

  return new URL("/search", baseUrl);
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function normalizeDianpingUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return;
  try {
    const url = new URL(value);
    const validHostname =
      url.hostname === "dianping.com" || url.hostname.endsWith(".dianping.com");
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      !validHostname ||
      url.username ||
      url.password ||
      url.port ||
      !url.pathname.startsWith("/shop/")
    ) {
      return;
    }
    url.protocol = "https:";
    return url.toString();
  } catch {
    return;
  }
}

function parseDianpingResults(rawResults: unknown, limit: number) {
  if (!Array.isArray(rawResults)) return [];
  return rawResults.flatMap((item) => {
    if (!isRecord(item)) return [];
    const resultUrl = normalizeDianpingUrl(item.link ?? item.url);
    if (!resultUrl) return [];
    const title = text(item.title, 300);
    if (!title) return [];
    return [{
      title,
      url: resultUrl,
      snippet: text(item.snippet ?? item.content, 1200),
    }];
  }).slice(0, limit);
}

async function readLimitedText(response: Response) {
  const declaredLength = Number(response.headers.get("content-length") || 0);
  if (declaredLength > MAX_RESPONSE_BYTES) {
    await response.body?.cancel();
    throw new SearchResponseTooLargeError();
  }

  if (!response.body) return "";

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_RESPONSE_BYTES) {
      await reader.cancel();
      throw new SearchResponseTooLargeError();
    }
    chunks.push(value);
  }

  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(output);
}

async function searchWithSearchApi(query: string, limit: number) {
  const apiKey = process.env.SEARCHAPI_API_KEY?.trim();
  if (!apiKey) throw new SearchProviderNotConfiguredError();

  const url = new URL("https://www.searchapi.io/api/v1/search");
  url.searchParams.set("engine", "baidu");
  url.searchParams.set("q", query);
  url.searchParams.set("num", String(Math.min(limit * 5, 50)));
  url.searchParams.set("ct", "1");

  const response = await fetch(url, {
    headers: {
      accept: "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    await response.body?.cancel();
    throw new SearchProviderHttpError(response.status);
  }

  const payload: unknown = JSON.parse(await readLimitedText(response));
  const rawResults = isRecord(payload) ? payload.organic_results : [];
  return parseDianpingResults(rawResults, limit);
}

async function searchWithSearxng(query: string, limit: number) {
  const url = getSearxngEndpoint();
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("language", "zh-CN");
  url.searchParams.set("safesearch", "1");
  url.searchParams.set("pageno", "1");
  url.searchParams.set("engines", "360search");

  const response = await fetch(url, {
    headers: { accept: "application/json" },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    await response.body?.cancel();
    throw new SearchProviderHttpError(response.status);
  }

  const payload: unknown = JSON.parse(await readLimitedText(response));
  const rawResults = isRecord(payload) ? payload.results : [];
  return parseDianpingResults(rawResults, limit);
}

export async function searchDianping(input: DianpingSearchInput): Promise<DianpingSearchResponse> {
  const query = `site:dianping.com/shop/ ${input.city} ${input.keyword} 大众点评`;
  const searchApiKey = process.env.SEARCHAPI_API_KEY?.trim();
  const provider = searchApiKey ? "SearchApi.io (Baidu)" : "SearXNG";
  const results = searchApiKey
    ? await searchWithSearchApi(query, input.limit)
    : await searchWithSearxng(query, input.limit);

  return {
    online: true,
    searchSucceeded: true,
    provider,
    city: input.city,
    keyword: input.keyword,
    query,
    searchedAt: new Date().toISOString(),
    resultCount: results.length,
    results,
  };
}
