// Live games on the server. Today's mines never leave the server: the browser sends one move at a
// time, the server replays the whole log on the real board and sends back only what is now open.
// The full board goes out once the game is over. Time is the server clock, first reveal to last move.
import * as G from "./game";
import type { Board, Cell } from "./types";
import type { RecordStore, StoredMove } from "./records";
import { perStore } from "./cache";

export type LiveState = {
  board: Board; // hidden cells read { mine: false, adj: 0 } until the game is over
  revealed: boolean[];
  flagged: boolean[];
  shielded: number[];
  shieldsLeft: number;
  status: G.Status;
  started: boolean;
  hit?: number;
  moves: G.Move[];
  elapsed: number; // seconds on the server clock since the first reveal (final time once over)
};

const HIDDEN: Cell = { mine: false, adj: 0 };
const over = (s: G.GameState) => s.status === "won" || s.status === "lost";

export function maskBoard(board: Board, revealed: boolean[]): Board {
  return { ...board, cells: board.cells.map((c, i) => (revealed[i] ? c : HIDDEN)) };
}

function apply(s: G.GameState, m: G.Move): G.GameState {
  if (m.action === "reveal") return G.reveal(s, m.idx);
  if (m.action === "flag") return G.flag(s, m.idx);
  return G.chord(s, m.idx);
}

// Server seconds from the first reveal to the end (or to now while the game runs), to a tenth. A live race passes
// `from`, the moment it started for both players, so waiting before the first tap costs time.
export function liveSeconds(log: StoredMove[], g: G.GameState, now: number, from?: number): number {
  const start = from ?? log.find((m) => m.action === "reveal")?.t;
  if (start === undefined) return 0;
  const end = over(g) ? endedAt(g, log) : now;
  return Math.round(Math.max(0, end - start) / 100) / 10;
}

// Does this move match move number k of the game? The first tap of a fair board is kept as the marked tile, wherever
// the player really tapped.
function isMove(g: G.GameState, k: number, m: G.Move): boolean {
  const x = g.moves[k];
  if (x.action !== m.action) return false;
  if (x.idx === m.idx) return true;
  return m.action === "reveal" && x.idx === g.board.start && g.moves.findIndex((y) => y.action === "reveal") === k;
}

// A browser that lost its connection sends the move again. It says how many moves it had seen (seq): if the same move
// is already in the game from that point on, this is the same tap arriving twice and must not count again. Without
// this, a flag sent twice would come off, and the first tap of a fair board sent twice would open the tile under the
// finger. Moves without a seq always count, as before.
export function isRepeat(g: G.GameState, m: G.Move & { seq?: number }): boolean {
  if (m.seq === undefined) return false;
  for (let k = m.seq; k < g.moves.length; k++) if (isMove(g, k, m)) return true;
  return false;
}

export function replayLog(board: Board, log: StoredMove[]): G.GameState {
  return log.reduce((s, m) => (isRepeat(s, m) ? s : apply(s, m)), G.newGame(board));
}

// When a finished game ended. Two taps sent together can leave a move in the log behind the one that ended the game,
// so only moves that changed something count. The last of those is the end.
export function endedAt(g: G.GameState, log: StoredMove[]): number {
  let k = 0;
  for (const m of log) if (isMove(g, k, m) && ++k === g.moves.length) return m.t;
  return log[log.length - 1].t;
}

export function toLive(g: G.GameState, log: StoredMove[], now: number, from?: number): LiveState {
  return {
    board: over(g) ? g.board : maskBoard(g.board, g.revealed),
    revealed: g.revealed,
    flagged: g.flagged,
    shielded: g.shielded,
    shieldsLeft: g.shieldsLeft,
    status: g.status,
    started: g.started,
    hit: g.hit,
    moves: g.moves,
    elapsed: liveSeconds(log, g, now, from),
  };
}

// A lost ranked game on a fair board shows only the mine that was hit. The full board would hand today's layout to
// anyone willing to lose one try on a spare wallet. A friend race does the same while the other player is still on it.
export function sealLoss(live: LiveState): LiveState {
  if (live.status !== "lost" || live.board.start === undefined) return live;
  return { ...live, board: { ...maskBoard(live.board, live.revealed), sealed: true } };
}

