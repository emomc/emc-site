import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";

const logDirectory = path.join(process.cwd(), ".data");
const logFile = path.join(logDirectory, "auth-debug.log");

export type AuthLogEntry = {
  t: string;
  scope: string;
  event: string;
  data?: Record<string, unknown>;
};

export function requestMeta(request: Request) {
  return {
    url: request.url,
    method: request.method,
    host: request.headers.get("host"),
    origin: request.headers.get("origin"),
    referer: request.headers.get("referer"),
    userAgent: request.headers.get("user-agent"),
    contentType: request.headers.get("content-type"),
  };
}

export async function authLog(scope: string, event: string, data?: Record<string, unknown>) {
  const entry: AuthLogEntry = {
    t: new Date().toISOString(),
    scope,
    event,
    data,
  };
  console.log("[EMC auth]", scope, event, data ? JSON.stringify(data) : "");
  try {
    await mkdir(logDirectory, { recursive: true });
    await appendFile(logFile, JSON.stringify(entry) + "\n", "utf8");
  } catch (error) {
    console.error("[EMC auth] failed to write debug log", error);
  }
}

export async function readAuthLogs(limit = 80) {
  try {
    const raw = await readFile(logFile, "utf8");
    const lines = raw.trim().split(/\n+/).filter(Boolean);
    return lines.slice(-limit).map((line) => {
      try {
        return JSON.parse(line) as AuthLogEntry;
      } catch {
        return { t: "", scope: "raw", event: line };
      }
    });
  } catch {
    return [] as AuthLogEntry[];
  }
}
