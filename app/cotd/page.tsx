"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Board, PortalMeta } from "@/lib/types";
import type { Move } from "@/lib/game";
import type { LiveState } from "@/lib/live";
import { useWallet } from "@/components/useWallet";
import { signText } from "@/components/signing";
import GameScreen, { unfinishedFree } from "@/components/GameScreen";
import { AfterTry, CoverBoard, FastestToday, Yesterday, coverQuestion, fmtTime, ordinal, useCotd, useTimeLeft } from "@/components/CotdCard";
import { broadcastMessage, cotdMessage } from "@/lib/cotd-message";
import { todayUTC } from "@/components/dailySalt";
import { generateBoard, getPortalMeta } from "@/components/deps";
import { isFairDay } from "@/lib/fairBoard";
import { makerOf, makerVars } from "@/lib/makers";
import { portalLabel } from "@/lib/names";
import { newPracticeSalt } from "@/lib/practice";
import { shortWallet } from "@/lib/walletId";

// The day's signature is kept for this tab, so a refresh does not ask the wallet again. It only opens today's try.
const signKey = (address: string) => `portalsweeper:cotd-sign:${address.toLowerCase()}:${todayUTC()}`;
const savedSign = (address: string) => { try { return sessionStorage.getItem(signKey(address)); } catch { return null; } };
const keepSign = (address: string, sig: string | null) => {
  try { if (sig) sessionStorage.setItem(signKey(address), sig); else sessionStorage.removeItem(signKey(address)); } catch { /* storage may be blocked */ }
};

type Phase = "ready" | "signing" | "playing";
type Result = { rank: number | null; won: boolean; top?: number | null; mine?: number } | { error: string };

