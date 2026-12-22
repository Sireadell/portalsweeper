// Tries to cheat the shared ranked board, to break a game by sending moves together, and to lose moves on a bad line.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { UpstashRecordStore, FileRecordStore, type StoredMove } from "./records";
import { LAST_TRIES_MS, cotdGameKey, moveRanked, startRanked, summarize, triesClosed, type BoardFor, type CotdDeps } from "./cotd";
import { DUEL_COUNTDOWN_MS, createChallenge, moveChallenge, startChallenge, type ChallengeDeps } from "./challenge";
import { DELAY_MS, MemoryKv, liveAnswer, type Broadcast, type LiveDeps } from "./broadcast";
import { generateBoard } from "./engine";
import { flipIndex } from "./fairBoard";
import { newGame, reveal } from "./game";
import { getPortalMeta } from "./chain";
import { getDailySalt } from "./salt";
import { MAX_LOG, countMoves, dailyMove, endedAt, liveSeconds, parseMove, playMove, replayLog } from "./live";
import { recoverOnce } from "./cache";
import type { Board } from "./types";

const DAY = "2026-12-25";
const NEXT = "2026-12-26";
const MIDNIGHT = Date.parse(`${NEXT}T00:00:00Z`);
const NOON = Date.parse(`${DAY}T12:00:00Z`);
const A = "0x" + "a".repeat(40);
const B = "0x" + "b".repeat(40);

const old = { fair: process.env.NEXT_PUBLIC_FAIR_FROM, salt: process.env.PORTAL_SALT_SECRET, random: process.env.RANDOM_FROM, cron: process.env.CRON_SECRET };
beforeAll(() => { process.env.NEXT_PUBLIC_FAIR_FROM = "2026-12-24"; process.env.PORTAL_SALT_SECRET = "test-secret"; });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
afterAll(() => {
  const back = (k: string, v: string | undefined) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; };
  back("NEXT_PUBLIC_FAIR_FROM", old.fair); back("PORTAL_SALT_SECRET", old.salt); back("RANDOM_FROM", old.random); back("CRON_SECRET", old.cron);
});

// One Redis, reached by as many copies of the site as a test wants. Every command takes a moment, in no fixed order,
// so requests sent together really do get in between each other.
function database() {
  const hashes = new Map<string, Map<string, string>>();
  const kv = new Map<string, string>();
  const lists = new Map<string, string[]>();
  let failNext: string | null = null;
  const moment = async () => { for (let k = Math.floor(Math.random() * 6); k > 0; k--) await new Promise((r) => setImmediate(r)); };
  const run = (c: (string | number)[]): unknown => {
    const [op, key, ...a] = c.map(String);
    const h = () => hashes.get(key) ?? hashes.set(key, new Map()).get(key)!;
    switch (op) {
      case "GET": return kv.get(key) ?? null;
      case "SET": if (a[1] === "NX" && kv.has(key)) return null; kv.set(key, a[0]); return "OK";
      case "SADD": return 1;
      case "HSETNX": if (h().has(a[0])) return 0; h().set(a[0], a[1]); return 1;
      case "HSET": h().set(a[0], a[1]); return 1;
      case "HGET": return hashes.get(key)?.get(a[0]) ?? null;
      case "HGETALL": return [...(hashes.get(key) ?? [])].flat();
      case "RPUSH": { const l = lists.get(key) ?? lists.set(key, []).get(key)!; l.push(a[0]); return l.length; }
      case "LRANGE": return [...(lists.get(key) ?? [])];
      case "EXPIRE": return 1;
      default: throw new Error(`fake: ${op}`);
    }
  };
  const go = async (_u: string, init: { body: string }) => {
    const cmd = JSON.parse(init.body) as (string | number)[];
    await moment();
    if (failNext && cmd[0] === failNext) { failNext = null; throw new Error("line dropped"); }
    const result = run(cmd);
    await moment();
    return { ok: true, status: 200, json: async () => ({ result }) };
  };
  return { copy: () => new UpstashRecordStore("https://x", "tok", go as never), fail: (op: string) => { failNext = op; } };
}

