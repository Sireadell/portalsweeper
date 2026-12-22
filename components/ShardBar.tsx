"use client";
import { HARD_DAYS, SET_SIZE, WEEKDAYS, shardCount, setComplete, type ShardState } from "@/lib/shards";

// One stamp for each weekday you clear a ranked board. Seven make a set.
export default function ShardBar({ shards, note }: { shards: ShardState; note?: string | null }) {
  const n = shardCount(shards);
  return (
    <section className="mkr-stamps" aria-label="Your day stamps">
      <h3>Day stamps <span>{n} of {SET_SIZE}</span></h3>
      <ul>
        {WEEKDAYS.map((d, i) => {
          const got = !!shards.got[i];
          return (
            <li key={d} data-got={got} data-hard={HARD_DAYS.includes(i)} title={HARD_DAYS.includes(i) ? `${d}: needs a hard clear` : d}>
              <i aria-hidden>{got && <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" /></svg>}</i>
              <span aria-hidden>{d.slice(0, 3)}</span>
              <span className="sr-only">{d}: {got ? "stamped" : "not yet"}</span>
            </li>
          );
        })}
      </ul>
      <p>
        {setComplete(shards) ? "Set complete. " : ""}
        Clear a ranked board to stamp that weekday. Saturday and Sunday need a hard clear: a Rare or bigger Portal, a twist, or a win over a friend. A missed day can be stamped next week. Stamps live in this browser and are not points.
      </p>
      {note && <p className="mkr-stamp-note" role="status">{note}</p>}
    </section>
  );
}