// A move as the browser sends it. seq is optional: the length of `moves` in the last answer the browser got.
export type SentMove = G.Move & { seq?: number };

export function parseMove(x: unknown): SentMove | null {
  if (!x || typeof x !== "object") return null;
  const { action, idx, seq } = x as Record<string, unknown>;
  if (action !== "reveal" && action !== "flag" && action !== "chord") return null;
  if (typeof idx !== "number" || !Number.isInteger(idx) || idx < 0 || idx > 10_000) return null;
  if (seq === undefined || seq === null) return { action, idx };
  if (typeof seq !== "number" || !Number.isInteger(seq) || seq < 0 || seq > 10_000) return null;
  return { action, idx, seq };
}

// A real game needs far fewer moves than this. It stops a script from filling a log by switching a flag on and off.
export const MAX_LOG = 2000;

// Try one move against the stored log. Moves that change nothing (or come after the end) are not kept.
export function playMove(board: Board, log: StoredMove[], move: SentMove, now: number) {
  const before = replayLog(board, log);
  const skip = over(before) || isRepeat(before, move) || (move.action === "flag" && log.length >= MAX_LOG);
  const after = skip ? before : apply(before, move);
  const stored: StoredMove | null = after === before ? null : { ...move, t: now };
  const full = stored ? [...log, stored] : log;
  return { g: after, log: full, stored, justEnded: !over(before) && over(after) };
}

// Logs of games being played, so a tap does not have to read back what this copy of the site just wrote.
const logs = perStore<StoredMove[]>(500);

// Reads a log ahead of playStored, so it can be fetched side by side with other things.
export async function loadLog(store: RecordStore, key: string): Promise<StoredMove[]> {
  const log = await store.movesGet(key);
  logs(store).set(key, log);
  return log;
}

// Plays one move on a stored game, safely when several arrive together. The database keeps moves in one order and
// says how many it holds. If that is not the number we expected, another move got in between: read the log again and
// let the stored order decide. The result comes only from the stored log, so everyone who works it out gets the same.
// `ended` is true when the game is over and this move was added to it.
export async function playStored(store: RecordStore, key: string, board: Board, move: SentMove, now: number) {
  const cached = logs(store).get(key);
  let log = cached ?? (await loadLog(store, key));
  let p = playMove(board, log, move, now);
  if (cached && !p.stored) {
    log = await loadLog(store, key); // before saying a move does nothing, make sure our copy is not behind
    p = playMove(board, log, move, now);
  }
  if (!p.stored) return { g: p.g, log, ended: false };
  const n = await store.movesAdd(key, p.stored);
  if (n === p.log.length) {
    logs(store).set(key, p.log);
    return { g: p.g, log: p.log, ended: p.justEnded };
  }
  log = await loadLog(store, key);
  const g = replayLog(board, log);
  return { g, log, ended: over(g) };
}

// Clicks that count as moves for the result (flags are free).
export const countMoves = (g: G.GameState) => g.moves.filter((m) => m.action !== "flag").length;

// A Portal's daily board: one shared game per Portal per UTC day, recorded on the server when it ends.
const dayKey = (tokenId: number, date: string) => `day:${date}:${tokenId}`;

export async function dailyState(store: RecordStore, board: Board, now: number): Promise<LiveState> {
  const log = await loadLog(store, dayKey(board.tokenId, board.date));
  return toLive(replayLog(board, log), log, now);
}

export async function dailyMove(store: RecordStore, board: Board, move: SentMove, now: number): Promise<LiveState> {
  const played = await playStored(store, dayKey(board.tokenId, board.date), board, move, now);
  const live = toLive(played.g, played.log, now);
  if (played.ended) // the store keeps one result per Portal per day, so a second call changes nothing
    await store.submit({ tokenId: board.tokenId, date: board.date, won: played.g.status === "won", seconds: live.elapsed, moves: countMoves(played.g) });
  return live;
}
