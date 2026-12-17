import { NextResponse } from "next/server";
import { getKv } from "@/lib/shardKv";
import { SHARD_PRIZES, STREAK_BONUS, STREAK_EVERY, MAX_SHARD_PER_DAY } from "@/lib/shardAward";
import { POINTS_START, WAIVER_DAYS, pointsLog, pointsOf, recentPointsDays } from "@/lib/points";
import { REDEEMS_PER_DAY, REDEEM_PRICE } from "@/lib/redeem";
import { mintedPortalIds } from "@/lib/shardChain";
import { redeemEnabled } from "@/lib/mode";
import { reconcileRedeems } from "@/lib/redeem";
import { portalOwnerOf } from "@/lib/shardChain";
import { mappedAccount } from "@/lib/native";
import { refundPoints } from "@/lib/points";
import { addDays, utcToday } from "@/lib/salt";
import { isWallet } from "@/lib/walletId";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

// The chain is read at most once a minute, however many people open the page.
let mintedCache: { at: number; ids: number[] } | null = null;
async function cachedMinted() {
  if (mintedCache && Date.now() - mintedCache.at < 60_000) return mintedCache.ids;
  const ids = await mintedPortalIds();
  mintedCache = { at: Date.now(), ids };
  return ids;
}

async function safe<T>(f: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await f();
  } catch {
    return fallback;
  }
}

// What the points page shows: the ladder, recent days, which Portals are taken, and (with ?address=0x..) that wallet's points.
export async function GET(req: Request) {
  const address = new URL(req.url).searchParams.get("address");
  const wallet = isWallet(address) ? address : null;
  const kv = getKv();
  // Settle any stuck redeem older than 10 minutes, so a refund does not wait for the daily run.
  await safe(() => reconcileRedeems({ kv, portalOwner: portalOwnerOf, refund: (w, n) => refundPoints(kv, w, n), ownerIs: (o, w) => o === mappedAccount(w) }), null);
  const [balance, log, days, minted, today] = await Promise.all([
    wallet ? safe(() => pointsOf(kv, wallet), null) : Promise.resolve(null),
    wallet ? safe(() => pointsLog(kv, wallet), []) : Promise.resolve([]),
    safe(() => recentPointsDays(kv, 7), []),
    safe(cachedMinted, null),
    safe(async () => Number((await kv.get(`redeem:day:${utcToday()}`)) ?? 0), 0),
  ]);
  return NextResponse.json(
    {
      price: REDEEM_PRICE,
      ladder: SHARD_PRIZES,
      maxPerDay: MAX_SHARD_PER_DAY,
      streakEvery: STREAK_EVERY,
      streakBonus: STREAK_BONUS,
      startsOn: POINTS_START,
      earlierTryNeededFrom: addDays(POINTS_START, WAIVER_DAYS),
      balance,
      log: log.slice(-10).reverse(),
      redeemOpen: redeemEnabled(),
      redeemsToday: today,
      redeemsPerDay: REDEEMS_PER_DAY,
      minted,
      days: days.map((d) => ({ date: d.date, rows: d.rows.map((r) => ({ place: r.place, wallet: r.wallet, amount: r.amount, bonus: r.bonus })) })),
    },
    { headers: NO_STORE },
  );
}
