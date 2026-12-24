import { NextResponse } from "next/server";
import type { NudgeResult } from "@/lib/nudge";

/** Runs a reminder job for Vercel Cron. A run that could not read its data, or that
 * reached nobody because of errors, answers 500, so it shows red. Dead addresses are only cleaned up. */
export async function runNudgeCron(
  req: Request,
  name: string,
  send: () => Promise<NudgeResult & { errors: string[] }>
): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await send();
    const errors = [...summary.errors, ...summary.push.errors, ...summary.webPush.errors];
    if (errors.length > 0) console.error(`${name}:`, errors.join("; "));
    const reached = summary.push.sent + summary.webPush.sent > 0;
    const cleaned = summary.push.invalidTokens.length + summary.webPush.expiredEndpoints.length > 0;
    const failed = summary.errors.length > 0 || (errors.length > 0 && !reached && !cleaned);
    return NextResponse.json(summary, { status: failed ? 500 : 200 });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : `${name} failed`;
    console.error(`${name}:`, message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
