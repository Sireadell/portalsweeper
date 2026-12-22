import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { keccak256, toBytes } from "viem";
import { computeCells, generateBoard, MIN_TAPS_PER_TILE, pickDistinct, rngStream } from "./engine";
import { FAIR_TIERS, fewestTaps, isFairDay, provenSafe, solvesWithoutGuess } from "./fairBoard";
import { flag, newGame, reveal } from "./game";
import { sealLoss, toLive } from "./live";
import type { Board, PortalMeta } from "./types";

const raw = JSON.parse(readFileSync("data/portals.json", "utf8"));
const portals: PortalMeta[] = Array.isArray(raw) ? raw : raw.portals ?? Object.values(raw);
const byId = (id: number) => portals.find((p) => p.id === id)!;
const DAY = "2026-12-25";
const wallets = Array.from({ length: 24 }, (_, i) => "0x" + (i + 1).toString(16).padStart(40, "0"));

const before = process.env.NEXT_PUBLIC_FAIR_FROM;
beforeAll(() => { process.env.NEXT_PUBLIC_FAIR_FROM = "2026-12-24"; });
afterAll(() => { if (before === undefined) delete process.env.NEXT_PUBLIC_FAIR_FROM; else process.env.NEXT_PUBLIC_FAIR_FROM = before; });

describe("fair days", () => {
  it("start on the chosen day and are off without one", () => {
    expect(isFairDay("2026-12-23")).toBe(false);
    expect(isFairDay("2026-12-24")).toBe(true);
    expect(isFairDay("2026-12-24", "")).toBe(false);
    expect(isFairDay("2026-12-24", "soon")).toBe(false);
  });

  it("leave every earlier day's board exactly as it was", () => {
    let all = "";
    for (const m of portals) for (const w of [undefined, "0x" + "ab".repeat(20)]) all = keccak256(toBytes(all + JSON.stringify(generateBoard(m, "2026-12-20", "s", undefined, w))));
    expect(all).toBe("0x6c9e4808fced39d86d7ec8dd9453f86d74df47c38cd147d9e9770bbc31ce6e21");
  });
});

describe("powers on fair boards", () => {
  const powers = (b: Board) => b.rules.filter((r) => r.id !== "tier-size");
  it("give every Portal at least one, and each one does what it says", () => {
    const count = { "core-peek": 0, "sigil-flag": 0, "frame-shield": 0 };
    let fromRealm = 0;
    for (const m of portals) {
      const b = generateBoard(m, DAY, "secret");
      const got = powers(b);
      expect(got.length).toBeGreaterThan(0);
      for (const r of got) {
        count[r.id as keyof typeof count]++;
        expect(m.traits).toContainEqual({ trait_type: r.trait, value: r.value });
        expect(r.why).toContain(r.value);
        if (r.trait !== "Realm") continue;
        fromRealm++;
        expect(got).toHaveLength(1); // only a Portal with nothing else gets its power from the Realm
      }
      const has = (id: string) => got.some((r) => r.id === id);
      expect([b.freePeek !== undefined, b.freeFlag !== undefined, b.shields === 1]).toEqual([has("core-peek"), has("sigil-flag"), has("frame-shield")]);
      if (b.freePeek !== undefined) expect(reveal(newGame(b), 0).revealed[b.freePeek]).toBe(true);
    }
    expect(fromRealm).toBe(98);
    expect(count).toEqual({ "core-peek": 303, "sigil-flag": 90, "frame-shield": 296 }); // the README table
  });

  it("leave a Portal without one on the days before, as it was", () => {
    expect(portals.filter((m) => powers(generateBoard(m, "2026-12-20", "s")).length === 0)).toHaveLength(98);
  });
});

