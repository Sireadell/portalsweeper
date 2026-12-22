import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { FileRecordStore } from "./records";
import { MemoryKv } from "./shardKv";
import { streakBefore, awardPointsDay, pointsOf, pointsLog, recentPointsDays, refundPoints, spendPoints, waiverActive, POINTS_START, type PointsDeps } from "./points";
import { redeem, reconcileRedeems, pendingKey, REDEEM_PRICE, type RedeemDeps } from "./redeem";
import { streakBonus } from "./shardAward";
import { addDays } from "./salt";

const D = "2026-12-17";
const w = (c: string) => "0x" + c.repeat(40);
const [A, B, C] = [w("a"), w("b"), w("c")];

function setup(o: { history?: boolean; streak?: (wallet: string) => number; tiles?: number } = {}) {
  const store = new FileRecordStore(path.join(mkdtempSync(path.join(tmpdir(), "points-")), "r.json"));
  const kv = new MemoryKv();
  const deps: PointsDeps = {
    store,
    kv,
    now: () => 5,
    safeTiles: async () => o.tiles ?? 50,
    playedBefore: async () => o.history ?? true,
    streakBefore: async (wallet) => o.streak?.(wallet) ?? 0,
  };
  return { store, kv, deps };
}
async function clear(store: FileRecordStore, wallet: string, seconds: number, date = D) {
  await store.cotdStart({ date, wallet, tokenId: 1, startedAt: 0 });
  await store.cotdFinish(date, wallet, { won: true, seconds, moves: 10, at: seconds * 1000 });
}

describe("points", () => {
  it("pays the ladder by place and keeps a record the wallet can read", async () => {
    const t = setup();
    for (const [x, s] of [[A, 30], [B, 20], [C, 25]] as const) await clear(t.store, x, s);
    const out = await awardPointsDay(t.deps, D);
    expect(out.status).toBe("paid");
    expect([await pointsOf(t.kv, B), await pointsOf(t.kv, C), await pointsOf(t.kv, A)]).toEqual([100, 60, 40]);
    expect(await pointsLog(t.kv, B)).toEqual([{ date: D, place: 1, amount: 100, bonus: 0 }]);
    expect((await recentPointsDays(t.kv))[0].rows.map((r) => r.place)).toEqual([1, 2, 3]);
  });

  it("never pays the same day twice, even if the job runs again", async () => {
    const t = setup();
    await clear(t.store, A, 30);
    await awardPointsDay(t.deps, D);
    await awardPointsDay(t.deps, D);
    await Promise.all([awardPointsDay(t.deps, D), awardPointsDay(t.deps, D)]);
    expect(await pointsOf(t.kv, A)).toBe(100);
  });

  it("adds 5 on the 7th day in a row", async () => {
    const t = setup({ streak: (x) => (x === A ? 6 : 0) });
    await clear(t.store, A, 30);
    await awardPointsDay(t.deps, D);
    expect(await pointsOf(t.kv, A)).toBe(150);
  });

  it("holds back a clear that is too fast", async () => {
    const t = setup({ tiles: 100 });
    await clear(t.store, A, 5);
    await awardPointsDay(t.deps, D);
    expect(await pointsOf(t.kv, A)).toBe(0);
  });

  it("needs no earlier try in the first 7 days, then needs one", async () => {
    expect(waiverActive(POINTS_START)).toBe(true);
    expect(waiverActive("2026-12-22")).toBe(true);
    expect(waiverActive("2026-12-23")).toBe(false);
    expect(waiverActive("2026-12-15")).toBe(false);
    const early = setup({ history: false });
    await clear(early.store, A, 30, "2026-12-17");
    await awardPointsDay(early.deps, "2026-12-17");
    expect(await pointsOf(early.kv, A)).toBe(100);
    const late = setup({ history: false });
    await clear(late.store, A, 30, "2026-12-30");
    await awardPointsDay(late.deps, "2026-12-30");
    expect(await pointsOf(late.kv, A)).toBe(0);
  });

  it("pays nothing for days before the start", async () => {
    const t = setup();
    await clear(t.store, A, 30, "2026-12-01");
    expect((await awardPointsDay(t.deps, "2026-12-01")).status).toBe("no-winner");
    expect(await pointsOf(t.kv, A)).toBe(0);
  });

  it("spending never goes below zero and refunds work", async () => {
    const kv = new MemoryKv();
    await kv.incrby(`points:bal:${A}`, 120);
    expect(await spendPoints(kv, A, 100)).toBe(true);
    expect(await spendPoints(kv, A, 100)).toBe(false);
    expect(await pointsOf(kv, A)).toBe(20);
    await refundPoints(kv, A, 100);
    expect(await pointsOf(kv, A)).toBe(120);
  });
});

