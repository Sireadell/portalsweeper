"use client";
import { TWISTS, type TwistId, twistById } from "@/lib/twists";

// Pick a harder way to play before the first move. Locked once the board is open so nobody
// switches rules halfway. Display only: it never changes the board or the winner check.
export default function TwistPicker({ value, onChange, locked }: { value: TwistId; onChange: (id: TwistId) => void; locked: boolean }) {
  const t = twistById(value);
  return (
    <div aria-label="How hard do you want it?">
      <h3 className="mkg-h">How hard</h3>
      <div className="mkg-picks" role="group">
        {TWISTS.map((x) => (
          <button key={x.id} type="button" className="mkg-pick" aria-pressed={value === x.id} disabled={locked && value !== x.id} onClick={() => onChange(x.id)}>
            {x.name}
          </button>
        ))}
      </div>
      {value !== "classic" && <p className="mkg-small" role="status">{t.why}{locked ? " Locked for this board." : ""}</p>}
    </div>
  );
}
