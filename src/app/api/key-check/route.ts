import { NextResponse } from "next/server";
import { keyFingerprint } from "@/lib/sealed";

export const dynamic = "force-dynamic";

/** For scripts/encrypt-data.ts, which must not encrypt with another key than this deployment has. */
export function GET() {
  return NextResponse.json({ fingerprint: keyFingerprint() });
}