describe("redeem with points", () => {
  const NOW = Date.UTC(2026, 11, 20, 12);
  function rsetup(balance: number, sendFails?: string) {
    const kv = new MemoryKv();
    const sent: { wallet: string; portal: number }[] = [];
    const deps: RedeemDeps = {
      kv,
      now: () => NOW,
      recover: async (_m, sig) => sig.slice(4, 46),
      portalOwner: async () => null,
      shardBalance: (x) => pointsOf(kv, x),
      send: async (x) => {
        if (sendFails) throw new Error(sendFails);
        sent.push(x);
        return { txHash: "0xmint", block: 9 };
      },
      points: { spend: (x, n) => spendPoints(kv, x, n), refund: (x, n) => refundPoints(kv, x, n) },
    };
    return { kv, deps, sent, ready: () => kv.incrby(`points:bal:${A}`, balance) };
  }
  const req = (portal: number) => ({ address: A, signature: `sig-${A}-${Math.random()}`, portal, issuedAt: NOW });

  it("takes 1000 points and mints the Portal", async () => {
    const t = rsetup(1300);
    await t.ready();
    expect(await redeem(t.deps, req(7))).toMatchObject({ ok: true, portal: 7 });
    expect(await pointsOf(t.kv, A)).toBe(1300 - REDEEM_PRICE);
    expect(t.sent).toHaveLength(1);
  });
  it("refuses with under 1000 points and mints nothing", async () => {
    const t = rsetup(990);
    await t.ready();
    expect(await redeem(t.deps, req(7))).toMatchObject({ ok: false, status: 402 });
    expect(t.sent).toHaveLength(0);
    expect(await pointsOf(t.kv, A)).toBe(990);
  });
  it("gives the points back when the mint fails", async () => {
    const t = rsetup(1000, "assets.boom");
    await t.ready();
    expect(await redeem(t.deps, req(7))).toMatchObject({ ok: false });
    expect(await pointsOf(t.kv, A)).toBe(1000);
  });
  it("two redeems at once cannot spend the same 1000 points", async () => {
    const t = rsetup(1000);
    await t.ready();
    const [x, y] = await Promise.all([redeem(t.deps, req(7)), redeem(t.deps, req(8))]);
    expect([x.ok, y.ok].filter(Boolean)).toHaveLength(1);
    expect(await pointsOf(t.kv, A)).toBe(0);
    expect(t.sent).toHaveLength(1);
  });
});

describe("streak over real days", () => {
  const first = "2026-12-16";
  async function play(t: ReturnType<typeof setup>, days: number, lossOn?: number) {
    for (let i = 0; i < days; i++) {
      const d = addDays(first, i);
      await t.store.cotdStart({ date: d, wallet: A, tokenId: 1, startedAt: 0 });
      await t.store.cotdFinish(d, A, { won: i !== lossOn, seconds: 30, moves: 10, at: 30000 });
    }
  }
  it("pays +50 only on the 7th day, then again on the 14th, never on days 8 to 13", async () => {
    const t = setup();
    await play(t, 14);
    const bonusOn = async (n: number) => streakBonus(await streakBefore(t.store, A, addDays(first, n - 1)));
    expect(await Promise.all([1, 6, 7, 8, 9, 13, 14].map(bonusOn))).toEqual([0, 0, 50, 0, 0, 0, 50]);
  });
  it("a lost day breaks the streak", async () => {
    const t = setup();
    await play(t, 7, 3);
    expect(await streakBefore(t.store, A, addDays(first, 7))).toBe(3);
  });
  it("does not count days before the points start", async () => {
    const t = setup();
    for (const d of ["2026-12-14", "2026-12-15"]) {
      await t.store.cotdStart({ date: d, wallet: A, tokenId: 1, startedAt: 0 });
      await t.store.cotdFinish(d, A, { won: true, seconds: 30, moves: 10, at: 30000 });
    }
    expect(await streakBefore(t.store, A, "2026-12-16")).toBe(0);
  });
});

describe("payout safety", () => {
  it("a failing record write does not make the next run pay again", async () => {
    const t = setup();
    await clear(t.store, A, 30);
    const real = t.kv.set.bind(t.kv);
    t.kv.set = async (k: string, v: string) => {
      if (k.startsWith("points:log:")) throw new Error("redis blip");
      return real(k, v);
    };
    await awardPointsDay(t.deps, D);
    t.kv.set = real;
    await awardPointsDay(t.deps, D);
    expect(await pointsOf(t.kv, A)).toBe(100);
  });
});

