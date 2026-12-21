// Fair boards: every board can be finished by thinking alone, from a marked starting tile.
// Deterministic like the rest of the engine, so anyone can rebuild a day's board and check it.
import { neighbors } from "./grid";
import type { Cell } from "./types";

// First day that uses fair boards (YYYY-MM-DD). It must be a day that has not started yet, because a board may
// never change while people are playing it. Unset means every day keeps the original boards.
// It is a public setting: the browser needs it too, to rebuild a finished day's board.
export function isFairDay(date: string, from: string | undefined = process.env.NEXT_PUBLIC_FAIR_FROM): boolean {
  return !!from && /^\d{4}-\d{2}-\d{2}$/.test(from) && date >= from;
}

// Taller than wide, so a whole board fits a phone with tiles a finger can hit.
export const FAIR_TIERS: Record<string, { cols: number; rows: number; mines: number }> = {
  Common: { cols: 8, rows: 10, mines: 12 }, // 15.0%
  Uncommon: { cols: 9, rows: 11, mines: 16 }, // 16.2%
  Rare: { cols: 10, rows: 12, mines: 19 }, // 15.8%
  Epic: { cols: 10, rows: 14, mines: 22 }, // 15.7%
  Legendary: { cols: 10, rows: 16, mines: 25 }, // 15.6%
};

// The search stops after this many steps and calls the board unsolved. A step count, never a clock, so the
// answer is the same on every machine.
const MAX_STEPS = 20_000;

type Group = { tiles: number[]; byMines: Map<number, Set<number>> }; // mines used -> tiles that can be a mine then

// Hidden tiles that must be safe, given only what is open. An empty list means the player would have to guess.
export function provenSafe(cells: Cell[], open: boolean[], cols: number, rows: number, mines: number): number[] {
  const rules: { tiles: number[]; need: number }[] = [];
  for (let i = 0; i < cells.length; i++) {
    if (!open[i]) continue;
    const tiles = neighbors(i, cols, rows).filter((n) => !open[n]);
    if (tiles.length) rules.push({ tiles, need: cells[i].adj });
  }

  // Easy steps first: a number whose mines are all found, or whose hidden tiles are all mines.
  const known = new Map<number, 0 | 1>();
  const rest = (r: { tiles: number[]; need: number }) => ({
    tiles: r.tiles.filter((t) => !known.has(t)),
    need: r.need - r.tiles.filter((t) => known.get(t) === 1).length,
  });
  for (let changed = true; changed; ) {
    changed = false;
    for (const r of rules) {
      const { tiles, need } = rest(r);
      if (!tiles.length || (need !== 0 && need !== tiles.length)) continue;
      for (const t of tiles) known.set(t, need === 0 ? 0 : 1);
      changed = true;
    }
  }
  const easy = [...known].filter(([, v]) => v === 0).map(([t]) => t);
  if (easy.length) return easy;

  // Harder steps: split the numbers into groups that share tiles and try every arrangement of each group.
  const left = rules.map(rest).filter((r) => r.tiles.length);
  const groups: Group[] = [];
  const grouped = new Set<number>();
  let steps = 0;
  for (let first = 0; first < left.length; first++) {
    if (grouped.has(first)) continue;
    grouped.add(first);
    const mine = [left[first]];
    const tiles = [...left[first].tiles];
    for (let k = 0; k < tiles.length; k++) {
      left.forEach((r, j) => {
        if (grouped.has(j) || !r.tiles.includes(tiles[k])) return;
        grouped.add(j);
        mine.push(r);
        for (const t of r.tiles) if (!tiles.includes(t)) tiles.push(t);
      });
    }
    const touching = new Map(tiles.map((t) => [t, mine.filter((r) => r.tiles.includes(t))]));
    const guess = new Map<number, 0 | 1>();
    const byMines: Group["byMines"] = new Map();
    const tryTile = (k: number, used: number) => {
      if (++steps > MAX_STEPS) return;
      if (k === tiles.length) {
        const can = byMines.get(used) ?? new Set<number>();
        for (const [t, v] of guess) if (v === 1) can.add(t);
        byMines.set(used, can);
        return;
      }
      for (const v of [0, 1] as const) {
        guess.set(tiles[k], v);
        const fits = touching.get(tiles[k])!.every((r) => {
          let sum = 0;
          let blank = 0;
          for (const t of r.tiles) {
            const g = guess.get(t);
            if (g === undefined) blank++;
            else sum += g;
          }
          return sum <= r.need && sum + blank >= r.need;
        });
        if (fits) tryTile(k + 1, used + v);
        guess.delete(tiles[k]);
      }
    };
    tryTile(0, 0);
    if (steps > MAX_STEPS) return [];
    groups.push({ tiles, byMines });
  }

  // The number of mines left on the board can rule arrangements out too.
  const inGroups = new Set(groups.flatMap((g) => g.tiles));
  const outside: number[] = [];
  for (let i = 0; i < cells.length; i++) if (!open[i] && !known.has(i) && !inGroups.has(i)) outside.push(i);
  const minesLeft = mines - [...known.values()].filter((v) => v === 1).length;
  const totals = (skip: number) => {
    let sums = new Set([0]);
    groups.forEach((g, j) => {
      if (j === skip) return;
      const next = new Set<number>();
      for (const a of sums) for (const b of g.byMines.keys()) next.add(a + b);
      sums = next;
    });
    return [...sums];
  };
  const safe: number[] = [];
  groups.forEach((g, j) => {
    const others = totals(j);
    const can = new Set<number>();
    for (const [used, tiles] of g.byMines) {
      const possible = others.some((o) => minesLeft - used - o >= 0 && minesLeft - used - o <= outside.length);
      if (possible) for (const t of tiles) can.add(t);
    }
    for (const t of g.tiles) if (!can.has(t)) safe.push(t);
  });
  const mineOutside = totals(-1).some((s) => minesLeft - s > 0 && minesLeft - s <= outside.length);
  if (!mineOutside) safe.push(...outside);
  return safe;
}

