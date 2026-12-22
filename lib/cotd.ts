import { keccak256, toBytes } from "viem";
import { PORTAL_SUPPLY } from "./types";
import { cotdMessage } from "./cotd-message";
import { addDays, dailyCommit, utcToday } from "./salt";
import { rankCotd, type CotdEntry, type RecordStore, type StoredMove } from "./records";
import { countMoves, endedAt, isRepeat, loadLog, parseMove, playStored, replayLog, sealLoss, toLive, type LiveState } from "./live";
import { perStore, recoverOnce } from "./cache";
import type { GameState } from "./game";
import type { Board } from "./types";
import { isWallet, shortWallet } from "./walletId";

// One unclaimed Portal is featured per UTC day, picked from the date and the public daily commit.
// Anyone can recompute it once the commit is posted: id = keccak256("portal-of-the-day:DATE:COMMIT") mod 500 + 1,
// then step forward past Portals already won on an earlier day and the Portal featured the day before.
// Portals 401 to 500 are kept back as Shard rewards, so the daily pick skips them from RESERVED_FROM on.
// Earlier days are left as they were, so picks already posted still recompute.
export const RESERVED_FROM = "2026-11-05";
export const RESERVED_IDS: readonly number[] = Array.from({ length: 100 }, (_, i) => 401 + i);

export function pickPortalOfDay(date: string, commit: string, takenIn: ReadonlySet<number> = new Set()): number {
  const taken = date >= RESERVED_FROM ? new Set([...takenIn, ...RESERVED_IDS]) : takenIn;
  const h = BigInt(keccak256(toBytes(`portal-of-the-day:${date}:${commit}`)));
  let id = Number(h % BigInt(PORTAL_SUPPLY)) + 1;
  for (let i = 0; i < PORTAL_SUPPLY && taken.has(id); i++) id = (id % PORTAL_SUPPLY) + 1;
  return id;
}

// Once a day's Portal is stored it never changes, so it only has to be read once.
const picked = perStore<number>(16);

export async function portalOfDay(store: RecordStore, date: string): Promise<number> {
  const known = picked(store).get(date) ?? (await store.featuredGet(date));
  if (known) {
    picked(store).set(date, known);
    return known;
  }
  const taken = new Set((await store.claimList()).filter((c) => c.date < date).map((c) => c.tokenId));
  const prev = await store.featuredGet(addDays(date, -1));
  if (prev) taken.add(prev);
  return store.featuredSet(date, pickPortalOfDay(date, dailyCommit(date), taken));
}

export function nextUtcMidnight(now: Date = new Date()): number {
  return Date.parse(`${addDays(utcToday(now), 1)}T00:00:00Z`);
}

export { cotdMessage };

export { shortWallet };

export type CotdDeps = {
  store: RecordStore;
  now?: () => number;
  recover?: (message: string, signature: string) => Promise<string>;
  // Called once when a ranked try ends, so a broadcast of it can start its countdown.
  onEnd?: (date: string, wallet: string, at: number) => Promise<void> | void;
};

export type CotdError = { ok: false; status: number; error: string };

const recoverDefault = (message: string, signature: string) => recoverOnce(message, signature);

// A try started before midnight may finish just after it, but the day's secret gives every mine away. So the last
// tries get ten minutes, and the secret comes out when they close, never before.
export const LAST_TRIES_MS = 10 * 60_000;
export const triesClosed = (date: string, now: number) => now >= Date.parse(`${addDays(date, 1)}T00:00:00Z`) + LAST_TRIES_MS;

async function whoSigned(deps: CotdDeps, address: unknown, signature: unknown, date: string): Promise<string | CotdError> {
  if (typeof address !== "string" || typeof signature !== "string" || !isWallet(address))
    return { ok: false, status: 400, error: "Connect your wallet and sign to play." };
  try {
    const who = await (deps.recover ?? recoverDefault)(cotdMessage(date), signature);
    if (who.toLowerCase() !== address.toLowerCase()) return { ok: false, status: 401, error: "That signature does not match your wallet." };
    return who.toLowerCase();
  } catch {
    return { ok: false, status: 401, error: "Could not read that signature." };
  }
}

