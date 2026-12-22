"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Board, PortalMeta } from "@/lib/types";
import type { Move } from "@/lib/game";
import type { LiveState } from "@/lib/live";
import type { ChallengeView, ChallengePlayerView, ChallengeReason, ChallengeBoards } from "@/lib/challenge";
import DuelBoards from "./DuelBoards";
import { challengeCancelMessage, challengePlayMessage } from "@/lib/challenge-message";
import { getMyResult, rememberChallenge, saveMyResult } from "@/lib/myChallenges";
import { useWallet } from "./useWallet";
import { signText } from "./signing";
import GameScreen from "./GameScreen";
import { portalLabel } from "@/lib/names";
import { PORTALDOT_MAINNET, blockLink } from "@/lib/types";
import { makerOf, makerVars } from "@/lib/makers";
import { COIN, PotDisplay, WORTH } from "./StakePanel";
import { sendAndLockPortal, sendAndLockStake } from "./stakeLock";
import { stakesEnabled } from "@/lib/stakesFlag";
import type { stakeView } from "@/lib/challengeStakes";

type Stake = ReturnType<typeof stakeView>;

type View = ChallengeView;
type Info = { id: number; name: string; image: string };
type Game = { board: Board; live: LiveState; meta: PortalMeta; sig: string };

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const short = (w: string | null) => (w ? shortWallet(w) : "Waiting");

type Progress = { creator?: number; opponent?: number };

const REASON: Record<ChallengeReason, string> = {
  faster: "Both players cleared the board. The faster clear wins.",
  "opponent-lost": "One player cleared the board and the other hit a mine.",
  forfeit: "One player cleared the board and the other did not finish in time.",
  draw: "Nobody cleared the board, so nobody wins.",
  expired: "Nobody took the second seat before the link ran out.",
  cancelled: "The race was cancelled before anyone joined.",
};

function outcomeText(p: ChallengePlayerView): string {
  if (!p.joined) return "Never started";
  if (!p.finished) return "Did not finish";
  return p.won ? `Cleared in ${fmt(p.seconds ?? 0)}` : "Hit a mine";
}