const built = new Map<string, Board>();
const board: BoardFor = async (id, date, w) => {
  const key = `${id}:${date}:${w}`;
  if (!built.has(key)) built.set(key, generateBoard(await getPortalMeta(id), date, getDailySalt(date), undefined, w));
  return built.get(key)!;
};
function ranked(store = database().copy(), wallet = A, from = NOON) {
  let t = from;
  const deps: CotdDeps & { board: BoardFor } = { store, now: () => t, recover: async () => wallet, board };
  const who = { address: wallet, signature: "0xsig" };
  const move = (action: string, idx: number, seq?: number, d: CotdDeps & { board: BoardFor } = deps) =>
    moveRanked(d, { ...who, date: DAY, move: seq === undefined ? { action, idx } : { action, idx, seq } });
  return { deps, who, move, key: cotdGameKey(DAY, wallet), at: (x: number) => { t = x; }, wait: (s: number) => { t += s * 1000; } };
}
type Env = ReturnType<typeof ranked>;
const entryOf = async (e: Env) => (await e.deps.store.cotdEntry(DAY, e.who.address))!;
const realBoard = async (e: Env) => board((await entryOf(e)).tokenId, DAY, e.who.address);
const state = async (e: Env) => replayLog(await realBoard(e), await e.deps.store.movesGet(e.key));

// Taps the start and then safe tiles until only `left` taps would still finish the board. Returns those tiles.
async function playUntil(e: Env, left: number): Promise<number[]> {
  const real = await realBoard(e);
  await e.move("reveal", real.start!);
  let s = reveal(newGame(real), real.start!);
  const todo: number[] = [];
  real.cells.forEach((c, i) => {
    if (c.mine || s.revealed[i]) return;
    todo.push(i);
    s = reveal(s, i);
  });
  while (todo.length > left) {
    e.wait(1);
    await e.move("reveal", todo.shift()!);
  }
  return todo;
}
const hiddenMine = (b: Board) => b.cells.findIndex((c, i) => c.mine && i !== b.freeFlag);
async function lose(e: Env) {
  const real = await realBoard(e);
  await e.move("reveal", real.start!);
  for (const [i, c] of real.cells.entries()) {
    if (!c.mine || i === real.freeFlag) continue;
    const out = await e.move("reveal", i);
    if (out.ok && out.live.status === "lost") return out;
  }
  throw new Error("still alive");
}
const mines = (b: Board) => b.cells.filter((c) => c.mine).length;

describe("the day's secret comes out only when the last ranked try is closed", () => {
  it("closes tries ten minutes after midnight, and not before", async () => {
    expect(triesClosed(DAY, MIDNIGHT - 1)).toBe(false);
    expect(triesClosed(DAY, MIDNIGHT + LAST_TRIES_MS - 1)).toBe(false);
    expect(triesClosed(DAY, MIDNIGHT + LAST_TRIES_MS)).toBe(true);
    const e = ranked();
    await startRanked(e.deps, e.who);
    e.at(MIDNIGHT + LAST_TRIES_MS - 1000);
    expect(await e.move("reveal", 0)).toMatchObject({ ok: true });
    e.at(MIDNIGHT + LAST_TRIES_MS);
    expect(await e.move("reveal", 1)).toMatchObject({ ok: false, status: 400 });
  });

  it("keeps the secret and the finished board back while a try can still be played", async () => {
    const salt = (await import("../app/api/salt/route")).GET;
    const boards = (await import("../app/api/board/route")).GET;
    const verify = (await import("../app/api/verify/route")).GET;
    const ask = async (get: (r: Request) => Promise<Response>, q: string) => (await get(new Request(`https://x/?${q}`))).json();
    const { setStore } = await import("./records");
    setStore(new FileRecordStore(path.join(mkdtempSync(path.join(tmpdir(), "fair-")), "r.json")));
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MIDNIGHT + LAST_TRIES_MS - 1000);
    expect(await ask(salt, `date=${DAY}`)).toMatchObject({ revealed: false });
    expect((await ask(salt, `date=${DAY}`)).salt).toBeUndefined();
    expect(mines((await ask(boards, `token=9&date=${DAY}`)).board)).toBe(0);
    expect(await ask(verify, `token=9&date=${DAY}`)).toMatchObject({ revealed: false, salt: null });
    vi.setSystemTime(MIDNIGHT + LAST_TRIES_MS);
    expect((await ask(salt, `date=${DAY}`)).salt).toBe(getDailySalt(DAY));
    expect(mines((await ask(boards, `token=9&date=${DAY}`)).board)).toBeGreaterThan(0);
    expect((await ask(verify, `token=9&date=${DAY}`)).salt).toBe(getDailySalt(DAY));
  });

  it("lets a running try be picked up after midnight, but never starts one for the old day", async () => {
    const e = ranked(undefined, A, MIDNIGHT - 5000);
    const s = await startRanked(e.deps, e.who);
    if (!s.ok) throw new Error(s.error);
    await e.move("reveal", 0);
    e.at(MIDNIGHT + 60_000);
    const back = await startRanked(e.deps, { ...e.who, date: DAY });
    expect(back).toMatchObject({ ok: true, entry: { date: DAY }, live: { started: true } });
    const other = ranked(e.deps.store as UpstashRecordStore, B, MIDNIGHT + 60_000);
    expect(await startRanked(other.deps, { ...other.who, date: DAY })).toMatchObject({ ok: false, status: 400 });
    expect(await e.deps.store.cotdEntry(DAY, B)).toBeNull();
  });
});