// Builds the real board for a Portal on a day (server only: it needs the daily salt).
// On fair days (lib/fairBoard.ts) every wallet gets the same board, turned over one of four ways. Before that each
// wallet got a layout of its own.
export type BoardFor = (tokenId: number, date: string, wallet?: string) => Promise<Board>;

const gameKey = (date: string, wallet: string) => `cotd:${date}:${wallet}`;
// The key a ranked try's move log is stored under, so the award job can fingerprint the winner's own moves.
export const cotdGameKey = gameKey;

// Ranked tries being played right now, so a tap does not read the same entry again. Only unfinished ones are kept,
// and only to save a read: whether a try is over always comes from its move log.
const running = perStore<CotdEntry>(500);

const isOver = (g: GameState) => g.status === "won" || g.status === "lost";

// Writes down a finished try. Everything in it comes from the stored moves, so if two requests do this at the same
// moment they write the same thing, and a try whose last write failed can be written later with the right time.
async function recordTry(deps: CotdDeps, entry: CotdEntry, g: GameState, log: StoredMove[]) {
  const at = endedAt(g, log);
  const { elapsed } = toLive(g, log, at);
  running(deps.store).delete(gameKey(entry.date, entry.wallet));
  return deps.store.cotdFinish(entry.date, entry.wallet, { won: g.status === "won", seconds: elapsed, moves: countMoves(g), at });
}

async function rankOf(store: RecordStore, date: string, wallet: string): Promise<number | null> {
  const idx = rankCotd(await store.cotdEntries(date)).findIndex((e) => e.wallet === wallet);
  return idx >= 0 ? idx + 1 : null;
}

// Start (or pick back up) the one ranked try. A try that is still running comes back as it was,
// so a refresh does not cost the try. A finished try cannot start again. `date` is only needed to pick up yesterday's
// try in the minutes after midnight: the signature is for that day, and no new try can be made for it.
export async function startRanked(
  deps: CotdDeps & { board: BoardFor },
  input: { address: unknown; signature: unknown; date?: unknown },
): Promise<{ ok: true; entry: CotdEntry; live: LiveState } | CotdError | { ok: false; status: 409; error: string; entry: CotdEntry }> {
  const now = (deps.now ?? Date.now)();
  const today = utcToday(new Date(now));
  const yesterday = addDays(today, -1);
  const late = input.date === yesterday && !triesClosed(yesterday, now);
  const date = late ? yesterday : today;
  const who = await whoSigned(deps, input.address, input.signature, date);
  if (typeof who !== "string") return who;
  const key = gameKey(date, who);
  const begin = async (): Promise<{ ok: boolean; entry: CotdEntry | null }> =>
    late
      ? { ok: false, entry: await deps.store.cotdEntry(date, who) }
      : deps.store.cotdStart({ date, wallet: who, tokenId: await portalOfDay(deps.store, date), startedAt: now });
  const [out, log] = await Promise.all([begin(), loadLog(deps.store, key)]);
  const entry = out.entry;
  if (!entry) return { ok: false, status: 400, error: "That ranked day is closed." };
  const used = (e: CotdEntry) => ({ ok: false as const, status: 409 as const, error: "You already took today's ranked try.", entry: e });
  if (!out.ok && entry.finishedAt) return used(entry);
  const g = replayLog(await deps.board(entry.tokenId, date, who), log);
  // The last move was kept but its result was not (the connection to the database dropped in between): write it now.
  if (isOver(g)) return used((await recordTry(deps, entry, g, log)).entry ?? entry);
  running(deps.store).set(key, entry);
  return { ok: true, entry, live: toLive(g, log, now) };
}

