import { describe, expect, it } from "vitest";
import { deliver, type NetState } from "./deliver";
import { playMove, replayLog, toLive, type LiveState, type SentMove } from "../lib/live";
import type { StoredMove } from "../lib/records";
import type { Board } from "../lib/types";

// 3 by 3, a mine in the top left corner, start in the top right.
const board: Board = {
  tokenId: 1, date: "2026-12-21", cols: 3, rows: 3, mines: 2, rules: [], shields: 0, commit: "0x0", start: 2,
  cells: [true, false, false, false, false, false, true, false, false].map((mine, i) => ({ mine, adj: [0, 1, 0, 2, 2, 0, 0, 1, 0][i] })),
};

// A game that is really kept somewhere else. `plan` says what goes wrong with each call.
type Trouble = "ok" | "lost-before" | "lost-after" | "no";
function far(plan: Trouble[] = [], log: StoredMove[] = []) {
  const box = { log, calls: [] as SentMove[], plan };
  const state = (): LiveState => toLive(replayLog(board, box.log), box.log, 1000);
  const call = async (m: SentMove) => {
    box.calls.push(m);
    const p = box.plan.shift() ?? "ok";
    if (p === "no") throw new Error("That move is not valid.");
    if (p === "lost-before") throw new TypeError("Failed to fetch");
    box.log = playMove(board, box.log, m, 1000).log;
    if (p === "lost-after") throw new TypeError("Failed to fetch");
    return state();
  };
  return { box, call, state };
}
const notes: NetState[] = [];
const o = { alive: () => true, note: (n: NetState) => { notes.push(n); }, pause: async () => {} };
const opened: StoredMove[] = [{ action: "reveal", idx: 2, t: 1 }];

describe("deliver", () => {
  it("does not open the tile under the finger when the answer to the first tap is lost", async () => {
    const f = far(["lost-after", "lost-after"]);
    const live = await deliver(f.call, { action: "reveal", idx: 0 }, null, o); // the finger is on a mine
    expect(live?.status).toBe("playing");
    expect(live?.revealed[2]).toBe(true);
    expect(live?.revealed[0]).toBe(false);
    expect(live?.moves).toHaveLength(1);
    expect(f.box.calls.map((c) => c.seq)).toEqual([0, 0, 0]);
  });
  it("puts one flag down when its answer was lost", async () => {
    const f = far(["lost-after"], [...opened]);
    const live = await deliver(f.call, { action: "flag", idx: 0 }, f.state(), o);
    expect(live?.flagged[0]).toBe(true);
    expect(live?.moves).toHaveLength(2);
  });
  it("takes a flag off once, not twice", async () => {
    const f = far(["lost-after", "lost-after"], [...opened, { action: "flag", idx: 0, t: 2 }]);
    const live = await deliver(f.call, { action: "flag", idx: 0 }, f.state(), o);
    expect(live?.flagged[0]).toBe(false);
  });
  it("sends the move again when it never arrived", async () => {
    const f = far(["lost-before", "lost-before"], [...opened]);
    const live = await deliver(f.call, { action: "flag", idx: 0 }, f.state(), o);
    expect(live?.flagged[0]).toBe(true);
    expect(f.box.calls).toHaveLength(3);
  });
  it("keeps the number from the last answer, whatever is drawn early on the screen", async () => {
    const f = far(["lost-before"], [...opened]);
    const last = f.state();
    last.flagged[0] = true; // drawn early, not in the moves
    await deliver(f.call, { action: "reveal", idx: 3 }, last, o);
    expect(f.box.calls.map((c) => c.seq)).toEqual([1, 1]);
  });
  it("never sends anything but the move itself", async () => {
    const f = far(["lost-after", "lost-before"], [...opened]);
    await deliver(f.call, { action: "flag", idx: 6 }, f.state(), o);
    expect(new Set(f.box.calls.map((c) => JSON.stringify(c))).size).toBe(1);
  });
  it("gives up on a move that is refused, and says so", async () => {
    const f = far(["no", "no", "no"]);
    expect(await deliver(f.call, { action: "reveal", idx: 2 }, null, o)).toBeNull();
    expect(notes.at(-1)).toBe("refused");
  });
  it("stops when the player has left", async () => {
    let here = true;
    const f = far(["lost-before", "lost-before"]);
    expect(await deliver(f.call, { action: "reveal", idx: 2 }, null, { ...o, alive: () => here, pause: async () => { here = false; } })).toBeNull();
    expect(f.box.calls).toHaveLength(1);
  });
});