export default function CotdPage() {
  const { address, error, busy, connect, disconnect } = useWallet();
  const [phase, setPhase] = useState<Phase>("ready");
  const [msg, setMsg] = useState("");
  const [game, setGame] = useState<{ board: Board; live: LiveState; meta: PortalMeta; date: string; sig: string } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [wantCast, setWantCast] = useState(false);
  const [cast, setCast] = useState<{ code?: string; error?: string } | null>(null);
  const [free, setFree] = useState<{ board: Board; meta: PortalMeta; round: number } | null>(null);
  const [opening, setOpening] = useState(false);
  const { data, err, checked, reload } = useCotd(address);
  const left = useTimeLeft(data?.nextUtc);

  async function start() {
    if (!address) return;
    setMsg("");
    setPhase("signing");
    let sig: string;
    try {
      sig = savedSign(address) ?? await signText(cotdMessage(todayUTC()), address);
    } catch {
      setMsg("No signature was given, so no try was started. Press the button to try again.");
      setPhase("ready");
      return;
    }
    try {
      const r = await fetch("/api/cotd", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "start", address, signature: sig }),
      });
      const j = await r.json();
      if (!r.ok) {
        if (r.status === 401) keepSign(address, null);
        setMsg(j.error ?? "Could not start.");
        setPhase("ready");
        if (r.status === 409) reload(); // finished somewhere else: show that result
        return;
      }
      keepSign(address, sig);
      setGame({ board: j.board, live: j.live, meta: j.meta, date: j.board.date, sig });
      setPhase("playing");
      if (wantCast) void broadcast();
    } catch {
      setMsg("Could not reach the game. Check your connection and try again.");
      setPhase("ready");
    }
  }

  // One more signed message (no gas) lets anyone watch this try, 15 seconds late. A problem here never stops the game.
  async function broadcast() {
    setCast(null);
    try {
      const bsig = await signText(broadcastMessage(todayUTC()), address!);
      const r = await fetch("/api/live", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "start", address, signature: bsig }) });
      const j = await r.json();
      setCast(r.ok ? { code: j.code } : { error: j.error ?? "Could not start the broadcast." });
    } catch {
      setCast({ error: "No signature was given, so the game is not broadcast. Your ranked try carries on." });
    }
  }

  // Unranked try for visitors without a wallet. Uses a random practice salt and never calls the ranked API.
  async function startFree() {
    setMsg("");
    setOpening(true);
    try {
      const today = await fetch("/api/cotd", { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad"))));
      const meta = await getPortalMeta(today.tokenId);
      setFree({ meta, board: generateBoard(meta, today.date, newPracticeSalt()), round: (free?.round ?? 0) + 1 });
    } catch {
      setMsg("Could not load today's Portal. Try again.");
    } finally {
      setOpening(false);
    }
  }

  // Play on the home page lands here with ?free=1 and goes straight into the unranked game.
  const autoFree = useRef(false);
  useEffect(() => {
    if (autoFree.current || !new URLSearchParams(window.location.search).has("free")) return;
    autoFree.current = true;
    window.history.replaceState(null, "", "/cotd");
    void startFree();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Every move is checked on the server, which keeps the mines and the clock. The move that ends
  // the game also records it, and the answer carries the rank.
  async function move(m: Move): Promise<LiveState> {
    if (!game || !address) throw new Error("no game");
    const res = await fetch("/api/cotd", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "move", address, signature: game.sig, date: game.date, move: m }),
    });
    const j = await res.json();
    if (!res.ok) {
      setResult({ error: j.error ?? "Could not play that move." });
      throw new Error(j.error);
    }
    const live = j.live as LiveState;
    if (j.rank !== undefined) {
      const won = live.status === "won";
      let top: number | null = null;
      if (won) {
        try {
          const t = await fetch("/api/cotd", { cache: "no-store" }).then((x) => x.json());
          top = t.leaderboard?.[0]?.seconds ?? null;
        } catch { /* the rank line still shows */ }
      }
      setResult({ rank: j.rank, won, top, mine: live.elapsed });
    }
    return live;
  }

  // Read after the page is up: the saved game lives in this browser only.
  const [halfDone, setHalfDone] = useState(false);
  useEffect(() => { if (data) setHalfDone(unfinishedFree(data.tokenId)); }, [data, free]);

  const footer = result && (
    <section className="mkh-note" role="status">
      {"error" in result ? (
        <p className="mkh-err">{result.error}</p>
      ) : result.won ? (
        <p>
          Recorded. {result.rank ? <>You are <b>#{result.rank}</b> on today's board.</> : "Your time is on the board."}{" "}
          {result.top != null && result.mine != null && (
            result.rank === 1
              ? <>You hold the top time today. </>
              : <>Top time today is {Math.floor(result.top / 60)}:{String(Math.floor(result.top % 60)).padStart(2, "0")}, you were {Math.max(0, Math.round(result.mine - result.top))}s behind. </>
          )}
          <Link href="/hall">See winners</Link>
        </p>
      ) : (
        <p>
          Your ranked try is used. Come back for tomorrow's Portal.{" "}
          <Link href="/hall">See winners</Link>
        </p>
      )}
    </section>
  );

  const maker = data ? makerOf(data.tokenId) : null;
  const mine = data?.mine;
  const done = !!mine?.finished;
  const won = done && !!mine?.won;
  const fair = isFairDay(data?.date ?? todayUTC());
  // The wallet is known but its own try has not been read yet, so the button must wait to say the right thing.
  const checking = !!address && checked !== address;
  const portal = data ? portalLabel(data.tokenId) : "Today's Portal";

  if (phase !== "playing" && !free) {
    return (
      <main className="mkh-page" data-ready={!!data} style={data ? makerVars(data.tokenId) : undefined}>
        <div className="mkh-stage mkh-stage-ready">
          <CoverBoard cleared={won ? maker : null} label={won ? `${maker!.name}, the picture you uncovered` : "Today's board, still covered"} />
          <div className="mkh-main">
            <h1>{won ? maker!.name : done ? `Still under the ${maker!.cover}` : coverQuestion(maker)}</h1>
            {done ? (
              <>
                {won && <p className="mkh-time"><b>{fmtTime(mine!.seconds ?? 0)}</b>{mine!.rank && <span>{ordinal(mine!.rank)} so far today</span>}</p>}
                <p className="mkh-line">{won ? `You cleared ${portal}.` : `Your ranked try on ${portal} is used.`}</p>
                <AfterTry data={data!} address={address} />
                <Link href="/challenge" className="mkh-btn">Race a friend</Link>
                <button className="mkh-btn mkh-btn-q" onClick={startFree} disabled={opening}>Play it again, unranked</button>
              </>
            ) : (
              <>
                <p className="mkh-line">{portal}. {left && `${left} left.`}</p>
                {!address ? (
                  <>
                    <button className="mkh-btn" onClick={startFree} disabled={opening}>{opening ? "Opening the board" : halfDone ? "Continue" : "Play"}</button>
                    <p className="mkh-small mkh-under">Free, no wallet. Not ranked.</p>
                    <button className="mkh-btn mkh-btn-q" onClick={connect} disabled={busy}>{busy ? "Waiting for your wallet" : "Connect for the ranked try"}</button>
                    {error && <p className="mkh-err" role="alert">{error}</p>}
                  </>
                ) : (
                  <>
                    {!fair && <label className="mkh-check">
                      <input type="checkbox" checked={wantCast} onChange={(e) => setWantCast(e.target.checked)} />
                      <span>Broadcast my game. Anyone can watch from /live, 15 seconds late, with no sign-in. One more signature, no fee. They never see a mine.</span>
                    </label>}
                    <button className="mkh-btn" onClick={start} disabled={phase === "signing" || checking}>
                      {phase === "signing" ? "Check your wallet" : checking ? "One moment" : mine?.started ? "Continue my try" : "Play my ranked try"}
                    </button>
                    <p className="mkh-small mkh-under">{mine?.started ? "Your clock runs from your first tap, even while you're away." : "One try a day. The clock starts on your first tap."}</p>
                    {!mine?.started && <button className="mkh-btn mkh-btn-q" onClick={startFree} disabled={opening || phase === "signing"}>{halfDone ? "Continue practice" : "Practice first"}</button>}
                    <p className="mkh-small">Your wallet may ask you to sign a short message. It&apos;s free and moves no money.</p>
                  </>
                )}
              </>
            )}
            {msg && <p className="mkh-err" role="alert">{msg}</p>}
            {err && !msg && <p className="mkh-err" role="alert">Today&apos;s Portal didn&apos;t load. <button type="button" onClick={reload}>Try again</button></p>}
            {!done && (
              <ul className="mkh-facts">
                {fair && <li><b>No guessing.</b> Dig the marked tile first. From there you can always work out a safe one.</li>}
                {fair && <li><b>Everyone gets the same board, sometimes mirrored.</b> The ranked one isn&apos;t the practice one, so practice won&apos;t give it away.</li>}
                <li><b>You can leave and come back.</b> The clock keeps running once you&apos;ve dug a tile.</li>
                <li><b>The 30 fastest clears can earn points.</b> They&apos;re added after the day ends. <Link href="/shard">How points work</Link></li>
              </ul>
            )}
            {address && <button onClick={disconnect} className="mkh-text">{shortWallet(address)}. Disconnect</button>}
          </div>
          <aside className="mkh-side">
            <FastestToday data={data} count={10} />
            <Yesterday data={data} />
            <p className="mkh-small"><Link href="/hall">Winners</Link> <Link href="/try">Try any other Portal</Link></p>
          </aside>
        </div>
      </main>
    );
  }

  return (
    <main className="page">
      {address && (
        <header className="mb-5 flex items-center justify-end gap-3">
          <button onClick={disconnect} className="mkh-text">{shortWallet(address)} · Disconnect</button>
        </header>
      )}

      {free && (
        <>
          <GameScreen key={free.round} meta={free.meta} board={free.board} mode="cotd-free" onAgain={startFree} />
          <p className="mt-4 text-center text-[13px] text-mute">
            Unranked try. Connect a wallet for the ranked try that can earn points.{" "}
            <button className="text-mint underline-offset-2 hover:underline" onClick={() => setFree(null)}>Back</button>
          </p>
        </>
      )}

      {phase === "playing" && game && cast && (
        <p className="mx-auto mb-3 max-w-[720px] text-center text-[14px]" role="status">
          {cast.code ? (
            <>You are live. Share <Link href={`/watch/${cast.code}`} className="text-mint underline-offset-2 hover:underline">/watch/{cast.code}</Link>.</>
          ) : (
            <span className="text-boom">{cast.error}</span>
          )}
        </p>
      )}
      {phase === "playing" && game && (
        <GameScreen meta={game.meta} board={game.board} live={game.live} remote={move} mode="cotd" preset={{ twist: "classic", cpu: "off" }} address={address} footer={<>{footer}<FastestToday data={data} /></>} place={result && "rank" in result ? result.rank : null} />
      )}
    </main>
  );
}
