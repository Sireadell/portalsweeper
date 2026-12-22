"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Board, PortalMeta } from "@/lib/types";
import { PORTAL_SUPPLY } from "@/lib/types";
import { generateBoard, getPortalMeta } from "@/components/deps";
import { todayUTC } from "@/components/dailySalt";
import GameScreen, { unfinishedPractice } from "@/components/GameScreen";
import PracticeSetup, { DEFAULT_SETUP, type Setup } from "@/components/PracticeSetup";
import BoardSkeleton from "@/components/BoardSkeleton";
import {
  applyResult, EMPTY_STATS, newPracticeSalt, nextPortalId, parsePortalId, randomPortalId, readStats, tilesForBoard, writeStats,
  type PracticeStats,
} from "@/lib/practice";

type Round = { meta: PortalMeta; salt: string };

export default function PracticePage() {
  const [round, setRound] = useState<Round | null>(null);
  const [started, setStarted] = useState(false);
  const [setup, setSetup] = useState<Setup>(DEFAULT_SETUP);
  const [stats, setStats] = useState<PracticeStats>(EMPTY_STATS);
  const [upNext, setUpNext] = useState(1);
  const [err, setErr] = useState("");
  const won = useRef(false);
  const statsRef = useRef<PracticeStats>(EMPTY_STATS);
  const date = todayUTC();

  const load = useCallback(async (id: number) => {
    setErr("");
    try {
      const meta = await getPortalMeta(id);
      won.current = false;
      setRound({ meta, salt: newPracticeSalt() });
      setUpNext(nextPortalId(id));
      return true;
    } catch {
      setErr("Could not load that Portal. Try another number.");
      return false;
    }
  }, []);

  // A link like /practice?id=420 starts that Portal at once, and an unfinished game opens again.
  // Otherwise you land on the setup screen.
  useEffect(() => {
    const s = readStats();
    statsRef.current = s;
    setStats(s);
    const id = parsePortalId(new URLSearchParams(window.location.search).get("id") ?? "") ?? unfinishedPractice();
    if (id !== null) { setStarted(true); load(id); }
  }, [load]);

  async function play() {
    let id: number;
    if (setup.pick === "number") {
      const n = parsePortalId(setup.number);
      if (n === null) { setErr(`Type a number from 1 to ${PORTAL_SUPPLY}.`); return; }
      id = n;
    } else id = randomPortalId();
    window.scrollTo(0, 0);
    setStarted(true);
    if (!(await load(id))) setStarted(false);
  }

  function backToSetup() { window.scrollTo(0, 0); setStarted(false); setRound(null); setErr(""); }

  function finish(board: Board, r: { won: boolean }) {
    won.current = r.won;
    const next = applyResult(statsRef.current, r.won, r.won ? tilesForBoard(board.cols, board.rows, board.mines) : 0);
    statsRef.current = next;
    setStats(next);
    writeStats(next);
  }

  function again() {
    if (!round) return;
    // Won: chain on to the next Portal. Lost: same Portal, fresh board.
    load(won.current ? upNext : round.meta.id);
  }

  // Memoised: a new board object would reset the game in progress.
  const board = useMemo(() => (round ? generateBoard(round.meta, date, round.salt) : null), [round, date]);

  if (!started)
    return (
      <main className="mkp">
        <div className="mkp-in mkp-s">
          <PracticeSetup value={setup} onChange={setSetup} onPlay={play} stats={stats} error={err} />
          <p className="mkp-p mt-8">Want it to count? <Link href="/cotd" className="mkp-link">Play today&apos;s Portal</Link></p>
        </div>
      </main>
    );

  const next = (
    <div>
      <button type="button" className="mkp-btn2" onClick={() => { window.scrollTo(0, 0); load(upNext); }}>Skip to Portal #{upNext}</button>
      {err && <p className="mkp-err mt-3" role="alert">{err}</p>}
    </div>
  );
  return (
    <main className="page">
      {round && board ? (
        <GameScreen
          key={round.salt}
          meta={round.meta}
          board={board}
          mode="practice"
          preset={{ twist: setup.twist, cpu: setup.cpu }}
          onBack={backToSetup}
          onAgain={again}
          onFinish={(r) => finish(board, r)}
          footer={next}
          replay={setup.twist === "classic" ? { salt: round.salt, date } : null} // a dare link always opens with normal rules
        />
      ) : (
        <BoardSkeleton />
      )}
    </main>
  );
}