function openFrom(cells: Cell[], open: boolean[], from: number, cols: number, rows: number): void {
  const stack = [from];
  while (stack.length) {
    const i = stack.pop() as number;
    if (open[i]) continue;
    open[i] = true;
    if (cells[i].adj === 0) stack.push(...neighbors(i, cols, rows));
  }
}

// The tiles that open together with the starting tile.
export function openingFrom(cells: Cell[], start: number, cols: number, rows: number): boolean[] {
  const open = new Array<boolean>(cells.length).fill(false);
  openFrom(cells, open, start, cols, rows);
  return open;
}

// Can the whole board be cleared from the starting tile without one guess, using none of the Portal's powers?
export function solvesWithoutGuess(cells: Cell[], start: number, cols: number, rows: number, mines: number): boolean {
  if (cells[start].mine) return false;
  const open = openingFrom(cells, start, cols, rows);
  let hidden = open.filter((o) => !o).length;
  while (hidden > mines) {
    const safe = provenSafe(cells, open, cols, rows, mines);
    if (!safe.length) return false;
    for (const i of safe) openFrom(cells, open, i, cols, rows);
    hidden = open.filter((o) => !o).length;
  }
  return true;
}

// The fewest taps that clear the board without flags. Used to throw out boards that are over in a few taps.
export function fewestTaps(cells: Cell[], cols: number, rows: number): number {
  const open = new Array<boolean>(cells.length).fill(false);
  let taps = 0;
  cells.forEach((c, i) => {
    if (c.mine || c.adj !== 0 || open[i]) return;
    taps++;
    openFrom(cells, open, i, cols, rows);
  });
  cells.forEach((c, i) => { if (!c.mine && !open[i]) taps++; });
  return taps;
}

// A ranked board is the same for everyone, turned over one of four ways by the player's wallet. Every version needs
// the same taps and the same thinking, but a picture of someone else's board does not line up with yours.
export function flipIndex(i: number, way: number, cols: number, rows: number): number {
  const x = i % cols;
  const y = Math.floor(i / cols);
  return (way & 2 ? rows - 1 - y : y) * cols + (way & 1 ? cols - 1 - x : x);
}
