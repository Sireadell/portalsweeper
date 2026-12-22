import { MiniBoard } from "./DuelBoards";
import type { SeatBoard } from "@/lib/challenge";
import { makerVars } from "@/lib/makers";

// A fixed picture of a race, so a visitor can see one without connecting a wallet. Labelled as an example, with no times or scores.
function sample(rows: string[]): SeatBoard {
  const cells = rows.join("");
  return { cols: rows[0].length, rows: rows.length, revealed: [...cells].map((c) => c === "o"), flagged: [...cells].map((c) => c === "f"), state: "playing" };
}
const LEFT = sample(["........", "..ooo...", ".foooo..", "..ooooo.", "..ooooo.", "..oooof.", "...ooo..", "........", "........", "........"]);
const RIGHT = sample(["oooo....", "oooof...", "ooooo...", "oooooo..", "foooooo.", ".oooooo.", ".ooooof.", "..ooo...", "..oo....", "........"]);

export default function ExampleDuel({ note }: { note?: string }) {
  return (
    <section className="mkp-sec" aria-label="Example of a live race" style={makerVars(404)}>
      <h2 className="mkp-h2">What a race looks like</h2>
      <p className="mkp-p mt-2">{note ?? "You both get the same hidden board and start together after a 3, 2, 1 countdown. You watch each other's tiles come off."} This picture is an example.</p>
      <div className="mkp-duel mt-5" style={{ maxWidth: 520 }}>
        <div><div className="mkp-duel-head"><b>You</b></div><MiniBoard b={LEFT} /></div>
        <div><div className="mkp-duel-head"><b>Your friend</b></div><MiniBoard b={RIGHT} /></div>
      </div>
    </section>
  );
}