// Loads the challenge and keeps it fresh every few seconds until the result is settled.
function usePoll(id: string) {
  const [view, setView] = useState<View | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [stake, setStake] = useState<Stake | null>(null);
  const [missing, setMissing] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [boards, setBoards] = useState<ChallengeBoards | null>(null);
  const skew = useRef(0); // server clock minus this browser's clock, so countdowns match on both screens
  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/challenge?id=${encodeURIComponent(id)}&boards=1`, { cache: "no-store" });
      if (r.status === 404) return setMissing(true);
      if (!r.ok) return;
      const j = await r.json();
      setView(j.challenge);
      setInfo(j.meta);
      setStake(j.stake ?? null);
      setProgress(j.progress ?? null);
      setBoards(j.boards ?? null);
      if (typeof j.challenge?.serverNow === "number") skew.current = j.challenge.serverNow - Date.now();
    } catch { /* the next poll tries again */ }
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  const settled = view?.settled ?? false;
  const playing = view?.status === "playing";
  useEffect(() => {
    if (settled) return;
    const t = setInterval(load, view?.duel ? 1000 : playing ? 2000 : 5000);
    return () => clearInterval(t);
  }, [settled, playing, load, view?.duel]);
  return { view, setView, info, missing, stake, setStake, progress, boards, skew };
}

export default function ChallengeRoom({ id }: { id: string }) {
  const { address, error, busy, connect, disconnect } = useWallet();
  const [game, setGame] = useState<Game | null>(null);
  const [signing, setSigning] = useState(false);
  const [msg, setMsg] = useState("");
  const [failed, setFailed] = useState<string | null>(null);
  const { view, setView, info, missing, stake, setStake, progress, boards, skew } = usePoll(id);
  const [, setTick] = useState(0);
  const goAtMs = view?.duel && game ? view.goAt : null;
  const counting = !!view?.duel && !!game && (view.goAt === null || Date.now() + skew.current < view.goAt + 900);
  useEffect(() => {
    if (!counting) return;
    const t = setInterval(() => setTick((n) => n + 1), 200);
    return () => clearInterval(t);
  }, [counting, goAtMs]);
  const [locking, setLocking] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [sent, setSent] = useState(false); // the link was shared or copied, so starting becomes the main button
  const [saved, setSaved] = useState<{ won: boolean; seconds: number } | null>(null);
  useEffect(() => { if (address) setSaved(getMyResult(id, address)); }, [id, address]);
  useEffect(() => {
    const w = address?.toLowerCase();
    if (w && view && view.players.some((p) => p.wallet === w)) rememberChallenge(id, w, view.players[0].wallet === w ? "creator" : "opponent");
  }, [id, address, view]);

  async function start() {
    if (!address) return;
    setMsg("");
    setSigning(true);
    let sig: string;
    try {
      sig = await signText(challengePlayMessage(id), address);
    } catch {
      setMsg("You closed the wallet request, so nothing started. Press the button to try again.");
      setSigning(false);
      return;
    }
    try {
      const r = await fetch("/api/challenge", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "start", id, address, signature: sig }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Could not start.");
      setView(j.challenge);
      setGame({ board: j.board, live: j.live, meta: j.meta, sig });
    } catch (e) {
      setMsg(e instanceof Error && e.message ? e.message : "No connection. Check your internet and try again.");
    } finally {
      setSigning(false);
    }
  }

  async function cancel() {
    if (!address) return;
    if (!window.confirm("Cancel this race? The link will stop working for your friend.")) return;
    setMsg("");
    setCancelling(true);
    try {
      const sig = await signText(challengeCancelMessage(id), address);
      const r = await fetch("/api/challenge", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "cancel", id, address, signature: sig }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Could not cancel.");
      setView(j.challenge);
      if (j.stake) setStake(j.stake);
    } catch (e) {
      setMsg(e instanceof Error && e.message ? e.message : "You closed the wallet request, so nothing was cancelled.");
    } finally {
      setCancelling(false);
    }
  }

  // Portal stakes: the Portals this wallet holds, to pick one to put up.
  const [myPortals, setMyPortals] = useState<number[]>([]);
  const [pick, setPick] = useState<number | null>(null);
  const portalStake = stake?.asset === "portal";
  useEffect(() => {
    if (!address || !portalStake) return;
    let off = false;
    fetch(`/api/portals?owner=${address}`).then((r) => r.json()).then((j: { id: number }[]) => {
      if (off || !Array.isArray(j)) return;
      const ids = j.map((m) => m.id);
      setMyPortals(ids);
      setPick((p) => p ?? ids[0] ?? null);
    }).catch(() => {});
    return () => { off = true; };
  }, [address, portalStake]);

  async function lockPortalStake() {
    if (!address || pick === null) return;
    setMsg("");
    setLocking(true);
    try {
      setStake((await sendAndLockPortal({ challengeId: id, wallet: address, portal: pick })) as Stake);
    } catch (e) {
      setMsg(e instanceof Error && /reject|denied/i.test(e.message) ? "You closed the wallet request. Nothing was sent." : e instanceof Error && e.message ? e.message : "Could not lock the Portal.");
    } finally {
      setLocking(false);
    }
  }

  async function lock() {
    if (!address || !stake?.escrow) return;
    setMsg("");
    setLocking(true);
    try {
      const j = await sendAndLockStake({ challengeId: id, wallet: address, escrow: stake.escrow, stakeTpot: stake.stakeTpot });
      setStake(j as Stake);
    } catch (e) {
      setMsg(e instanceof Error && /reject|denied/i.test(e.message) ? "You closed the wallet request. Nothing was sent." : e instanceof Error && e.message ? e.message : "Could not lock the stake.");
    } finally {
      setLocking(false);
    }
  }

  // Every move goes to the server, which keeps the mines and the clock. The move that ends the game
  // records it there, and the answer carries the challenge so the result can show at once.
  async function move(m: Move): Promise<LiveState> {
    if (!game || !address) throw new Error("no game");
    const res = await fetch("/api/challenge", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "move", id, address, signature: game.sig, move: m }),
    });
    const j = await res.json();
    if (!res.ok) {
      setFailed(j.error ?? "Could not play that move.");
      throw new Error(j.error);
    }
    setFailed(null);
    if (j.challenge) setView(j.challenge);
    if (j.stake) setStake(j.stake);
    const lv = j.live as LiveState;
    if (lv.status === "won" || lv.status === "lost") {
      const r = { won: lv.status === "won", seconds: lv.elapsed };
      saveMyResult(id, address, r);
      setSaved(r);
    }
    return lv;
  }

  if (missing)
    return (
      <main className="mkp">
        <div className="mkp-in mkp-s">
          <h1 className="mkp-h1">There is no race at this link</h1>
          <p className="mkp-lead">Check the link with your friend, or make a new race.</p>
          <Link className="mkp-btn mt-6" href="/challenge">Race a friend</Link>
        </div>
      </main>
    );
  if (!view || !info)
    return (
      <main className="mkp" aria-busy>
        <div className="mkp-in"><p className="mkp-p" role="status">Loading the race…</p></div>
      </main>
    );

  const me = address?.toLowerCase() ?? null;
  const mine = view.players.find((p) => p.joined && p.wallet === me);
  const iAmCreator = me !== null && view.players[0].wallet === me;
  const myDone = !!mine?.finished;

  const serverNow = Date.now() + skew.current;
  const duelLock =
    !counting ? null
      : view.goAt === null ? { text: "Waiting for your friend to join…", sub: "You both start together after a 3, 2, 1 countdown." }
        : serverNow < view.goAt ? { text: String(Math.max(1, Math.ceil((view.goAt - serverNow) / 1000))), sub: "Get ready" }
          : { text: "Go!" };
  const showStake = stakesEnabled() && !!stake;
  const myLock = !!stake && !!me && stake.locks.some((l) => l.wallet === me);
  const bothLocked = stake?.status === "locked";
  const footer = (
    <ChallengeStatus view={view} me={me} failed={failed} stake={showStake ? stake : null} progress={progress} boards={boards} />
  );

  if (game)
    return (
      <main className="page">
        <GameScreen meta={game.meta} board={game.board} live={game.live} remote={move} mode="challenge" raceOver={!!view?.settled} clockFrom={view?.duel && view.goAt !== null ? view.goAt - skew.current : null} preset={{ twist: "classic", cpu: "off" }} address={address} footer={footer} lock={duelLock} onBack={() => setGame(null)} />
      </main>
    );

  const maker = makerOf(view.tokenId);
  const seatsTaken = !!address && !mine && !iAmCreator && view.players.every((p) => p.joined);
  const title = seatsTaken ? "Race in progress" : myDone ? "Your try is done" : iAmCreator && !mine ? (sent ? "Now play your try" : "Send this link to your friend") : mine ? "Your board is waiting" : "A friend wants to race you";
  const linkFirst = iAmCreator && !sent && !mine && view.status === "open";
  const until = new Date(view.expiresAt).toLocaleString([], { weekday: "long", hour: "2-digit", minute: "2-digit" });
  return (
    <main className="mkp mkp-maker" style={makerVars(view.tokenId)}>
      <div className="mkp-in">
        {address && <div className="mkp-who"><span>{shortWallet(address)}</span><button type="button" onClick={disconnect}>Disconnect</button></div>}
        <div className="mkp-room">
          <div className="mkp-room-side">
            {view.settled && view.winner ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={info.image} alt="" width={360} height={360} referrerPolicy="no-referrer" />
            ) : <span className="mkp-cover" aria-hidden />}
            <div>
              <b>{portalLabel(info.id)}</b>
              <span>{view.settled && view.winner ? maker.name : view.settled ? maker.material : `${maker.material}. You both get this board.`}</span>
            </div>
          </div>

          <div className="min-w-0">
            {view.settled ? (
              <ChallengeResult view={view} me={me} stake={showStake ? stake : null} />
            ) : (
              <>
                <h1 className="mkp-h1">{title}</h1>
                {linkFirst && <InviteLink id={id} duel={view.duel} main onSent={() => setSent(true)} />}
                {showStake && stake && <PotDisplay stakeTpot={stake.stakeTpot} potTpot={stake.potTpot} locked={stake.locks.length} asset={stake.asset} portals={stake.locks.flatMap((l) => (l.portal ? [l.portal] : []))} />}
                <div className="mkp-step">
                  {myDone ? (
                    <>
                      {saved && <p className="mkp-num text-[56px]">{saved.won ? fmt(saved.seconds) : "Hit a mine"}</p>}
                      <div className="mkp-wait" role="status">
                        <i aria-hidden />
                        <span>{view.status === "open"
                          ? <><b>Waiting for your friend to join.</b> The link stays open until {until}.</>
                          : <><b>Waiting for the other player to finish.</b> The result shows here by itself.</>}</span>
                      </div>
                    </>
                  ) : !address ? (
                    <>
                      <p className="mkp-lead !mt-0 mb-5">{view.status === "open" ? "Same hidden board, one try each. The faster clear wins, and hitting a mine loses." : "Connect the wallet you joined with to find your seat."}</p>
                      <button type="button" className="mkp-btn mkp-wide" onClick={connect} disabled={busy}>{busy ? "Waiting for your wallet…" : "Connect wallet to race"}</button>
                      <Link href={`/try?id=${view.tokenId}`} className="mkp-btn2 mkp-wide mt-3">Play this Portal without a wallet</Link>
                      <p className="mkp-sm mt-3">Without a wallet you get a practice board for this Portal. It won&apos;t count in the race.</p>
                      {error && <p className="mkp-err mt-3" role="alert">{error}</p>}
                    </>
                  ) : view.status === "expired" ? (
                    <p className="mkp-lead">This race ran out before a second player joined.</p>
                  ) : showStake && stake && stake.asset === "portal" && stake.status === "open" && !myLock ? (
                    <>
                      <p className="mkp-p">
                        This race has a Portal stake. Put up one of your Portals to play. Nobody plays until both of you have. <b>The winner gets both Portals.</b> A draw or a cancel sends each one back.
                      </p>
                      <p className="mkp-sm mt-2" data-testid="portal-custody">You trust the game to hold both Portals until the race ends.{WORTH} Your wallet also needs a little {COIN} for the transfer fee.</p>
                      {myPortals.length ? (
                        <>
                          <div className="mkp-acts mt-3" role="radiogroup" aria-label="Portal to stake">
                            {myPortals.map((p) => (
                              <button key={p} type="button" role="radio" aria-checked={pick === p} className={pick === p ? "mkp-btn mkp-sq" : "mkp-btn2"} onClick={() => setPick(p)}>#{p}</button>
                            ))}
                          </div>
                          <button type="button" className="mkp-btn mkp-wide mt-4" onClick={lockPortalStake} disabled={locking || pick === null || !stake.escrow}>
                            {locking ? "Check your wallet…" : pick === null ? "Pick a Portal" : `Put up Portal #${pick}`}
                          </button>
                        </>
                      ) : (
                        <p className="mkp-err mt-3">This wallet holds no Portal, so it cannot join a Portal stake.</p>
                      )}
                    </>
                  ) : showStake && stake && stake.status === "open" && !myLock ? (
                    <>
                      <p className="mkp-p">
                        This race has a stake. Put up <b>{stake.stakeTpot} {COIN}</b> to play. Nobody plays until both of you have. The winner takes the pot.{WORTH} Your wallet also needs about 9 {COIN} free to open a staked race, or 5 to join one, because the chain charges a storage fee for it.
                      </p>
                      <button type="button" className="mkp-btn mkp-wide mt-4" onClick={lock} disabled={locking || !stake.escrow}>
                        {locking ? "Check your wallet…" : `Put up ${stake.stakeTpot} ${COIN}`}
                      </button>
                    </>
                  ) : showStake && stake && !bothLocked && !mine ? (
                    <div className="mkp-wait" role="status"><i aria-hidden /><span>Your stake is in. <b>Waiting for the other player to put up theirs.</b> Then you can start.</span></div>
                  ) : (
                    <>
                      {linkFirst && <p className="mkp-h3 mb-3">Then get ready to play</p>}
                      <button type="button" className={`${linkFirst ? "mkp-btn2" : "mkp-btn"} mkp-wide`} onClick={start} disabled={signing}>
                        {signing ? "Check your wallet…" : mine ? "Get back to my board" : iAmCreator ? (view.duel ? "I'm ready" : "Start my try") : "Accept and race"}
                      </button>
                      <p className="mkp-sm mt-3">You get one try. Your wallet signs a short message, free. {view.duel ? "The clock starts for both of you when the countdown ends." : "The clock starts at your first tap and keeps running if you leave."}</p>
                    </>
                  )}
                  {msg && <p className="mkp-err mt-3" role="alert">{msg}</p>}
                </div>
                {boards && view.duel && view.players.some((p) => p.joined) ? <div className="mkp-sec"><DuelBoards view={view} boards={boards} me={me} progress={progress} /></div> : <><Seats view={view} me={me} />{view.duel && !view.settled && <RaceBars view={view} me={me} progress={progress} />}</>}
                {!linkFirst && <details className="mkp-more"><summary>{view.status === "open" ? "Race link and code" : "Links for this race"}</summary><div><InviteLink id={id} duel={view.duel} onSent={() => setSent(true)} /></div></details>}
                {iAmCreator && view.status === "open" && (
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                    <span className="mkp-sm">The link works until {until}.</span>
                    {address && <button type="button" className="mkp-link !text-[15px]" onClick={cancel} disabled={cancelling}>{cancelling ? "Check your wallet…" : "Cancel this race"}</button>}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

import QrCode from "./QrCode";
import { toRoomCode } from "@/lib/roomCode";
import { shortWallet } from "@/lib/walletId";

// `main`: the first thing the race maker does, so sending the link is the big button and the code folds away.
function InviteLink({ id, duel, main = false, onSent }: { id: string; duel: boolean; main?: boolean; onSent?: () => void }) {
  const [note, setNote] = useState("");
  const link = () => window.location.href;
  async function copy() {
    try {
      await navigator.clipboard.writeText(link());
      setNote("Link copied. Paste it to your friend.");
      onSent?.();
    } catch {
      setNote(link());
    }
  }
  async function copyWatch() {
    const w = `${window.location.origin}/watch/${id}`;
    try {
      await navigator.clipboard.writeText(w);
      setNote("Watch link copied. Anyone can follow the race with it, no wallet needed.");
    } catch {
      setNote(w);
    }
  }
  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Portalsweeper race", text: "Race me on Portalsweeper. Same hidden board, faster clear wins.", url: link() });
        onSent?.();
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    await copy();
  }
  const url = typeof window === "undefined" ? "" : window.location.href;
  const near = (
    <div className="flex items-center gap-4">
      <QrCode text={url} size={128} />
      <div className="min-w-0">
        <p className="mkp-code">{toRoomCode(id)}</p>
        <p className="mkp-sm mt-1">They scan this, or type the code on the Race page under Join with a code.</p>
      </div>
    </div>
  );
  return (
    <div className={main ? "mkp-step" : ""}>
      <div className="mkp-acts">
        <button type="button" className={main ? "mkp-btn sm:flex-1" : "mkp-btn2"} onClick={share}>Send the link</button>
        <button type="button" className={main ? "mkp-btn2 !min-h-[62px]" : "mkp-btn2"} onClick={copy}>Copy link</button>
        {duel && !main && <button type="button" className="mkp-btn2" onClick={copyWatch}>Copy watch link</button>}
        {duel && !main && !PORTALDOT_MAINNET && <Link href={`/event/${id}`} className="mkp-btn2">Back a player</Link>}
      </div>
      <input className="mkp-field mt-3 !text-[15px]" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Race link" />
      {note && <p className="mkp-sm mt-3 break-all" role="status">{note}</p>}
      {main ? <details className="mkp-more"><summary>Sitting together? Show a code</summary><div>{near}</div></details> : <div className="mt-5">{near}</div>}
    </div>
  );
}

function Seats({ view, me }: { view: View; me: string | null }) {
  return (
    <ul className="mkp-list !mt-8" aria-label="Players">
      {view.players.map((p) => (
        <li key={p.role}>
          <span className="min-w-0">
            <b>{p.wallet && p.wallet === me ? "You" : p.role === "creator" ? "Challenger" : "Friend"}</b>
            {p.wallet && <small>{short(p.wallet)}</small>}
          </span>
          <span className="mkp-p">{!p.joined ? (p.role === "creator" ? "Not started" : "Not here yet") : p.finished ? "Finished" : "Playing"}</span>
        </li>
      ))}
    </ul>
  );
}

// Shown under the board while playing, and once the result is in.
export function RaceBars({ view, me, progress }: { view: View; me: string | null; progress: Progress | null }) {
  if (!progress || !view.players.every((p) => p.joined)) return null;
  const rows = view.players.map((p) => {
    const pct = progress[p.role] ?? 0;
    const mineRow = !!p.wallet && p.wallet === me;
    return { key: p.role, label: mineRow ? "You" : p.role === "creator" ? "Challenger" : "Friend", pct, mineRow };
  });
  return (
    <div className="mkp-bars" aria-label="Race progress">
      {rows.map((r) => (
        <div key={r.key}>
          <span>{r.label}</span>
          <div className="mkp-bar" role="progressbar" aria-valuenow={r.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${r.label} progress`}>
            <i data-me={r.mineRow} style={{ width: `${r.pct}%` }} />
          </div>
          <span className="text-right tabular-nums">{r.pct}%</span>
        </div>
      ))}
    </div>
  );
}

function ChallengeStatus({ view, me, failed, stake, progress, boards }: { view: View; me: string | null; failed: string | null; stake: Stake | null; progress: Progress | null; boards: ChallengeBoards | null }) {
  return (
    <section className="mkp-embed space-y-4" style={makerVars(view.tokenId)} role="status" aria-live="polite">
      {view.settled ? (
        <ChallengeResult view={view} me={me} stake={stake} compact />
      ) : failed ? (
        <p className="mkp-err">{failed}</p>
      ) : view.players.some((p) => p.wallet === me && p.finished) ? (
        <p className="mkp-p"><b>Waiting for the other player to finish.</b> The result shows here by itself.</p>
      ) : (
        <p className="mkp-p">One try. The faster clear wins.</p>
      )}
      {view.duel && boards ? <DuelBoards view={view} boards={boards} me={me} progress={progress} /> : !view.settled && <RaceBars view={view} me={me} progress={progress} />}
    </section>
  );
}

// Portaldot V3 has no transaction explorer, so a payout links to its block in the Node Console and
// always shows the transaction hash.
function TxRef({ label, tx, block }: { label: string; tx: string; block?: number | null }) {
  return (
    <span className="mr-3 break-all">
      {block != null ? <a className="underline underline-offset-4" href={blockLink(block)} target="_blank" rel="noreferrer">{label}</a> : label}
      <span className="ml-1 text-[13px]">{tx.slice(0, 10)}…{tx.slice(-6)}</span>
    </span>
  );
}

function StakeResult({ stake }: { stake: Stake }) {
  const paid = stake.status === "settled" && stake.payoutTx;
  const refunded = stake.status === "refunded";
  return (
    <div className="mkp-p mt-5" data-testid="stake-result">
      {stake.asset === "portal" ? (
        <p>Stake: <b>one Portal each</b>{stake.locks.length ? ` (${stake.locks.map((l) => `#${l.portal}`).join(" and ")})` : ""}</p>
      ) : (
        <p>Stake: <b>{stake.stakeTpot} {COIN}</b> each. Pot: <b>{stake.potTpot} {COIN}</b>.</p>
      )}
      {paid && stake.payoutTx && (
        <p className="mt-1">{stake.asset === "portal" ? "Both Portals went to" : "Paid to"} {short(stake.winner)}. <TxRef label="Payout transaction" tx={stake.payoutTx} block={stake.payoutBlock} /></p>
      )}
      {refunded && (
        <p className="mt-1">
          {stake.refundTxs.length ? (stake.asset === "portal" ? "Portals returned to the wallets they came from. " : "Stakes returned to the wallets they came from. ") : "Nothing was locked, so nothing moved. "}
          {stake.refundTxs.map((t, i) => <TxRef key={t} label={`Refund ${i + 1}`} tx={t} block={stake.refundBlocks[i]} />)}
        </p>
      )}
      {!paid && !refunded && <p className="mt-1">The payout is on its way. This page updates by itself.</p>}
      <p className="mkp-sm mt-1">{stake.note}</p>
    </div>
  );
}

export function ChallengeResult({ view, me, stake = null, compact = false }: { view: View; me: string | null; stake?: Stake | null; compact?: boolean }) {
  const [note, setNote] = useState("");
  const iPlayed = view.players.some((p) => p.wallet === me);
  const headline = !view.winner
    ? view.reason === "cancelled" ? "Race cancelled" : view.reason === "expired" ? "Nobody joined" : "Draw"
    : view.winner === me ? "You won" : iPlayed ? "You lost" : `${short(view.winner)} won`;
  const text = `${headline}: Portalsweeper race on ${portalLabel(view.tokenId)}.`;

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Portalsweeper race result", text, url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setNote("Result copied. Paste it anywhere.");
    } catch {
      setNote(url);
    }
  }

  const myself = view.players.find((p) => !!p.wallet && p.wallet === me);
  return (
    <section className={compact ? "mkp-embed" : ""} style={compact ? makerVars(view.tokenId) : undefined} data-testid="challenge-result" aria-live="polite">
      <h1 className={compact ? "mkp-h2 !text-[34px]" : "mkp-h1"} data-testid="challenge-headline">{headline}</h1>
      {!compact && myself?.won && <p className="mkp-num mkp-a mt-4 text-[72px]">{fmt(myself.seconds ?? 0)}</p>}
      {view.reason && <p className={compact ? "mkp-p mt-2" : "mkp-lead"}>{REASON[view.reason]}</p>}
      <ul className="mkp-list !mt-6">
        {view.players.map((p) => (
          <li key={p.role} data-win={!!p.wallet && p.wallet === view.winner}>
            <span className="min-w-0">
              <b>{p.wallet && p.wallet === me ? "You" : p.role === "creator" ? "Challenger" : "Friend"}{p.wallet && p.wallet === view.winner ? ", winner" : ""}</b>
              {p.wallet && <small>{short(p.wallet)}</small>}
            </span>
            <span className="shrink-0 text-right tabular-nums">{p.finished && p.won ? <><b>{fmt(p.seconds ?? 0)}</b>{p.moves ? <small>{p.moves} moves</small> : null}</> : outcomeText(p)}</span>
          </li>
        ))}
      </ul>
      {stake && <StakeResult stake={stake} />}
      <div className="mkp-acts mt-6">
        <button type="button" className={compact ? "mkp-btn mkp-sq" : "mkp-btn"} onClick={share}>Share the result</button>
        <Link href="/challenge" className="mkp-btn2">New race</Link>
      </div>
      {note && <p className="mkp-sm mt-3 break-all" role="status">{note}</p>}
    </section>
  );
}