describe("the no-guess check", () => {
  it("finds exactly the tiles that trying every mine layout finds", () => {
    const cols = 4, rows = 4, mines = 4, total = 16;
    let compared = 0;
    for (let s = 0; s < 60; s++) {
      const rand = rngStream(keccak256(toBytes(`brute${s}`)));
      const spots = Array.from({ length: total }, (_, i) => i);
      const mine = new Array<boolean>(total).fill(false);
      for (const i of pickDistinct(spots, mines, rand)) mine[i] = true;
      const cells = computeCells(mine, cols, rows);
      const open = cells.map((c) => !c.mine && rand(2) === 0);
      if (!open.some(Boolean)) continue;
      const couldBeMine = new Set<number>();
      for (let bits = 0; bits < 1 << total; bits++) {
        const m = spots.map((i) => !!(bits & (1 << i)));
        if (m.filter(Boolean).length !== mines || m.some((x, i) => x && open[i])) continue;
        const c = computeCells(m, cols, rows);
        if (open.every((o, i) => !o || c[i].adj === cells[i].adj)) m.forEach((x, i) => { if (x) couldBeMine.add(i); });
      }
      const truth = spots.filter((i) => !open[i] && !couldBeMine.has(i));
      const found = provenSafe(cells, open, cols, rows, mines);
      expect(found.every((i) => truth.includes(i))).toBe(true); // never calls a mine safe
      expect(found.length > 0).toBe(truth.length > 0); // never says "guess" when thinking is enough
      compared++;
    }
    expect(compared).toBeGreaterThan(40);
  });
});

describe("fair boards", () => {
  it("can be cleared without a guess on every one of the 500 Portals", () => {
    for (const m of portals) {
      const b = generateBoard(m, DAY, "secret");
      const size = FAIR_TIERS[m.traits.find((t) => t.trait_type === "Tier")!.value];
      expect([b.cols, b.rows, b.mines]).toEqual([size.cols, size.rows, size.mines]);
      expect(b.cells.filter((c) => c.mine).length).toBe(b.mines);
      expect(solvesWithoutGuess(b.cells, b.start!, b.cols, b.rows, b.mines)).toBe(true);
      expect(fewestTaps(b.cells, b.cols, b.rows)).toBeGreaterThanOrEqual(b.cells.length * MIN_TAPS_PER_TILE);
      if (b.freePeek !== undefined) expect(b.cells[b.freePeek].mine).toBe(false);
      if (b.freeFlag !== undefined) expect(b.cells[b.freeFlag].mine).toBe(true);
    }
  });

  it("give every wallet the same ranked board, only turned over", () => {
    const m = byId(206);
    const boards = wallets.map((w) => generateBoard(m, DAY, "secret", undefined, w));
    const views = (b: Board) => {
      const at = (x: number, y: number) => (b.cells[y * b.cols + x].mine ? "x" : ".");
      return [0, 1, 2, 3].map((way) => Array.from({ length: b.rows }, (_, y) => Array.from({ length: b.cols }, (_, x) => at(way & 1 ? b.cols - 1 - x : x, way & 2 ? b.rows - 1 - y : y)).join("")).join("/"));
    };
    const four = new Set(views(boards[0]));
    for (const b of boards) {
      expect(four.has(views(b)[0])).toBe(true);
      expect(fewestTaps(b.cells, b.cols, b.rows)).toBe(fewestTaps(boards[0].cells, b.cols, b.rows));
      expect(solvesWithoutGuess(b.cells, b.start!, b.cols, b.rows, b.mines)).toBe(true);
    }
    expect(new Set(boards.map((b) => views(b)[0])).size).toBe(4);
    // the everyday board is open to anyone, so it must not be the ranked one
    expect(four.has(views(generateBoard(m, DAY, "secret"))[0])).toBe(false);
  });

  it("open the marked tile wherever the first tap lands, even on a flag", () => {
    const b = generateBoard(byId(7), DAY, "secret");
    const first = reveal(newGame(b), b.start!);
    expect(first.revealed.filter(Boolean).length).toBeGreaterThanOrEqual(9);
    const mine = b.cells.findIndex((c) => c.mine);
    for (const s of [reveal(newGame(b), mine), reveal(flag(newGame(b), b.start!), b.start!)]) {
      expect(s.status).toBe("playing");
      expect(s.revealed).toEqual(first.revealed);
      expect(s.board.cells).toEqual(b.cells);
    }
  });

  it("keep the other mines hidden after a lost ranked try", () => {
    const b = generateBoard(byId(206), DAY, "secret", undefined, wallets[0]);
    let s = reveal(newGame(b), b.start!);
    const mine = b.cells.findIndex((c, i) => c.mine && !s.flagged[i]);
    while (s.status === "playing") s = reveal(s, s.revealed[mine] ? b.cells.findIndex((c, i) => c.mine && !s.revealed[i] && !s.flagged[i]) : mine);
    const live = sealLoss(toLive(s, [], 0));
    expect(live.board.sealed).toBe(true);
    live.board.cells.forEach((c, i) => { if (!live.revealed[i]) expect(c).toEqual({ mine: false, adj: 0 }); });
  });
});
