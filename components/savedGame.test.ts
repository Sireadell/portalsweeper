import { beforeEach, describe, expect, it } from "vitest";
import { clearSavedGame, playedBack, readSavedGame, writeSavedGame } from "./savedGame";
import type { Board } from "../lib/types";

const board: Board = {
  tokenId: 9, date: "2026-12-21", cols: 3, rows: 3, mines: 1, rules: [], shields: 0, commit: "0x0", start: 2,
  cells: [true, false, false, false, false, false, false, false, false].map((mine, i) => ({ mine, adj: [0, 1, 0, 1, 1, 0, 0, 0, 0][i] })),
};
const box = new Map<string, string>();
const s = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v); }, removeItem: (k: string) => { box.delete(k); } };
const game = { mode: "practice", board, moves: [{ action: "flag" as const, idx: 0 }], elapsed: 12, twist: "classic" as const, cpu: "off" as const };

describe("saved unranked game", () => {
  beforeEach(() => box.clear());
  it("does not keep a board nobody has started", () => {
    writeSavedGame(game, 1000, s);
    expect(readSavedGame(1000, s)).toBeNull();
  });
  it("comes back with the same board, time and moves", () => {
    const b = { ...board, cells: board.cells.map((c, i) => (i === 6 ? { mine: true, adj: 0 } : i === 3 || i === 4 || i === 7 ? { mine: false, adj: 1 } : c)), mines: 2 };
    writeSavedGame({ ...game, board: b, moves: [{ action: "reveal", idx: 2 }] }, 1000, s);
    const g = readSavedGame(2000, s);
    expect(g?.board.commit).toBe("0x0");
    expect(g?.elapsed).toBe(12);
    expect(playedBack(g!).revealed[2]).toBe(true);
  });
  it("forgets a finished game, an old one and broken data", () => {
    writeSavedGame({ ...game, moves: [{ action: "reveal", idx: 2 }] }, 1000, s); // clears the whole little board
    expect(readSavedGame(1000, s)).toBeNull();
    box.set("portalsweeper:unfinished", "{nope");
    expect(readSavedGame(1000, s)).toBeNull();
    clearSavedGame(s);
    expect(box.size).toBe(0);
  });
});