// One move of a ranked try. The server keeps the mines, checks the move and keeps the clock.
// When the move ends the game, the result is recorded right here: the browser never reports a time.
export async function moveRanked(
  deps: CotdDeps & { board: BoardFor },
  input: { address: unknown; signature: unknown; date: unknown; move: unknown },
): Promise<{ ok: true; live: LiveState; rank?: number | null } | CotdError> {
  const now = (deps.now ?? Date.now)();
  const today = utcToday(new Date(now));
  const date = input.date;
  // A try started just before midnight may finish just after it.
  if (typeof date !== "string" || (date !== today && (date !== addDays(today, -1) || triesClosed(date, now))))
    return { ok: false, status: 400, error: "That ranked day is closed." };
  const move = parseMove(input.move);
  if (!move) return { ok: false, status: 400, error: "That move is not valid." };
  const who = await whoSigned(deps, input.address, input.signature, date);
  if (typeof who !== "string") return who;
  const key = gameKey(date, who);
  let cur = running(deps.store).get(key) ?? null;
  if (!cur) {
    [cur] = await Promise.all([deps.store.cotdEntry(date, who), loadLog(deps.store, key)]);
    if (!cur) return { ok: false, status: 400, error: "Press Start before playing a ranked try." };
    if (!cur.finishedAt) running(deps.store).set(key, cur);
  }
  const board = await deps.board(cur.tokenId, date, who);
  const { g, log } = await playStored(deps.store, key, board, move, now);
  const live = sealLoss(toLive(g, log, now));
  if (!isOver(g)) return { ok: true, live };
  const out = cur.finishedAt ? null : await recordTry(deps, cur, g, log);
  if (!out?.ok) {
    // The try was already written down. The same last tap sent again (its first answer got lost) still gets the rank.
    return isRepeat(g, move) ? { ok: true, live, rank: await rankOf(deps.store, date, who) } : { ok: true, live };
  }
  const ended = async () => { try { await deps.onEnd?.(date, who, now); } catch { /* a broadcast problem never costs the result */ } };
  const [rank] = await Promise.all([rankOf(deps.store, date, who), ended()]);
  return { ok: true, live, rank };
}

export type CotdSummary = {
  date: string;
  tokenId: number;
  nextUtc: number;
  attempts: number;
  cleared: number; // ranked wins today
  recent: { wallet: string; seconds: number; at: number }[]; // latest ranked wins, newest first
  leaderboard: { rank: number; wallet: string; seconds: number; moves: number }[];
  yesterday: { date: string; tokenId: number; winner: { wallet: string; seconds: number } | null };
  mine?: { started: boolean; finished: boolean; won?: boolean; seconds?: number; rank: number | null };
};

// The latest few ranked wins, newest first.
export function recentClears(entries: CotdEntry[], n = 5): CotdSummary["recent"] {
  return entries
    .filter((e) => e.won === true && typeof e.seconds === "number")
    .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
    .slice(0, n)
    .map((e) => ({ wallet: shortWallet(e.wallet), seconds: e.seconds!, at: e.finishedAt ?? 0 }));
}

export async function summarize(store: RecordStore, now: Date = new Date(), address?: string | null): Promise<CotdSummary> {
  const date = utcToday(now);
  const prev = addDays(date, -1);
  const [entries, prevEntries] = await Promise.all([store.cotdEntries(date), store.cotdEntries(prev)]);
  const ranked = rankCotd(entries);
  const board = ranked.slice(0, 25).map((e, i) => ({ rank: i + 1, wallet: shortWallet(e.wallet), seconds: e.seconds!, moves: e.moves ?? 0 }));
  const win = rankCotd(prevEntries)[0];
  const out: CotdSummary = {
    date,
    tokenId: await portalOfDay(store, date),
    nextUtc: nextUtcMidnight(now),
    attempts: entries.length,
    cleared: ranked.length,
    recent: recentClears(entries),
    leaderboard: board,
    yesterday: { date: prev, tokenId: (await store.featuredGet(prev)) ?? (await portalOfDay(store, prev)), winner: win ? { wallet: shortWallet(win.wallet), seconds: win.seconds! } : null },
  };
  if (address) {
    const w = address.toLowerCase();
    const mine = entries.find((e) => e.wallet === w);
    if (mine) {
      const idx = ranked.findIndex((e) => e.wallet === w);
      out.mine = { started: true, finished: !!mine.finishedAt, won: mine.won, seconds: mine.seconds, rank: idx >= 0 ? idx + 1 : null };
    }
  }
  return out;
}