describe("what a ranked board gives away", () => {
  it("is never the Portal's everyday board, turned any way", async () => {
    for (let id = 1; id <= 40; id++) {
      const r = await board(id, DAY, A);
      const daily = await board(id, DAY);
      for (const way of [0, 1, 2, 3])
        expect(r.cells.every((c, i) => c.mine === daily.cells[flipIndex(i, way, r.cols, r.rows)].mine)).toBe(false);
    }
  });

  it("shows no mine before the first tap except the one a power flags", async () => {
    const e = ranked();
    const s = await startRanked(e.deps, e.who);
    if (!s.ok) throw new Error(s.error);
    expect(s.live.board.cells.every((c) => !c.mine && c.adj === 0)).toBe(true);
  });

  it("keeps the mines back after a loss, on later moves and on a new Start", async () => {
    const e = ranked();
    await startRanked(e.deps, e.who);
    const out = await lose(e);
    const real = await realBoard(e);
    const check = (b: Board, open: boolean[]) => b.cells.forEach((c, i) => { if (!open[i]) expect(c).toEqual({ mine: false, adj: 0 }); });
    check(out.live.board, out.live.revealed);
    const later = await e.move("reveal", real.start!);
    if (!later.ok) throw new Error(later.error);
    check(later.live.board, later.live.revealed);
    expect(await startRanked(e.deps, e.who)).toMatchObject({ ok: false, status: 409 });
  });

  it("does not hand out the board when writing the loss down failed, and writes it down on the next Start", async () => {
    const db = database();
    const e = ranked(db.copy());
    await startRanked(e.deps, e.who);
    const real = await realBoard(e);
    await e.move("reveal", real.start!);
    db.fail("HSET");
    e.wait(7);
    await expect(lose(e)).rejects.toThrow("line dropped");
    expect((await entryOf(e)).finishedAt).toBeUndefined();
    e.wait(600);
    const again = await startRanked(e.deps, e.who);
    expect(again).toMatchObject({ ok: false, status: 409 });
    expect(JSON.stringify(again)).not.toContain('"mine"');
    expect(await entryOf(e)).toMatchObject({ won: false, seconds: 7 });
  });

  it("cannot be watched live, even when a broadcast of it exists", async () => {
    const e = ranked();
    await startRanked(e.deps, e.who);
    const b: Broadcast = { code: "00000000aa", kind: "ranked", date: DAY, tokenId: (await entryOf(e)).tokenId, tags: [], startedAt: NOON, wallet: A };
    const d: LiveDeps = { store: e.deps.store, kv: new MemoryKv(), rankedBoard: board, raceBoard: async () => null };
    expect(await liveAnswer(d, b, NOON + 60_000)).toBeNull();
    expect(await liveAnswer(d, b, MIDNIGHT + LAST_TRIES_MS)).not.toBeNull();
  });

  it("gives nothing for flags put down before the clock starts", async () => {
    const e = ranked();
    await startRanked(e.deps, e.who);
    const real = await realBoard(e);
    for (let i = 0; i < 12; i++) await e.move("flag", i);
    e.wait(300);
    const first = await e.move("reveal", 3);
    if (!first.ok) throw new Error(first.error);
    expect(first.live.flagged.flatMap((f, i) => (f ? [i] : []))).toEqual(real.freeFlag === undefined ? [] : [real.freeFlag]);
    expect(first.live.elapsed).toBe(0);
    e.wait(2);
    const flagged = await e.move("flag", hiddenMine(real));
    expect(flagged.ok && flagged.live.elapsed).toBe(2); // once it runs, a flag costs the time it takes
  });

  it("stops a log from being filled with flags, while the game can still be finished", async () => {
    const b = await board(7, DAY, A);
    const log: StoredMove[] = Array.from({ length: MAX_LOG }, (_, i) => ({ action: "flag", idx: i % 2, t: i }));
    expect(playMove(b, log, { action: "flag", idx: 5 }, 1).stored).toBeNull();
    expect(playMove(b, log, { action: "reveal", idx: 5 }, 1).stored).not.toBeNull();
  });
});

