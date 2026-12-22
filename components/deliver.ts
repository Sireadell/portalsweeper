// Getting a move through a bad connection, exactly once.
// The first copy may have arrived even when its answer did not, and sending it again is not harmless by itself: a
// flag would flip back, and a second first tap would open the tile under the finger, which can be a mine. So every
// move carries `seq`, how many moves the last answer held. It is fixed when the move is first sent and stays the
// same on every retry, which lets the game see a repeat, add nothing and simply answer with the board as it is.
import type { Move } from "../lib/game";
import type { LiveState, SentMove } from "../lib/live";

export type NetState = "ok" | "retrying" | "refused";
const REFUSALS = 3; // a clear "no" this many times is an answer, a lost connection never is
const PAUSES = [600, 1200, 2500, 4000];

const lostConnection = (e: unknown) => e instanceof TypeError || e instanceof SyntaxError || (e instanceof Error && e.message === "slow");

// `last` is the last answer that came back, never what the screen shows: the screen draws flags early.
// Null means the move was refused or the player left. Call it for one move at a time.
export async function deliver(
  call: (m: SentMove) => Promise<LiveState>,
  m: Move,
  last: LiveState | null,
  o: { alive: () => boolean; note: (n: NetState) => void; pause: (ms: number) => Promise<void> },
): Promise<LiveState | null> {
  const sent: SentMove = { action: m.action, idx: m.idx, seq: last?.moves.length ?? 0 };
  let refused = 0;
  for (let tries = 0; o.alive(); tries++) {
    try {
      const next = await call(sent);
      o.note("ok");
      return next;
    } catch (e) {
      if (!lostConnection(e) && ++refused >= REFUSALS) { o.note("refused"); return null; }
      o.note("retrying");
      await o.pause(PAUSES[Math.min(tries, PAUSES.length - 1)]);
    }
  }
  return null;
}
