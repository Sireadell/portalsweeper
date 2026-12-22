"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { makerVars } from "@/lib/makers";

type Row = {
  code: string;
  kind: "ranked" | "race";
  portal: string;
  image: string;
  tags: string[];
  startedAt: number;
  endedAt: number | null;
  players: { name: string | null; wallet: string }[];
};

const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

// The list names the Portal ("Portal #12"), and the number picks its material.
const vars = (portal: string) => { const n = Number(portal.match(/\d+/)?.[0]); return n ? makerVars(n) : undefined; };

// Every broadcast running right now. No sign-in to look.
export default function LivePage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [skew, setSkew] = useState(0);
  const [, tick] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stop = false;
    async function load() {
      try {
        const r = await fetch("/api/live", { cache: "no-store" });
        if (!r.ok) throw new Error("bad");
        const j = await r.json();
        if (stop) return;
        setRows(j.broadcasts);
        setSkew(j.serverNow - Date.now());
        setFailed(false);
      } catch {
        if (!stop) setFailed(true);
      }
    }
    void load();
    const poll = setInterval(load, 5000);
    const clock = setInterval(() => tick((n) => n + 1), 1000);
    return () => { stop = true; clearInterval(poll); clearInterval(clock); };
  }, []);

  const now = Date.now() + skew;
  return (
    <main className="mkp">
      <div className="mkp-in mkp-m">
        <h1 className="mkp-h1">Watch a Game</h1>
        <p className="mkp-lead">Games people chose to show. You see each board 15 seconds late, and the mines stay hidden until the game ends.</p>
        {rows === null && !failed && <p className="mkp-p mt-6" role="status" aria-busy>Loading…</p>}
        {failed && rows === null && <p className="mkp-err mt-6" role="alert">Could not load the list. Try again in a moment.</p>}
        {rows && rows.length === 0 && (
          <>
            <p className="mkp-none !mt-7">Nobody is showing a game right now. This list checks again by itself.</p>
            <Link href="/cotd" className="mkp-btn mt-6">Play today&apos;s Portal</Link>
          </>
        )}
        {rows && rows.length > 0 && (
          <ul className="mkp-list !mt-7">
            {rows.map((b) => (
              <li key={b.code}>
                <Link href={`/watch/${b.code}`} className="mkp-row">
                  <span className="flex min-w-0 items-center gap-4" style={vars(b.portal)}>
                    <span className="mkp-cover mkp-cover-sm" aria-hidden />
                    <span className="min-w-0">
                      <b className="block truncate">{b.players.length ? b.players.map((p) => p.name ?? p.wallet).join(" vs ") : "Waiting for players"}</b>
                      <small>{b.portal}, {b.endedAt ? "finished" : fmt(now - b.startedAt)}{b.tags.length ? `. ${b.tags.join(", ")}` : ""}</small>
                    </span>
                  </span>
                  <b className="mkp-a shrink-0">Watch</b>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
