// An unranked game in progress, kept in this browser so a phone that closes the tab does not lose it.
// Never used for ranked games or races: those are kept safe elsewhere.
import { newGame, replay, type GameState as Raw, type Move } from "../lib/game";
import type { Board } from "../lib/types";
import type { TwistId } from "../lib/twists";
import type { CpuLevel } from "../lib/cpu";

const KEY = "portalsweeper:unfinished";
const KEEP_MS = 24 * 3600_000;

export type SavedGame = { v: 1; mode: string; board: Board; moves: Move[]; elapsed: number; twist: TwistId; cpu: CpuLevel; at: number };
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function store(): Store | null {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}

// The game to go back to, or null. A page can call this to know which Portal to open again.
export function readSavedGame(now = Date.now(), s: Store | null = store()): SavedGame | null {
  try {
    const g = JSON.parse(s?.getItem(KEY) ?? "null") as SavedGame | null;
    if (!g || g.v !== 1 || !Array.isArray(g.moves) || !g.moves.length || now - g.at > KEEP_MS) return null;
    if (g.board.cells.length !== g.board.cols * g.board.rows) return null;
    return playedBack(g).status === "playing" ? g : null;
  } catch { return null; }
}
export function playedBack(g: SavedGame): Raw {
  return g.moves.length ? replay(g.board, g.moves) : newGame(g.board);
}
export function writeSavedGame(g: Omit<SavedGame, "v" | "at">, now = Date.now(), s: Store | null = store()): void {
  try { s?.setItem(KEY, JSON.stringify({ v: 1, at: now, ...g })); } catch { /* storage may be blocked, play still works */ }
}
export function clearSavedGame(s: Store | null = store()): void {
  try { s?.removeItem(KEY); } catch { /* nothing to clear */ }
}