describe("redeem safety", () => {
  const NOW = Date.UTC(2026, 11, 20, 12);
  const req = (portal: number) => ({ address: A, signature: `sig-${A}-${Math.random()}`, portal, issuedAt: NOW });
  function make(opts: { fail?: string; owner?: string | null } = {}) {
    const kv = new MemoryKv();
    const owners = new Map<number, string>();
    const deps: RedeemDeps = {
      kv,
      now: () => NOW,
      recover: async (_m, sig) => sig.slice(4, 46),
      portalOwner: async (id) => owners.get(id) ?? opts.owner ?? null,
      shardBalance: (x) => pointsOf(kv, x),
      send: async (x) => {
        if (opts.fail) throw new Error(opts.fail);
        owners.set(x.portal, x.wallet);
        return { txHash: "0xmint", block: 9 };
      },
      points: { spend: (x, n) => spendPoints(kv, x, n), refund: (x, n) => refundPoints(kv, x, n) },
    };
    return { kv, deps, owners };
  }
  it("a storage failure after the Portal is minted keeps the points spent and the answer ok", async () => {
    const t = make();
    await t.kv.incrby(`points:bal:${A}`, 1000);
    const realGet = t.kv.get.bind(t.kv);
    t.kv.get = async (k: string) => {
      if (k === "redeem:log") throw new Error("redis blip");
      return realGet(k);
    };
    expect(await redeem(t.deps, req(7))).toMatchObject({ ok: true, portal: 7 });
    expect(await pointsOf(t.kv, A)).toBe(0);
    expect(t.owners.get(7)).toBe(A);
  });
  it("a timeout keeps the points spent and a pending record, and reconcile refunds when no Portal was minted", async () => {
    const t = make({ fail: "The chain timed out." });
    await t.kv.incrby(`points:bal:${A}`, 1000);
    expect(await redeem(t.deps, req(7))).toMatchObject({ ok: false, status: 504 });
    expect(await pointsOf(t.kv, A)).toBe(0);
    expect(JSON.parse((await t.kv.get(pendingKey))!)).toHaveLength(1);
    const early = await reconcileRedeems({ kv: t.kv, now: () => NOW + 60_000, portalOwner: async () => null, refund: (w, n) => refundPoints(t.kv, w, n) });
    expect(early).toEqual({ done: 0, refunded: 0, waiting: 1 });
    const late = await reconcileRedeems({ kv: t.kv, now: () => NOW + 11 * 60_000, portalOwner: async () => null, refund: (w, n) => refundPoints(t.kv, w, n) });
    expect(late).toEqual({ done: 0, refunded: 1, waiting: 0 });
    expect(await pointsOf(t.kv, A)).toBe(1000);
    expect(JSON.parse((await t.kv.get(pendingKey))!)).toHaveLength(0);
  });
  it("reconcile keeps the points spent when the wallet did get the Portal", async () => {
    const t = make({ fail: "The chain timed out." });
    await t.kv.incrby(`points:bal:${A}`, 1000);
    await redeem(t.deps, req(7));
    const out = await reconcileRedeems({ kv: t.kv, now: () => NOW + 11 * 60_000, portalOwner: async () => A, refund: (w, n) => refundPoints(t.kv, w, n) });
    expect(out.done).toBe(1);
    expect(await pointsOf(t.kv, A)).toBe(0);
  });
  it("an unknown chain error is treated like a timeout: points stay, pending is kept", async () => {
    const t = make({ fail: "connection reset" });
    await t.kv.incrby(`points:bal:${A}`, 1000);
    expect(await redeem(t.deps, req(7))).toMatchObject({ ok: false, status: 504 });
    expect(await pointsOf(t.kv, A)).toBe(0);
    expect(JSON.parse((await t.kv.get(pendingKey))!)).toHaveLength(1);
  });
  it("reconcile matches the owner in the chain's address format and never refunds twice", async () => {
    const t = make({ fail: "The chain timed out." });
    await t.kv.incrby(`points:bal:${A}`, 1000);
    await redeem(t.deps, req(7));
    const args = { kv: t.kv, now: () => NOW + 11 * 60_000, refund: (w: string, n: number) => refundPoints(t.kv, w, n), ownerIs: (o: string, w: string) => o === `ss58:${w}` };
    expect((await reconcileRedeems({ ...args, portalOwner: async () => `ss58:${A}` })).done).toBe(1);
    expect(await pointsOf(t.kv, A)).toBe(0);
    // a second entry for the same redeem (as if two runs overlapped) must not refund twice
    const t2 = make({ fail: "The chain timed out." });
    await t2.kv.incrby(`points:bal:${A}`, 1000);
    await redeem(t2.deps, req(8));
    const pend = await t2.kv.get(pendingKey);
    const a2 = { ...args, kv: t2.kv, refund: (w: string, n: number) => refundPoints(t2.kv, w, n), portalOwner: async () => null };
    await reconcileRedeems(a2);
    await t2.kv.set(pendingKey, pend!);
    await reconcileRedeems(a2);
    expect(await pointsOf(t2.kv, A)).toBe(1000);
  });
});
