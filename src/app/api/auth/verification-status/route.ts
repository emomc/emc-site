import { NextResponse } from "next/server";
import { getVerificationStatus } from "@/lib/auth-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const email = (new URL(request.url).searchParams.get("email") || "").trim();
  if (!email.includes("@") || !email.includes(".")) {
    return NextResponse.json({ status: "none", expiresAt: null });
  }
  const result = await getVerificationStatus(email);
  return NextResponse.json(result);
}
