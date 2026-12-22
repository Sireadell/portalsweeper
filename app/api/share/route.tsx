import { cardCache, dayIsOver, parseShareParams } from "@/lib/share";
import { utcToday } from "@/lib/salt";
import { drawCard } from "./card";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

// The share picture. Whether the person shows is decided here from the clock: a clear dated today stays covered until
// the UTC day is over, whatever else the link says.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const p = parseShareParams({ token: q.get("token"), date: q.get("date"), time: q.get("time") });
  const now = Date.now();
  if (!p || p.date > utcToday(new Date(now))) return new Response("Bad card link.", { status: 400, headers: NO_STORE });
  try {
    const open = dayIsOver(p.date, now);
    const card = await drawCard(p, open);
    return new Response(new Uint8Array(card), { headers: { "Content-Type": "image/jpeg", "Cache-Control": cardCache(open, p.date) } });
  } catch (e) {
    console.error("share card failed:", e instanceof Error ? e.message : e);
    return new Response("Could not make the card.", { status: 500, headers: NO_STORE });
  }
}
