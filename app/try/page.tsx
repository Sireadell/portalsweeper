"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { PortalMeta } from "@/lib/types";
import { PORTAL_SUPPLY } from "@/lib/types";
import { portalFromQuery } from "@/lib/names";
import { generateBoard, getPortalMeta } from "@/components/deps";
import { todayUTC } from "@/components/dailySalt";
import GameScreen from "@/components/GameScreen";
import BoardSkeleton from "@/components/BoardSkeleton";

const rand = () => 1 + Math.floor(Math.random() * PORTAL_SUPPLY);
const newSalt = () => `practice-${Date.now()}-${Math.random()}`;
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// What a link may ask for. Anything that does not look right is dropped, and all of it is only ever used as text.
type Round = { meta: PortalMeta; salt: string; date: string; beat: number | null; run: number };
const goodSalt = (s: string | null) => (s && /^[A-Za-z0-9._-]{1,80}$/.test(s) ? s : null);
function goodDate(s: string | null): string | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s) || s > todayUTC()) return null;
  const t = Date.parse(`${s}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s ? s : null;
}
function goodBeat(s: string | null): number | null {
  if (!s || !/^\d{1,5}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= 86400 ? n : null;
}

export default function TryPage() {
  const [round, setRound] = useState<Round | null>(null);
  const [result, setResult] = useState<{ won: boolean; seconds: number } | null>(null);
  const [input, setInput] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async (id: number, link?: { salt: string | null; date: string | null; beat: number | null }) => {
    setErr("");
    try {
      const meta = await getPortalMeta(id);
      // A dare only makes sense on the very same board, so the time to beat needs the board's own code.
      setRound({ meta, salt: link?.salt ?? newSalt(), date: (link?.salt && link.date) || todayUTC(), beat: link?.salt ? link.beat : null, run: Date.now() });
      setResult(null);
      setInput(String(id));
    } catch {
      setErr("Could not load that Portal. Try another number.");
    }
  }, []);

  // Players should be playing within seconds: start a random Portal straight away.
  // A link like /try?id=404&salt=abc&date=2026-12-20&beat=41 opens that same board on any later day.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    load(portalFromQuery(q, PORTAL_SUPPLY) ?? rand(), { salt: goodSalt(q.get("salt")), date: goodDate(q.get("date")), beat: goodBeat(q.get("beat")) });
  }, [load]);

  function go(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(input);
    if (!Number.isInteger(n) || n < 1 || n > PORTAL_SUPPLY) {
      setErr(`Type a number from 1 to ${PORTAL_SUPPLY}.`);
      return;
    }
    window.scrollTo(0, 0);
    load(n);
  }

  const board = useMemo(() => (round ? generateBoard(round.meta, round.date, round.salt) : null), [round]);
  const change = (
    <details className="mkp-pop">
      <summary className="mkp-btn2">Change Portal</summary>
      <form onSubmit={go}>
        <input inputMode="numeric" value={input} onChange={(e) => setInput(e.target.value.replace(/\D/g, "").slice(0, 4))} className="mkp-field" aria-label={`Portal number, 1 to ${PORTAL_SUPPLY}`} placeholder={`1 to ${PORTAL_SUPPLY}`} />
        <button type="submit" className="mkp-btn mkp-sq">Play</button>
        <button type="button" className="mkp-btn2" onClick={() => { window.scrollTo(0, 0); load(rand()); }}>Random</button>
      </form>
      {err && <p className="mkp-err mt-3" role="alert">{err}</p>}
      <p className="mkp-sm mt-3">Any number from 1 to {PORTAL_SUPPLY}. <Link href="/practice" className="underline underline-offset-4">More practice choices</Link></p>
    </details>
  );

  const beat = round?.beat ?? null;
  return (
    <main className={`page ${beat ? "mkp-dared" : ""}`}>
      <h1 className="sr-only">Try a Portal</h1>
      {round && beat && (
        <div className="mkp-dare" role="status">
          {!result ? <b>Beat {fmt(beat)}</b>
            : !result.won ? <b>{fmt(beat)} still stands</b>
              : result.seconds < beat ? <b>You beat it, {fmt(result.seconds)} to {fmt(beat)}</b>
                : result.seconds === beat ? <b>A tie at {fmt(beat)}</b>
                  : <b>{fmt(result.seconds)}. You needed {fmt(beat)}</b>}
          {result && <button type="button" onClick={() => { window.scrollTo(0, 0); setRound({ ...round, run: Date.now() }); setResult(null); }}>Try it again</button>}
        </div>
      )}
      {round && board ? (
        <GameScreen
          key={round.run}
          meta={round.meta}
          board={board}
          mode="practice"
          onAgain={() => { window.scrollTo(0, 0); load(rand()); }}
          onFinish={(r) => setResult({ won: r.won, seconds: r.seconds })}
          footer={change}
          replay={{ salt: round.salt, date: round.date }}
        />
      ) : err ? (
        <div className="mkp-in mkp-s pt-10"><p className="mkp-err" role="alert">{err}</p><button type="button" className="mkp-btn mt-5" onClick={() => load(rand())}>Play a random Portal</button></div>
      ) : (
        <BoardSkeleton />
      )}
    </main>
  );
}