describe("moves sent together", () => {
  it("records the clear when the last two tiles are tapped at the same moment on two copies of the site", async () => {
    for (let round = 0; round < 6; round++) {
      const db = database();
      const e = ranked(db.copy());
      await startRanked(e.deps, e.who);
      const two = await playUntil(e, 2);
      expect(two).toHaveLength(2);
      e.wait(3);
      const other = { ...e.deps, store: db.copy() };
      const [a, b] = await Promise.all([e.move("reveal", two[0]), e.move("reveal", two[1], undefined, other)]);
      expect([a, b].some((r) => r.ok && r.live.status === "won" && r.rank === 1)).toBe(true);
      const g = await state(e);
      const log = await e.deps.store.movesGet(e.key);
      expect(await entryOf(e)).toMatchObject({ won: true, seconds: liveSeconds(log, g, 0), moves: countMoves(g), finishedAt: endedAt(g, log) });
    }
  });

  it("writes one and the same result when the last tap arrives several times", async () => {
    const db = database();
    const e = ranked(db.copy());
    await startRanked(e.deps, e.who);
    const [last] = await playUntil(e, 1);
    let t = e.deps.now!();
    const copies = Array.from({ length: 5 }, () => ({ ...e.deps, store: db.copy(), now: () => (t += 400) }));
    await Promise.all(copies.map((d) => e.move("reveal", last, undefined, d)));
    const first = await entryOf(e);
    const log = await e.deps.store.movesGet(e.key);
    expect(first).toMatchObject({ won: true, finishedAt: log.find((m) => m.idx === last && m.action === "reveal")!.t });
    await e.move("reveal", last);
    expect(await entryOf(e)).toEqual(first);
    expect((await summarize(e.deps.store, new Date(NOON), A)).leaderboard).toHaveLength(1);
  });

  it("never turns a loss into a win, whatever arrives next to it", async () => {
    for (let round = 0; round < 6; round++) {
      const db = database();
      const e = ranked(db.copy());
      await startRanked(e.deps, e.who);
      const real = await realBoard(e);
      const [last] = await playUntil(e, 1);
      const spare = real.cells.flatMap((c, i) => (c.mine && i !== real.freeFlag ? [i] : []));
      const copies = [last, ...spare.slice(0, 3)].map((idx) => e.move("reveal", idx, undefined, { ...e.deps, store: db.copy() }));
      await Promise.all(copies);
      const g = await state(e); // the order the database kept is the truth
      expect((await entryOf(e)).won).toBe(g.status === "won");
    }
  });

  it("keeps the log playable under a storm of taps", async () => {
    const db = database();
    const e = ranked(db.copy());
    await startRanked(e.deps, e.who);
    const real = await realBoard(e);
    const safe = real.cells.flatMap((c, i) => (c.mine ? [] : [i]));
    await e.move("reveal", real.start!);
    const outs = await Promise.all(safe.map((idx) => e.move("reveal", idx, undefined, { ...e.deps, store: db.copy() })));
    expect(outs.every((o) => o.ok)).toBe(true);
    expect((await state(e)).status).toBe("won");
    expect(await entryOf(e)).toMatchObject({ won: true });
  });
});

