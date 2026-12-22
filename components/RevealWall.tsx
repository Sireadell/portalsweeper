"use client";
import Link from "next/link";
import { memo, useEffect, useMemo, useState } from "react";
import { MAKERS, makerOf, makerTile, type MakerId } from "@/lib/makers";
import { getOwnedPortalMetas } from "./deps";
import { useWallet } from "./useWallet";
import StreakChip, { readWallet, rememberWallet, type KnownWallet } from "./StreakChip";

const TOTAL = 500;
const PART = 100; // Portals under one heading
const CHUNK = 20; // Portals per block. The browser skips drawing blocks that are off screen
type Wall = { total: number; cleared: number[] };
type Tab = "mine" | "all";

const tileOf = (id: MakerId) => ({ ["--mk-tile" as string]: `url(${makerTile(MAKERS[id])})` });

// One Portal: covered in its maker's material until somebody clears it, then its own art.
// Every one links to the try page, so the collection doubles as a picker.
const Cell = memo(function Cell({ id, cleared, owned }: { id: number; cleared: boolean; owned: boolean }) {
  return (
    <Link
      href={`/try?id=${id}`}
      prefetch={false}
      className="mkp-cell"
      data-own={owned || undefined}
      aria-label={`Portal ${id}, ${cleared ? "cleared" : "not cleared yet"}${owned ? ", yours" : ""}`}
      style={tileOf(makerOf(id).id)}
    >
      {cleared && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/portals/${id}.webp`} alt="" loading="lazy" decoding="async" width={128} height={128} />
      )}
      <b>{id}</b>
    </Link>
  );
});

export default function RevealWall() {
  const { address, connect, busy, error } = useWallet();
  const [wall, setWall] = useState<Wall | null>(null);
  const [wallErr, setWallErr] = useState(false);
  const [known, setKnown] = useState<KnownWallet | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [material, setMaterial] = useState<MakerId | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/wall", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Wall>) : Promise.reject(new Error("bad"))))
      .then((d) => live && setWall(d))
      .catch(() => live && setWallErr(true));
    const w = readWallet();
    if (w) { setKnown(w); if (w.ids.length > 0) setTab("mine"); }
    return () => { live = false; };
  }, []);

  // A wallet connected on this page replaces the remembered one.
  useEffect(() => {
    if (!address) return;
    let live = true;
    getOwnedPortalMetas(address)
      .then((m) => {
        if (!live) return;
        const ids = m.map((c) => c.id);
        rememberWallet(address, ids);
        setKnown({ address, ids });
        if (ids.length > 0) setTab("mine");
      })
      .catch(() => { /* keep whatever we had */ });
    return () => { live = false; };
  }, [address]);

  const cleared = useMemo(() => new Set(wall?.cleared ?? []), [wall]);
  const owned = useMemo(() => new Set(known?.ids ?? []), [known]);
  const mine = known?.ids ?? [];
  const mineCleared = mine.filter((id) => cleared.has(id)).length;
  const ids = useMemo(() => Array.from({ length: TOTAL }, (_, i) => i + 1).filter((id) => !material || makerOf(id).id === material), [material]);
  const parts = useMemo(() => Array.from({ length: Math.ceil(ids.length / PART) }, (_, i) => ids.slice(i * PART, (i + 1) * PART)), [ids]);
  const cells = (list: number[]) => list.map((id) => <Cell key={id} id={id} cleared={cleared.has(id)} owned={owned.has(id)} />);

  return (
    <>
      <h1 className="mkp-h1">Collection</h1>
      <p className="mkp-lead">500 Portals, each covered in its maker&apos;s material. When somebody clears a Portal&apos;s daily board, the cover comes off here. Portal of the day clears don&apos;t count. Tap one to try it.</p>

      <div role="status">
        {wallErr ? (
          <p className="mkp-err mt-5">Could not read which Portals are cleared. Refresh to try again.</p>
        ) : tab === "all" ? (
          <div className="mkp-count">
            <b>{wall ? wall.cleared.length : "…"}</b>
            <span>of {TOTAL} cleared</span>
          </div>
        ) : mine.length > 0 ? (
          <div className="mkp-count"><b>{wall ? mineCleared : "…"}</b><span>of your {mine.length} cleared</span></div>
        ) : null}
      </div>

      <div className="mkp-tools">
        <div className="mkp-seg" role="tablist" aria-label="Whose Portals">
          <button type="button" role="tab" aria-selected={tab === "all"} onClick={() => setTab("all")}>Everyone</button>
          <button type="button" role="tab" aria-selected={tab === "mine"} onClick={() => setTab("mine")}>My Portals</button>
        </div>
        {tab === "all" && (
          <div className="mkp-makers" role="group" aria-label="Show one material">
            <button type="button" aria-pressed={material === null} onClick={() => setMaterial(null)}>All</button>
            {Object.values(MAKERS).map((m) => (
              <button key={m.id} type="button" aria-pressed={material === m.id} onClick={() => setMaterial(m.id)} style={tileOf(m.id)}><i aria-hidden />{m.material}</button>
            ))}
          </div>
        )}
      </div>

      {tab === "mine" ? (
        mine.length > 0 ? (
          <>
            <StreakChip className="mt-5" />
            <div className="mkp-gal mkp-gal-big mt-5" aria-label="Your Portals">{cells(mine)}</div>
            <Link href="/play" className="mkp-btn mt-6">Play today&apos;s boards</Link>
          </>
        ) : (
          <div className="mkp-none">
            {known ? (
              <p>This wallet holds no Portals yet.</p>
            ) : (
              <>
                <p>Connect your wallet to see the Portals you own.</p>
                <button type="button" className="mkp-btn mt-4" onClick={connect} disabled={busy}>{busy ? "Waiting for your wallet…" : "Connect wallet"}</button>
                {error && <p className="mkp-err mt-3" role="alert">{error}</p>}
              </>
            )}
          </div>
        )
      ) : (
        parts.map((list, i) => (
          <section key={`${material}-${i}`} aria-label={`Portals ${list[0]} to ${list[list.length - 1]}`}>
            <h2 className="mkp-gal-h">{material ? `${ids.length} in ${MAKERS[material].material.toLowerCase()}` : `${list[0]} to ${list[list.length - 1]}`}</h2>
            {Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, k) => (
              <div key={k} className="mkp-gal mkp-gal-part">{cells(list.slice(k * CHUNK, (k + 1) * CHUNK))}</div>
            ))}
          </section>
        ))
      )}
      <p className="mkp-p mt-10"><Link href="/hall" className="mkp-link">See past winners</Link></p>
    </>
  );
}
