"use client";
import { useEffect, useRef, useState } from "react";
import { makerVars } from "@/lib/makers";
import { portalLabel } from "@/lib/names";
import { FlagIcon, tileSpot } from "./DuelBoards";

type SeatView = {
  state: "waiting" | "playing" | "won" | "lost";
  revealed: boolean[];
  flagged: boolean[];
  adj: (number | null)[];
  elapsed: number;
  opened: number;
  mines?: boolean[];
  hit?: number;
};
type Seat = { role: string; name: string | null; wallet: string; view: SeatView };
type Answer = {
  code: string;
  kind: "ranked" | "race";
  tags: string[];
  startedAt: number;
  endedAt: number | null;
  delayMs: number;
  serverNow: number;
  viewers: number;
  cols: number;
  rows: number;
  seats: Seat[];
  portal: { id: number; name: string; image: string };
};

const STATE_TEXT = { waiting: "Getting ready", playing: "Playing", won: "Cleared it", lost: "Hit a mine" } as const;
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const who = (s: Seat) => s.name ?? s.wallet;

const MineIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden><path d="M12 1.5v21M1.5 12h21M4.6 4.6l14.8 14.8M19.4 4.6 4.6 19.4" stroke="currentColor" strokeWidth="2.300" strokeLinecap="round" /><circle cx="12" cy="12" r="6.600" fill="currentColor" /></svg>
);

// As wide as its column, but never taller than the screen can show, whatever the board's shape.
function Grid({ a, seat }: { a: Answer; seat: Seat }) {
  const v = seat.view;
  const done = !!v.mines;
  return (
    <div
      role="img"
      aria-label={`${v.opened} percent of the safe tiles are open`}
      className="mkp-mini"
      style={{ ["--c" as string]: a.cols, gridTemplateColumns: `repeat(${a.cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${a.rows}, minmax(0, 1fr))`, aspectRatio: `${a.cols} / ${a.rows}`, maxWidth: `min(560px, calc((100svh - 260px) * ${a.cols} / ${a.rows}))` }}
    >
      {v.revealed.map((open, i) => {
        const mine = done && v.mines![i];
        const n = v.adj[i];
        const flag = !mine && !open && v.flagged[i];
        const shut = !mine && !open && !flag;
        return (
          <i key={i} data-open={open && !mine} data-n={open && !mine && n ? n : undefined} data-flag={flag} data-mine={mine} data-hit={mine && v.hit === i} style={shut ? { backgroundPosition: tileSpot(i, a.cols) } : undefined}>
            {mine ? <MineIcon /> : open ? n || "" : flag ? <FlagIcon /> : ""}
          </i>
        );
      })}
    </div>
  );
}

// A read only, 15 seconds late picture of a game. No sign-in. Used by /watch/CODE and by the event page.
export default function LiveBoard({ code }: { code: string }) {
  const [a, setA] = useState<Answer | null>(null);
  const [gone, setGone] = useState(false);
  const [viewers, setViewers] = useState<number | null>(null);
  const got = useRef(0);
  const [, tick] = useState(0);

  useEffect(() => {
    let stop = false;
    async function load() {
      try {
        const r = await fetch(`/api/live?id=${encodeURIComponent(code)}`, { cache: "no-store" });
        if (stop) return;
        if (r.status === 404) return setGone(true);
        if (!r.ok) return;
        const j = (await r.json()) as Answer;
        got.current = Date.now();
        setGone(false);
        setA(j);
      } catch { /* the next poll tries again */ }
    }
    void load();
    const poll = setInterval(load, 2000);
    const clock = setInterval(() => tick((n) => n + 1), 1000);
    return () => { stop = true; clearInterval(poll); clearInterval(clock); };
  }, [code]);

  // A viewer tab says it is open: right away, then every 15 seconds.
  useEffect(() => {
    let stop = false;
    const tab = Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => x.toString(16).padStart(2, "0")).join("");
    async function beat() {
      try {
        const r = await fetch("/api/live", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "heartbeat", id: code, tab }) });
        if (!stop && r.ok) setViewers((await r.json()).viewers);
      } catch { /* ignore */ }
    }
    void beat();
    const t = setInterval(beat, 15000);
    return () => { stop = true; clearInterval(t); };
  }, [code]);

  if (gone && !a)
    return (
      <p className="mkp-none" role="status">
        This game is over, or the link is wrong. <a className="underline underline-offset-4" href="/live">See what is live now</a>.
      </p>
    );
  if (!a) return <p className="mkp-none" role="status" aria-busy>Loading the game…</p>;

  const since = Math.max(0, (Date.now() - got.current) / 1000);
  const allDone = a.seats.length > 0 && a.seats.every((s) => s.view.mines);
  const count = Math.max(viewers ?? 0, a.viewers);
  return (
    <section aria-label="Live game" className="mkp-embed" style={makerVars(a.portal.id)}>
      <p className="mkp-sm mb-4 mt-2">{portalLabel(a.portal.id)}{a.tags.length ? `. ${a.tags.join(", ")}` : ""}. {count} watching.</p>
      <div className={a.seats.length > 1 ? "mkp-duel" : ""}>
        {a.seats.map((s) => {
          const shown = s.view.state === "playing" ? s.view.elapsed + since : s.view.elapsed;
          return (
            <div key={s.role} className="min-w-0">
              <div className="mkp-duel-head">
                <b>{who(s)}</b>
                <span className="tabular-nums">{STATE_TEXT[s.view.state]}, {fmt(shown)}, {s.view.opened}%</span>
              </div>
              <Grid a={a} seat={s} />
            </div>
          );
        })}
        {a.seats.length === 0 && <p className="mkp-none">Waiting for the first player to sit down.</p>}
      </div>
      <p className="mkp-sm mt-4">
        {allDone ? "The game is over. This is the final board." : `Shown ${Math.round(a.delayMs / 1000)} seconds late, so nobody can use it to help the player. The mines stay hidden until the game ends.`}
      </p>
    </section>
  );
}
