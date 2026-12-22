"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { ChallengeBoards, ChallengeView } from "@/lib/challenge";
import DuelBoards from "@/components/DuelBoards";
import { ChallengeResult, RaceBars } from "@/components/ChallengeRoom";
import { makerVars } from "@/lib/makers";
import { portalLabel } from "@/lib/names";
import { PORTALDOT_MAINNET } from "@/lib/types";
import LiveBoard from "@/components/LiveBoard";

type Progress = { creator?: number; opponent?: number };

// A read-only view of a challenge for supporters. No wallet, no signing, never a mine.
function ChallengeWatch({ id }: { id: string }) {
  const [view, setView] = useState<ChallengeView | null>(null);
  const [boards, setBoards] = useState<ChallengeBoards | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [missing, setMissing] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/challenge?id=${encodeURIComponent(id)}&boards=1`, { cache: "no-store" });
      if (r.status === 404) return setMissing(true);
      if (!r.ok) return;
      const j = await r.json();
      setView(j.challenge);
      setBoards(j.boards ?? null);
      setProgress(j.progress ?? null);
    } catch { /* the next poll tries again */ }
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  const settled = view?.settled ?? false;
  useEffect(() => {
    if (settled || missing) return;
    const t = setInterval(load, 1000);
    return () => clearInterval(t);
  }, [settled, missing, load]);

  if (missing)
    return (
      <main className="mkp">
        <div className="mkp-in mkp-s">
          <h1 className="mkp-h1">There is no race at this link</h1>
          <Link className="mkp-btn mt-6" href="/challenge">Race a friend</Link>
        </div>
      </main>
    );
  if (!view) return <main className="mkp" aria-busy><div className="mkp-in"><p className="mkp-p" role="status">Loading the race…</p></div></main>;

  const headline = view.status === "playing" ? "Live now" : view.status === "open" ? "Waiting for the second player" : "Closed";
  return (
    <main className="mkp mkp-maker" style={makerVars(view.tokenId)}>
      <div className="mkp-in mkp-m">
        {view.settled ? <ChallengeResult view={view} me={null} /> : (
          <>
            <h1 className="mkp-h1">{headline}</h1>
            <p className="mkp-lead">{portalLabel(view.tokenId)}. This page updates by itself and never shows where the mines are.</p>
          </>
        )}
        <div className="mt-8 max-w-[640px]">
          {boards ? (
            <DuelBoards view={view} boards={boards} me={null} progress={progress} />
          ) : (
            <>
            {!view.settled && <RaceBars view={view} me={null} progress={progress} />}
            <p className="mkp-none">
              {view.settled ? "The boards are not kept after a race that was never played." : view.duel ? "Both boards appear here once the race is over." : "Each player picks their own time in this race, so the boards stay private until the result is in."}
            </p>
            </>
          )}
        </div>
        <p className="mt-8 flex flex-wrap gap-x-6">
          {view.duel && !view.settled && !PORTALDOT_MAINNET && <Link href={`/event/${id}`} className="mkp-link">Back a player</Link>}
          <Link href="/challenge" className="mkp-link">Make your own race</Link>
        </p>
      </div>
    </main>
  );
}

// /watch/CODE: a live broadcast (a ranked try or a race with a backing event) when the code is one,
// else the plain friend-challenge view. Either way: no sign-in, never a mine.
export default function WatchPage() {
  const { id } = useParams<{ id: string }>();
  const [mode, setMode] = useState<"checking" | "live" | "challenge">("checking");
  useEffect(() => {
    let stop = false;
    fetch(`/api/live?id=${encodeURIComponent(id)}`, { cache: "no-store" })
      .then((r) => { if (!stop) setMode(r.ok ? "live" : "challenge"); })
      .catch(() => { if (!stop) setMode("challenge"); });
    return () => { stop = true; };
  }, [id]);
  if (mode === "checking") return <main className="mkp" aria-busy><div className="mkp-in"><p className="mkp-p" role="status">Loading…</p></div></main>;
  if (mode === "challenge") return <ChallengeWatch id={id} />;
  return (
    <main className="mkp">
      <div className="mkp-in mkp-m">
        <h1 className="mkp-h2">Watching a live game</h1>
        <LiveBoard code={id} />
        <p className="mt-6 flex flex-wrap gap-x-6">
          <Link href="/live" className="mkp-link">All live games</Link>
          <Link href="/cotd" className="mkp-link">Play today&apos;s Portal</Link>
        </p>
      </div>
    </main>
  );
}
