// Points: the game's reward, kept in the app (no token, nothing sent to the chain, no POT spent).
// After midnight UTC the day's Challenge of the Day board is paid by place (see SHARD_PRIZES) plus a 7 day streak bonus.
// 1,000 points redeem one Portal (lib/redeem.ts). Every credit is guarded per wallet and day, so a day can never pay twice.
import { rankCotd, type CotdEntry, type RecordStore } from "./records";
import { addDays } from "./salt";
import { planPlaces, streakBonus, type Held } from "./shardAward";
import { REDEEM_PRICE } from "./redeemMessage";
import type { Kv } from "./shardKv";

export const POINTS_START = "2026-12-16"; // first day that earns points
export const WAIVER_DAYS = 7; // for these first days nobody needs an earlier ranked try, then the rule switches on
export const LOG_KEEP = 30;

export const balanceKey = (wallet: string) => `points:bal:${wallet.toLowerCase()}`;
export const logKey = (wallet: string) => `points:log:${wallet.toLowerCase()}`;
export const awardKey = (date: string) => `points:award:${date}`;
export const heldKey = (date: string) => `points:held:${date}`;
export const datesKey = "points:dates";
const paidKey = (date: string, wallet: string) => `points:paid:${date}:${wallet.toLowerCase()}`;

export type PointsRow = { place: number; wallet: string; amount: number; bonus: number; seconds: number };
export type PointsDay = { date: string; rows: PointsRow[]; held: Held[]; at: number };
export type PointsLogEntry = { date: string; place: number; amount: number; bonus: number } | { date: string; redeemed: number; spent: number };

export const waiverActive = (date: string) => date >= POINTS_START && date < addDays(POINTS_START, WAIVER_DAYS);

export async function pointsOf(kv: Kv, wallet: string): Promise<number> {
  return Math.max(0, Number((await kv.get(balanceKey(wallet))) ?? 0) || 0);
}

export async function pointsLog(kv: Kv, wallet: string): Promise<PointsLogEntry[]> {
  try {
    return JSON.parse((await kv.get(logKey(wallet))) ?? "[]");
  } catch {
    return [];
  }
}

async function pushLog(kv: Kv, wallet: string, e: PointsLogEntry) {
  const log = await pointsLog(kv, wallet);
  await kv.set(logKey(wallet), JSON.stringify([...log, e].slice(-LOG_KEEP)));
}

// Takes n points if the wallet has them. Safe when two requests arrive together: the second one is refused.
export async function spendPoints(kv: Kv, wallet: string, n: number): Promise<boolean> {
  const left = await kv.incrby(balanceKey(wallet), -n);
  if (left < 0) {
    await kv.incrby(balanceKey(wallet), n);
    return false;
  }
  return true;
}
export async function refundPoints(kv: Kv, wallet: string, n: number) {
  await kv.incrby(balanceKey(wallet), n);
}
export const logRedeem = (kv: Kv, wallet: string, date: string, portal: number) => pushLog(kv, wallet, { date, redeemed: portal, spent: REDEEM_PRICE });

// How many days in a row, just before `date`, this wallet cleared the ranked board. Only clears count (not losses),
// and only days from POINTS_START on. It is not capped at 6, so day 8, 9 and 10 are not paid again.
export async function streakBefore(store: Pick<RecordStore, "cotdEntry">, wallet: string, date: string, maxDays = 400): Promise<number> {
  let n = 0;
  for (let i = 1; i <= maxDays; i++) {
    const d = addDays(date, -i);
    if (d < POINTS_START) break;
    const e = await store.cotdEntry(d, wallet).catch(() => null);
    if (e?.won !== true) break;
    n++;
  }
  return n;
}

export type PointsDeps = {
  store: RecordStore;
  kv: Kv;
  now?: () => number;
  safeTiles: (e: CotdEntry) => Promise<number>;
  playedBefore: (wallet: string, date: string) => Promise<boolean>;
  streakBefore: (wallet: string, date: string) => Promise<number>;
};
export type PointsOutcome = { status: "no-winner"; date: string } | { status: "paid"; day: PointsDay } | { status: "failed"; date: string; error: string };

export async function awardPointsDay(deps: PointsDeps, date: string): Promise<PointsOutcome> {
  if (date < POINTS_START) return { status: "no-winner", date };
  const ranked = rankCotd(await deps.store.cotdEntries(date));
  if (ranked.length === 0) return { status: "no-winner", date };
  try {
    const plan = await planPlaces(ranked, date, { safeTiles: deps.safeTiles, hasHistory: (w) => deps.playedBefore(w, date) }, { waiveHistory: waiverActive(date) });
    const rows: PointsRow[] = [];
    for (const p of plan.paid) {
      const bonus = streakBonus(await deps.streakBefore(p.entry.wallet, date));
      rows.push({ place: p.place, wallet: p.entry.wallet.toLowerCase(), amount: p.amount, bonus, seconds: p.entry.seconds! });
    }
    // Credit each wallet once. A rerun of the same day skips anyone already paid.
    for (const r of rows) {
      const total = r.amount + r.bonus;
      if (!(await deps.kv.setnx(paidKey(date, r.wallet), String(total)))) continue;
      try {
        await deps.kv.incrby(balanceKey(r.wallet), total);
      } catch (e) {
        await deps.kv.del(paidKey(date, r.wallet)).catch(() => {}); // not credited, so let a rerun pay it
        throw e;
      }
      await pushLog(deps.kv, r.wallet, { date, place: r.place, amount: r.amount, bonus: r.bonus }).catch(() => {}); // the list is only a record
    }
    const day: PointsDay = { date, rows, held: plan.held, at: (deps.now ?? Date.now)() };
    await deps.kv.set(awardKey(date), JSON.stringify(day));
    if (plan.held.length) await deps.kv.set(heldKey(date), JSON.stringify(plan.held));
    const dates: string[] = JSON.parse((await deps.kv.get(datesKey)) ?? "[]");
    if (!dates.includes(date)) await deps.kv.set(datesKey, JSON.stringify([...dates, date].sort()));
    return { status: "paid", day };
  } catch (e) {
    return { status: "failed", date, error: e instanceof Error ? e.message : "Award failed." };
  }
}

export async function recentPointsDays(kv: Kv, n = 7): Promise<PointsDay[]> {
  const dates: string[] = JSON.parse((await kv.get(datesKey)) ?? "[]");
  const out: PointsDay[] = [];
  for (const d of dates.slice(-n).reverse()) {
    const raw = await kv.get(awardKey(d));
    if (raw) out.push(JSON.parse(raw));
  }
  return out;
}
