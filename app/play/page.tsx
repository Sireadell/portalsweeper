"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Board, PortalMeta } from "@/lib/types";
import type { Move } from "@/lib/game";
import type { LiveState } from "@/lib/live";
import { getOwnedPortalMetas } from "@/components/deps";
import { todayUTC } from "@/components/dailySalt";
import { useWallet } from "@/components/useWallet";
import GameScreen from "@/components/GameScreen";
import BoardSkeleton from "@/components/BoardSkeleton";
import StreakChip, { rememberWallet } from "@/components/StreakChip";
import { makerOf, makerVars } from "@/lib/makers";
import { portalLabel } from "@/lib/names";
import { shortWallet } from "@/lib/walletId";

export default function PlayPage() {
  const { address, error, busy, connect, disconnect } = useWallet();
  const [portals, setPortals] = useState<PortalMeta[] | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [picked, setPicked] = useState<PortalMeta | null>(null);
  const [board, setBoard] = useState<{ board: Board; live: LiveState } | null>(null);
  const [boardErr, setBoardErr] = useState(false);
  const date = todayUTC();

  useEffect(() => {
    if (!address) return;
    let live = true;
    setPortals(null);
    setLoadErr(false);
    getOwnedPortalMetas(address)
      .then((m) => { if (live) { setPortals(m); rememberWallet(address, m.map((c) => c.id)); } })
      .catch(() => live && setLoadErr(true));
    return () => { live = false; };
  }, [address]);

  // The server builds today's board (it holds the salt) and keeps its mines: the browser gets a
  // covered board and the game so far, then sends each move back.
  useEffect(() => {
    if (!picked) return;
    let live = true;
    setBoard(null);
    setBoardErr(false);
    fetch(`/api/board?token=${picked.id}`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ board: Board; live: LiveState }>) : Promise.reject(new Error("bad"))))
      .then((b) => live && setBoard(b))
      .catch(() => live && setBoardErr(true));
    return () => { live = false; };
  }, [picked, date]);

  async function move(m: Move): Promise<LiveState> {
    const r = await fetch("/api/board", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: picked!.id, move: m }),
    });
    if (!r.ok) throw new Error("move failed");
    return (await r.json()).live as LiveState;
  }

  if (address && picked && board)
    return (
      <main className="page">
        <GameScreen meta={picked} board={board.board} live={board.live} remote={move} mode="daily" address={address} onBack={() => setPicked(null)} />
      </main>
    );
  if (address && picked)
    return (
      <main className="page">
        {boardErr ? (
          <div className="mkp-in mkp-s pt-10">
            <p className="mkp-err" role="alert">Could not load today&apos;s board. Check your connection, then pick the Portal again.</p>
            <button type="button" className="mkp-btn mt-5" onClick={() => setPicked(null)}>Back to my Portals</button>
          </div>
        ) : <BoardSkeleton text="Loading today's board…" />}
      </main>
    );

  return (
    <main className="mkp">
      <div className="mkp-in">
        {!address ? (
          <section className="mkp-hero">
            <div className="mkp-hero-pic">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/makers/weaver.webp" alt="" width={1080} height={1080} />
            </div>
            <div className="mkp-hero-txt">
              <h1 className="mkp-h1">Portals I Own</h1>
              <p className="mkp-lead">Every Portal you own has one ranked board of its own each day. Clear it and the cover comes off on the All 500 Portals page.</p>
              <button type="button" className="mkp-btn mkp-wide mt-6" onClick={connect} disabled={busy}>{busy ? "Waiting for your wallet…" : "Connect wallet"}</button>
              {error && <p className="mkp-err mt-3" role="alert">{error}</p>}
              <p className="mkp-p mt-5">Don&apos;t own one? <Link href="/try" className="mkp-link">Pick a Portal</Link>, no wallet needed.</p>
            </div>
          </section>
        ) : (
          <>
            <div className="mkp-who"><span>{shortWallet(address)}</span><button type="button" onClick={disconnect}>Disconnect</button></div>
            <h1 className="mkp-h1">Portals I Own</h1>
            {!portals && !loadErr && <p className="mkp-lead" role="status">Looking for your Portals…</p>}
            {loadErr && <p className="mkp-err mt-5" role="alert">Could not read your Portals right now. Refresh to try again.</p>}
            {portals && portals.length === 0 && (
              <>
                <p className="mkp-lead">This wallet holds no Portals yet. You can still try any of the 500.</p>
                <Link href="/try" className="mkp-btn mt-6">Pick a Portal</Link>
              </>
            )}
            {portals && portals.length > 0 && (
              <>
                <p className="mkp-lead">Each one has a ranked board today. Pick one to play.</p>
                <StreakChip address={address} ids={portals.map((c) => c.id)} className="mt-5" />
                <ul className="mkp-gal mkp-gal-big mt-6">
                  {portals.map((c) => (
                    <li key={c.id}>
                      <button type="button" className="mkp-cell w-full" style={makerVars(c.id)} onClick={() => setPicked(c)} aria-label={`Play ${portalLabel(c.id)}, ${makerOf(c.id).material}`}><b>{c.id}</b></button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
