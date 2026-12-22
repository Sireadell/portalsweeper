import { NextResponse } from "next/server";
import { dailyCommit, getDailySalt, isValidDate, utcToday } from "../../../lib/salt";
import { triesClosed } from "../../../lib/cotd";

export const dynamic = "force-dynamic";

// Fingerprint any time; the salt itself only once the UTC day and its last ranked tries are over.
export async function GET(req: Request) {
  const date = new URL(req.url).searchParams.get("date") ?? utcToday();
  if (!isValidDate(date)) return NextResponse.json({ error: "Use a date like 2026-10-20." }, { status: 400 });
  const body: { date: string; commit: string; salt?: string; revealed: boolean } = {
    date,
    commit: dailyCommit(date),
    revealed: triesClosed(date, Date.now()),
  };
  if (body.revealed) body.salt = getDailySalt(date);
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