describe("a move sent again after a lost answer", () => {
  it("reads an optional move number and refuses a broken one", () => {
    expect(parseMove({ action: "flag", idx: 3, seq: 4 })).toEqual({ action: "flag", idx: 3, seq: 4 });
    expect(parseMove({ action: "flag", idx: 3, seq: null })).toEqual({ action: "flag", idx: 3 });
    expect(parseMove({ action: "flag", idx: 3, seq: -1 })).toBeNull();
    expect(parseMove({ action: "flag", idx: 3, seq: "4" })).toBeNull();
  });

  it("counts a flag once with a number, and still switches it without one", async () => {
    const e = ranked();
    await startRanked(e.deps, e.who);
    const real = await realBoard(e);
    const tile = hiddenMine(real);
    const first = await e.move("reveal", real.start!, 0);
    const seq = first.ok ? first.live.moves.length : -1;
    for (let i = 0; i < 3; i++) {
      const out = await e.move("flag", tile, seq);
      expect(out.ok && out.live.flagged[tile]).toBe(true);
      expect(out.ok && out.live.moves.length).toBe(seq + 1);
    }
    const off = await e.move("flag", tile, seq + 1); // a new tap on the same tile
    expect(off.ok && off.live.flagged[tile]).toBe(false);
    const on = await e.move("flag", tile);
    const offAgain = await e.move("flag", tile);
    expect([on.ok && on.live.flagged[tile], offAgain.ok && offAgain.live.flagged[tile]]).toEqual([true, false]);
  });

  it("counts a flag once even when both copies arrive together on two copies of the site", async () => {
    for (let round = 0; round < 8; round++) {
      const db = database();
      const e = ranked(db.copy());
      await startRanked(e.deps, e.who);
      const real = await realBoard(e);
      await e.move("reveal", real.start!, 0);
      const tile = hiddenMine(real);
      const outs = await Promise.all([1, 2, 3].map(() => e.move("flag", tile, 1, { ...e.deps, store: db.copy() })));
      expect(outs.every((o) => o.ok && o.live.flagged[tile])).toBe(true);
      expect((await state(e)).flagged[tile]).toBe(true);
    }
  });

  it("does not open the tile under the finger when the first tap is sent twice", async () => {
    const e = ranked();
    await startRanked(e.deps, e.who);
    const real = await realBoard(e);
    const mine = hiddenMine(real);
    const one = await e.move("reveal", mine, 0);
    const two = await e.move("reveal", mine, 0);
    expect(one.ok && two.ok && two.live.status === "playing").toBe(true);
    if (one.ok && two.ok) expect(two.live.revealed).toEqual(one.live.revealed);
  });

  it("tells the rank again when the answer to the last tap was lost", async () => {
    const e = ranked();
    await startRanked(e.deps, e.who);
    const [last] = await playUntil(e, 1);
    const seq = (await state(e)).moves.length;
    e.wait(2);
    const one = await e.move("reveal", last, seq);
    const saved = await entryOf(e);
    e.wait(30);
    const two = await e.move("reveal", last, seq);
    expect(one).toMatchObject({ ok: true, rank: 1 });
    expect(two).toMatchObject({ ok: true, rank: 1, live: { status: "won", elapsed: one.ok ? one.live.elapsed : -1 } });
    expect(await entryOf(e)).toEqual(saved);
  });

  it("works the same for a Portal's daily board and for a friend race", async () => {
    const store = database().copy();
    const b = await board(7, DAY);
    await dailyMove(store, b, { action: "reveal", idx: 0, seq: 0 }, 1);
    const tile = hiddenMine(b);
    await dailyMove(store, b, { action: "flag", idx: tile, seq: 1 }, 2);
    expect((await dailyMove(store, b, { action: "flag", idx: tile, seq: 1 }, 3)).flagged[tile]).toBe(true);
    const r = race();
    const id = await r.make();
    await startChallenge(r.deps, { id, ...r.as(A) });
    const real = await r.deps.board((await r.deps.store.challengeGet(id))!);
    const t2 = hiddenMine(real);
    const send = (action: string, idx: number, seq: number) => moveChallenge(r.deps, { id, ...r.as(A), move: { action, idx, seq } });
    await send("reveal", t2, 0);
    expect(await send("reveal", t2, 0)).toMatchObject({ ok: true, live: { status: "playing" } });
    await send("flag", t2, 1);
    const twice = await send("flag", t2, 1);
    expect(twice.ok && twice.live.flagged[t2]).toBe(true);
  });
});

function race() {
  let t = NOON;
  let signer = A;
  const deps: ChallengeDeps = {
    store: database().copy(), now: () => t, recover: async () => signer,
    board: async (c) => generateBoard(await getPortalMeta(c.tokenId), c.date, c.seed),
  };
  const as = (w: string) => { signer = w; return { address: w, signature: "0xsig" }; };
  const make = async (duel = false) => {
    const m = await createChallenge(deps, { ...as(A), duel });
    if (!m.ok) throw new Error(m.error);
    return m.challenge.id;
  };
  return { deps, as, make, now: () => t, wait: (ms: number) => { t += ms; } };
}

