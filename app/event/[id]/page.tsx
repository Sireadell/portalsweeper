"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import BackPanel, { type EventData, type NoEvent } from "@/components/BackPanel";
import LiveBoard from "@/components/LiveBoard";
import { PORTALDOT_MAINNET } from "@/lib/types";

// /event/RACE: the backing event of a head-to-head race. Anyone can watch; backing needs a wallet.
// The race itself is the live board (15 seconds behind, never a mine).
export default function EventPage() {
  const { id } = useParams<{ id: string }>();
  const [event, setEvent] = useState<EventData | null>(null);
  const [race, setRace] = useState<NoEvent | null>(null);
  const [escrow, setEscrow] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "off">(PORTALDOT_MAINNET ? "off" : "loading");

  const load = useCallback(async () => {
    if (PORTALDOT_MAINNET) return; // backing only ever ran on the testnet
    try {
      const r = await fetch(`/api/predict?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      if (r.status === 404) return setState("missing");
      if (r.status === 503) return setState("off");
      if (!r.ok) return;
      const j = await r.json();
      setEvent(j.event ?? null);
      setRace(j.race ?? null);
      setEscrow(j.escrow ?? j.event?.escrow ?? null);
      setState("ready");
    } catch { /* the next poll tries again */ }
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  const over = event?.status === "settled" || event?.status === "refunded";
  useEffect(() => {
    if (over || PORTALDOT_MAINNET) return;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [over, load]);

  if (state === "missing")
    return (
      <main className="mkp">
        <div className="mkp-in mkp-s">
          <h1 className="mkp-h1">There is no race at this link</h1>
          <Link className="mkp-btn mt-6" href="/challenge">Play a Friend</Link>
        </div>
      </main>
    );
  if (state === "off")
    return (
      <main className="mkp">
        <div className="mkp-in mkp-s">
          <h1 className="mkp-h1">Backing a player isn&apos;t open</h1>
          <p className="mkp-lead">You can still watch the race.</p>
          <Link className="mkp-btn mt-6" href={`/watch/${encodeURIComponent(id)}`}>Watch the race</Link>
        </div>
      </main>
    );
  if (state === "loading") return <main className="mkp" aria-busy><div className="mkp-in"><p className="mkp-p" role="status">Loading the race…</p></div></main>;

  return (
    <main className="mkp">
      <div className="mkp-in mkp-m">
        <h1 className="mkp-h1">{over ? "Race over" : event?.status === "locked" ? "Race in progress" : event ? "Back a player" : "Backing"}</h1>
        <p className="mkp-lead">Two players race on the same board. You put testnet tPOT on the one you think wins, and backers of the winner share the pot. These are test coins with no value.</p>
        <div className="mkp-step"><BackPanel id={id} event={event} race={race} escrow={escrow} onChange={load} /></div>
        <h2 className="mkp-h2 mkp-sec">The race</h2>
        <LiveBoard code={id} />
        <p className="mt-6 flex flex-wrap gap-x-6">
          <Link href={`/watch/${id}`} className="mkp-link">Watch page</Link>
          <Link href="/challenge" className="mkp-link">Make your own race</Link>
        </p>
      </div>
    </main>
  );
}