describe("friend races on one board", () => {
  it("keep the mines from a player who is out until the other is done too, also on the live page", async () => {
    const r = race();
    const id = await r.make(true);
    await startChallenge(r.deps, { id, ...r.as(A) });
    await startChallenge(r.deps, { id, ...r.as(B) });
    r.wait(DUEL_COUNTDOWN_MS + 1);
    const real = await r.deps.board((await r.deps.store.challengeGet(id))!);
    const out = async (w: string) => {
      await moveChallenge(r.deps, { id, ...r.as(w), move: { action: "reveal", idx: real.start! } });
      for (const [i, c] of real.cells.entries()) {
        if (!c.mine || i === real.freeFlag) continue;
        const m = await moveChallenge(r.deps, { id, ...r.as(w), move: { action: "reveal", idx: i } });
        if (m.ok && m.live.status === "lost") return m;
      }
      throw new Error("still alive");
    };
    const first = await out(A);
    expect(first.live.board.sealed).toBe(true);
    expect(mines(first.live.board)).toBeLessThanOrEqual(2); // the one that ended it, and one a shield took
    const again = await startChallenge(r.deps, { id, ...r.as(A) });
    expect(again.ok && again.live.board.sealed).toBe(true);

    const d: LiveDeps = { store: r.deps.store, kv: new MemoryKv(), rankedBoard: board, raceBoard: async () => real };
    const b: Broadcast = { code: id, kind: "race", date: DAY, tokenId: real.tokenId, tags: [], startedAt: NOON };
    r.wait(DELAY_MS + 1000);
    const mid = await liveAnswer(d, b, r.now());
    expect(mid!.seats.find((s) => s.wallet === A)!.view).toMatchObject({ state: "lost" });
    expect(JSON.stringify(mid)).not.toContain('"mines"');

    const second = await out(B);
    expect(mines(second.live.board)).toBe(real.mines);
    r.wait(DELAY_MS + 1000);
    expect((await liveAnswer(d, b, r.now()))!.seats.every((s) => s.view.mines?.length === real.cells.length)).toBe(true);
  });
});

describe("a signature that was already checked", () => {
  it("is checked once, and any change to it or the message is checked again", async () => {
    let calls = 0;
    const check = async (_m: string, s: string) => { calls++; if (s === "0xbad") throw new Error("bad"); return A; };
    expect(await recoverOnce("m1", "0x01", check)).toBe(A);
    expect(await recoverOnce("m1", "0x01", check)).toBe(A);
    expect(calls).toBe(1);
    await recoverOnce("m2", "0x01", check);
    await recoverOnce("m1", "0x02", check);
    expect(calls).toBe(3);
    for (let i = 0; i < 2; i++) await expect(recoverOnce("m1", "0xbad", check)).rejects.toThrow("bad");
    expect(calls).toBe(5); // a bad one is never remembered
  });
});

describe("the chain's random number", () => {
  it("is not saved for a day that has already started, so its boards cannot change", async () => {
    process.env.RANDOM_FROM = "2026-12-24";
    process.env.CRON_SECRET = "c";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOON);
    const { GET } = await import("../app/api/cron/set-random/route");
    const out = await (await GET(new Request("https://x/", { headers: { authorization: "Bearer c" } }))).json();
    expect(out.results[0]).toMatchObject({ date: DAY, skipped: expect.stringContaining("started") });
    expect(out.results[1].date).toBe(NEXT);
    expect(out.results[1].skipped).toBeUndefined();
  }, 120_000);

  it("stops the move instead of using another board when the database does not answer", async () => {
    process.env.RANDOM_FROM = "2026-12-24";
    const keep = { u: process.env.UPSTASH_REDIS_REST_URL, t: process.env.UPSTASH_REDIS_REST_TOKEN };
    process.env.UPSTASH_REDIS_REST_URL = "https://x";
    process.env.UPSTASH_REDIS_REST_TOKEN = "tok";
    vi.resetModules();
    let up = false;
    const value = "0x" + "07".repeat(32);
    vi.stubGlobal("fetch", async () => {
      if (!up) throw new Error("no line");
      return { ok: true, status: 200, json: async () => ({ result: JSON.stringify({ value }) }) };
    });
    try {
      const { boardFor } = await import("../app/api/_boards");
      await expect(boardFor(7, DAY)).rejects.toThrow();
      up = true;
      const got = await boardFor(7, DAY);
      expect(got.cells).toEqual(generateBoard(await getPortalMeta(7), DAY, getDailySalt(DAY), value).cells);
    } finally {
      if (keep.u === undefined) delete process.env.UPSTASH_REDIS_REST_URL; else process.env.UPSTASH_REDIS_REST_URL = keep.u;
      if (keep.t === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN; else process.env.UPSTASH_REDIS_REST_TOKEN = keep.t;
      vi.resetModules();
    }
  });
});
