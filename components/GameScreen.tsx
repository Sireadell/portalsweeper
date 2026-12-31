"use client";
import { openLesson } from "@/lib/lesson";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Board as BoardT, PortalMeta } from "@/lib/types";
import { chord, flag, fromLive, initGame, minesLeft, reveal, seconds, type GameState } from "./gameLogic";
import Board, { chordTargets, Ico } from "./Board";
import { deliver, type NetState } from "./deliver";
import { clearSavedGame, playedBack, readSavedGame, writeSavedGame, type SavedGame } from "./savedGame";
import CommitChip from "./CommitChip";
import Outcome from "./Outcome";
import RuleCards from "./RuleCards";
import RuleBanner, { powerSource } from "./RuleBanner";
import TwistPicker from "./TwistPicker";
import { CpuBars, CpuPicker } from "./CpuRace";
import type { CpuLevel } from "@/lib/cpu";
import ShardBar from "./ShardBar";
import { twistById, isHardcore, type TwistId } from "@/lib/twists";
import { emptyShards, loadShards, recordClear, saveShards, WEEKDAYS, type ShardState ,shardCount, SET_SIZE} from "@/lib/shards";
import ProofBadge from "./ProofBadge";
import SoundToggle from "./SoundToggle";
import { artName, portalLabel } from "@/lib/names";
import { makerOf, makerVars } from "@/lib/makers";
import { isFairDay } from "@/lib/fairBoard";
import { play, readMuted, soundForMove, unlockAudio, writeMuted, type MoveSummary } from "@/lib/sound";
import type { Move } from "@/lib/game";
import type { LiveState, SentMove } from "@/lib/live";

export type Mode = "daily" | "practice" | "cotd" | "cotd-free" | "challenge";
type Saved = { won: boolean; seconds: number; moves: number };

type Sent = { m: Move; tiles: number[] }; // a move on its way, and the tiles it should open
const NONE: ReadonlySet<number> = new Set();
const TIPS_KEY = "portalsweeper:tips-done";

// An unfinished unranked game comes back once, when the page is opened again. After that a new board is a new board.
let resumed = false;
function toResume(b: BoardT, mode: Mode, ranked: boolean): SavedGame | null {
  if (resumed || ranked || (mode !== "practice" && mode !== "cotd-free")) return null;
  const g = readSavedGame();
  if (!g || g.mode !== mode || g.board.tokenId !== b.tokenId) return null;
  // A link to one exact board opens that board, not the one left behind.
  return g.board.commit === b.commit || !new URLSearchParams(window.location.search).has("salt") ? g : null;
}
// Whether today's unranked board was left half played, so its button can say Continue.
export function unfinishedFree(tokenId: number): boolean {
  const g = resumed ? null : readSavedGame();
  return g?.mode === "cotd-free" && g.board.tokenId === tokenId;
}
// The Portal of an unfinished practice game, so a page opened without a number can go straight back to it.
export function unfinishedPractice(): number | null {
  const g = resumed ? null : readSavedGame();
  return g?.mode === "practice" ? g.board.tokenId : null;
}
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function GameScreen({
  meta, board: boardProp, mode, onAgain, onFinish, footer, live, remote, preset, lock, clockFrom, raceOver, onBack, replay, place,
}: {
  meta: PortalMeta; board: BoardT; mode: Mode; onAgain?: () => void; address?: string | null;
  onFinish?: (r: { won: boolean; seconds: number; moves: number; moveList?: Move[] }) => void; footer?: React.ReactNode;
  // Server-checked play: the board has its mines hidden and every move goes to `remote`.
  live?: LiveState | null; remote?: (m: SentMove) => Promise<LiveState>;
  // Chosen on the setup screen before the game: when given, the pickers stay off the game page.
  preset?: { twist: TwistId; cpu: CpuLevel };
  // A live duel holds the board shut until both players are in and the countdown ends.
  lock?: { text: string; sub?: string } | null;
  // A live duel starts for both players at this moment (in this browser's time), whoever taps first.
  clockFrom?: number | null;
  raceOver?: boolean; // both players are done, so the race has a result
  // Where the back arrow goes. Without it, back is the page the player came from.
  onBack?: () => void;
  replay?: { salt: string; date: string } | null; // unranked boards: lets the player send this exact board to a friend
  place?: number | null; // ranked: the place this clear holds so far today
}) {
  // Some pages build the same board again on every render. Only a really new board may reset the game.
  const boardKey = `${boardProp.tokenId}:${boardProp.date}:${boardProp.commit}`;
  const [resume] = useState(() => toResume(boardProp, mode, !!remote));
  const [firstKey] = useState(boardKey);
  const board = useMemo(() => (resume && boardKey === firstKey ? resume.board : boardProp), [boardKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // A page may put the game up twice while it settles, so this waits a moment before closing the door.
  useEffect(() => { const t = setTimeout(() => { resumed = true; }, 1500); return () => clearTimeout(t); }, []);
  const router = useRouter();
  const date = board.date;
  const fresh = () => {
    if (live) return fromLive(null, live);
    if (resume && board === resume.board) return fromLive(null, { ...playedBack(resume), hit: undefined, elapsed: resume.elapsed });
    return initGame(board);
  };
  const [state, setState] = useState<GameState>(fresh);
  const [net, setNet] = useState<NetState>("ok");
  const [movedStart, setMovedStart] = useState(false); // the first tap landed away from the marked tile
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const sent = useRef<Sent[]>([]);
  const truth = useRef<LiveState | null>(live ?? null); // the last state that was confirmed
  const [lifting, setLifting] = useState<ReadonlySet<number>>(NONE);
  const stateRef = useRef(state);
  stateRef.current = state;
  const [flagMode, setFlagMode] = useState(false);
  const [twistId, setTwistId] = useState<TwistId>(resume?.twist ?? preset?.twist ?? "classic");
  const [cpu, setCpu] = useState<CpuLevel>(resume?.cpu ?? preset?.cpu ?? "off");
  const [shieldFx, setShieldFx] = useState(0);
  const shieldSeen = useRef(0);
  const twist = twistById(twistId);
  const [shards, setShards] = useState<ShardState>(emptyShards);
  const [shardNote, setShardNote] = useState<string | null>(null);
  useEffect(() => { setShards(loadShards()); }, []);
  useEffect(() => { if (board !== resume?.board) setTwistId(preset?.twist ?? "classic"); setShardNote(null); }, [board]); // eslint-disable-line react-hooks/exhaustive-deps
  const [saved, setSaved] = useState<Saved | null>(null);
  const [menu, setMenu] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [muted, setMuted] = useState(false);
  const storeKey = `portalsweeper:${meta.id}:${date}`;

  useEffect(() => {
    setMovedStart(false);
    setState(fresh());
    truth.current = live ?? null;
    setSaved(null);
    if (mode === "daily" && !remote) {
      try {
        const raw = localStorage.getItem(storeKey);
        if (raw) setSaved(JSON.parse(raw) as Saved);
      } catch { /* storage may be blocked, play still works */ }
    }
  }, [board, mode, storeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Moves go to the server one at a time, in order. Every tap answers at once: a flag goes down and a tile
  // starts lifting. Each answer is shown as it comes, with the flags still on their way put back on top.
  const remoteRef = useRef(remote);
  remoteRef.current = remote;
  const send = useCallback((m: Move) => {
    if (!remoteRef.current) return;
    const s = stateRef.current;
    if (s.status === "won" || s.status === "lost") return;
    const waiting = new Set(sent.current.flatMap((x) => x.tiles));
    let tiles: number[] = [];
    if (m.action === "reveal") {
      const at = s.startedAt === null && board.start !== undefined ? board.start : m.idx;
      if (waiting.has(at) || (s.startedAt !== null && s.flagged[at])) return;
      if (at !== m.idx) setMovedStart(true);
      tiles = [at];
    } else if (m.action === "chord") {
      tiles = chordTargets(s, m.idx, board.cols, board.rows);
      if (!tiles.length && !sent.current.length) return;
    } else {
      if (waiting.has(m.idx)) return;
      setState((p) => flag(p, m.idx));
    }
    const item: Sent = { m, tiles };
    if (m.action === "reveal") item.m = { action: "reveal", idx: tiles[0] }; // name the tile that opens, not the one under the finger
    sent.current.push(item);
    if (tiles.length) setLifting(new Set([...waiting, ...tiles]));
    queue.current = queue.current.then(async () => {
      const ended = truth.current?.status === "won" || truth.current?.status === "lost";
      if (!ended && alive.current) {
        const next = await deliver(ask, item.m, truth.current, { alive: () => alive.current, note: setNet, pause });
        if (next) truth.current = next;
      }
      if (!alive.current) return;
      sent.current = sent.current.filter((x) => x !== item);
      const now = truth.current;
      const flags = sent.current.filter((x) => x.m.action === "flag");
      if (now) setState((p) => flags.reduce((q, x) => flag(q, x.m.idx), fromLive(p, now)));
      const left = sent.current.flatMap((x) => x.tiles);
      setLifting(left.length ? new Set(left) : NONE);
    });

    // One question and its answer. If none comes the player is told, and then the same move is sent again.
    function ask(q: SentMove): Promise<LiveState> {
      const say = setTimeout(() => alive.current && setNet("retrying"), 6000);
      let late: ReturnType<typeof setTimeout> | undefined;
      const answer = remoteRef.current!(q);
      const first = Promise.race([answer, new Promise<never>((_, no) => { late = setTimeout(() => no(new Error("slow")), 12000); })]);
      return first.finally(() => { clearTimeout(say); clearTimeout(late); });
    }
    // Wait a little, or less if the phone says it is back online.
    function pause(ms: number): Promise<void> {
      return new Promise((go) => {
        const on = () => { clearTimeout(t); window.removeEventListener("online", on); go(); };
        const t = setTimeout(on, ms);
        window.addEventListener("online", on);
      });
    }
  }, [board]);
  const isRemote = !!remote;
  const onReveal = useCallback((i: number) => {
    if (isRemote) return void send({ action: "reveal", idx: i });
    if (stateRef.current.startedAt === null && board.start !== undefined && i !== board.start && isFairDay(board.date)) setMovedStart(true);
    setState((s) => reveal(board, s, i));
  }, [isRemote, send, board]);
  const onFlag = useCallback((i: number) => (isRemote ? send({ action: "flag", idx: i }) : setState((s) => flag(s, i))), [isRemote, send]);
  const onChord = useCallback((i: number) => (isRemote ? send({ action: "chord", idx: i }) : setState((s) => chord(board, s, i))), [isRemote, send, board]);

  // Keep an unranked game in this browser after every move, and once more when the player looks away.
  useEffect(() => {
    if (isRemote || (mode !== "practice" && mode !== "cotd-free") || saved) return;
    if (state.status === "won" || state.status === "lost") { resumed = true; clearSavedGame(); return; }
    if (state.status !== "playing") return;
    const keep = () => writeSavedGame({ mode, board, moves: state.g.moves, elapsed: ((Date.now() - (state.startedAt ?? Date.now())) / 1000), twist: twistId, cpu });
    keep();
    const hide = () => { if (document.visibilityState === "hidden") keep(); };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  // Teaching: one tip at a time under the board, in the first game only.
  const [tipsDone, setTipsDone] = useState(true);
  useEffect(() => { try { setTipsDone(localStorage.getItem(TIPS_KEY) === "1"); } catch { /* no tips without storage */ } }, []);
  useEffect(() => {
    if (state.status !== "won" && state.status !== "lost") return;
    try { localStorage.setItem(TIPS_KEY, "1"); } catch { /* ignore */ }
  }, [state.status]);
  const [giftNote, setGiftNote] = useState(0);
  useEffect(() => {
    if (!giftNote) return;
    const t = setTimeout(() => setGiftNote(0), 3500);
    return () => clearTimeout(t);
  }, [giftNote]);
  const onGift = useCallback(() => setGiftNote((n) => n + 1), []);

  // While a game is on screen the page takes the maker's colour, and on a phone the site's own bars step aside.
  useLayoutEffect(() => {
    const root = document.documentElement;
    document.body.setAttribute("data-playing", "");
    root.style.setProperty("--mkg-bg", makerOf(meta.id).bg);
    return () => {
      document.body.removeAttribute("data-playing");
      root.style.removeProperty("--mkg-bg");
    };
  }, [meta.id]);

  function back() {
    if (onBack) onBack();
    else if (window.history.length > 1) router.back();
    else router.push("/");
  }

  // The phone menu: focus goes in, Escape closes it, focus comes back to the button that opened it.
  const closeMenu = useCallback(() => { setMenu(false); requestAnimationFrame(() => menuBtn.current?.focus()); }, []);
  useEffect(() => {
    if (!menu) return;
    closeBtn.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") closeMenu(); };
    const wide = window.matchMedia("(min-width: 1024px)");
    const grew = () => { if (wide.matches) setMenu(false); };
    document.addEventListener("keydown", esc);
    wide.addEventListener("change", grew);
    return () => { document.removeEventListener("keydown", esc); wide.removeEventListener("change", grew); };
  }, [menu, closeMenu]);

  // Sound stays off until the first tap or key press (browser rule), then wins and losses can play.
  useEffect(() => {
    setMuted(readMuted());
    const wake = () => unlockAudio();
    window.addEventListener("pointerdown", wake, { once: true });
    window.addEventListener("keydown", wake, { once: true });
    return () => {
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
  }, []);

  useEffect(() => {
    if (state.status === "won") play("win", muted);
    else if (state.status === "lost") play("lose", muted);
  }, [state.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Little sounds while playing: a click for an opened square, a rising run when a patch opens,
  // a tick for flags, a ping when the Frame shield takes a hit.
  const lastMove = useRef<MoveSummary | null>(null);
  useEffect(() => {
    const now: MoveSummary = {
      revealed: state.g.revealed.filter(Boolean).length,
      flagged: state.g.flagged.filter(Boolean).length,
      shielded: state.g.shielded.length,
      over: state.status === "won" || state.status === "lost",
    };
    const prev = lastMove.current;
    lastMove.current = now;
    if (!prev || state.g.moves.length === 0) return; // a fresh board makes no sound
    const kind = soundForMove(prev, now);
    if (kind) play(kind, muted);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  // When the Frame shield takes a mine, make it unmistakable: a badge, a ring across the board and a buzz.
  useEffect(() => {
    const n = state.g.shielded.length;
    if (n > shieldSeen.current && state.g.moves.length > 0) {
      setShieldFx((k) => k + 1);
      try { navigator.vibrate?.([60, 40, 90]); } catch { /* not supported */ }
    }
    shieldSeen.current = n;
  }, [state.g.shielded.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // A ranked clear earns that weekday's Shard. Practice boards never do.
  useEffect(() => {
    if (state.status !== "won" || (mode !== "daily" && mode !== "cotd")) return;
    const tier = board.rules.find((r) => r.id === "tier-size")?.value;
    const r = recordClear(loadShards(), { date, tokenId: meta.id, won: true, ranked: true, tier, twist: twistId });
    if (r.earned !== null) {
      saveShards(r.state);
      setShards(r.state);
      setShardNote(`Day stamp earned: ${WEEKDAYS[r.earned]}.`);
    } else if (r.blockedHard) {
      setShardNote("No day stamp for this weekend clear. Weekend stamps need a hard clear: a Rare or bigger Portal, a twist, or a friend win.");
    }
  }, [state.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Personal best per board size, kept in this browser only.
  const [bestNote, setBestNote] = useState<string | null>(null);
  useEffect(() => {
    if (state.status !== "won") { setBestNote(null); return; }
    const secs = seconds(state);
    const key = `portalsweeper:best:${board.cols}x${board.rows}`;
    try {
      const prev = Number(localStorage.getItem(key));
      if (!prev || secs < prev) {
        localStorage.setItem(key, String(secs));
        setBestNote(prev ? `New personal best! ${fmt(prev - secs)} faster than before.` : mode === "practice" || mode === "cotd-free" ? "That is your first time on this board size. Beat it next round." : null);
      } else {
        setBestNote(`Your best on this board size is ${fmt(prev)}. ${fmt(secs - prev)} to beat.`);
      }
    } catch { /* storage may be blocked */ }
  }, [state.status]); // eslint-disable-line react-hooks/exhaustive-deps

  function toggleSound() {
    unlockAudio();
    const next = !muted;
    setMuted(next);
    writeMuted(next);
  }

  // Save the finished day once.
  useEffect(() => {
    if (remote) {
      if (state.status === "won" || state.status === "lost")
        onFinish?.({ won: state.status === "won", seconds: seconds(state), moves: state.moves, moveList: state.g.moves.slice() });
      return; // the server already recorded it
    }
    if ((mode === "cotd" || mode === "cotd-free" || mode === "practice") && (state.status === "won" || state.status === "lost")) {
      // moveList is the full move log, kept for callers that want to replay a game.
      onFinish?.({ won: state.status === "won", seconds: seconds(state), moves: state.moves, moveList: state.g.moves.slice() });
      return;
    }
    if (mode !== "daily" || (state.status !== "won" && state.status !== "lost")) return;
    const result: Saved = { won: state.status === "won", seconds: seconds(state), moves: state.moves };
    try { localStorage.setItem(storeKey, JSON.stringify(result)); } catch { /* ignore */ }
    fetch("/api/record", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tokenId: meta.id, date, ...result }),
    }).catch(() => { /* route may not exist yet, fail silently */ });
  }, [state.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = state.status === "won" || state.status === "lost";
  const resultRef = useRef<HTMLDivElement>(null);
  const showResult = () => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultRef.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: window.innerWidth < 1024 && finished?.won ? "start" : "nearest" });
  };
  useEffect(() => {
    if (!done || saved) return;
    // On a phone a loss stays on the board, with a button to the result. A win first shows the whole picture.
    if (state.status === "lost" && window.innerWidth < 1024) return;
    const t = setTimeout(showResult, state.status === "won" ? 2200 : 1400);
    return () => clearTimeout(t);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  const view: GameState | null = saved ? null : state;

  const finished = saved ?? (done ? { won: state.status === "won", seconds: seconds(state), moves: state.moves } : null);
  const over = !!finished;
  const shieldRule = board.rules.find((r) => r.id === "frame-shield");
  // How much of the safe part was opened, for the loss screen. A mine that was hit or shielded does not count.
  const safe = board.cols * board.rows - board.mines;
  const opened = state.revealed.filter(Boolean).length - state.shieldedAt.length - (state.hit === null ? 0 : 1);
  const cleared = state.status === "lost" ? Math.max(0, Math.min(100, Math.floor((100 * opened) / safe))) : undefined;
  const locked = state.startedAt !== null;
  const sub =
    mode === "daily" ? `Today's board, ${date} (UTC)`
      : mode === "cotd" ? `Daily Board, ranked, ${date} (UTC)`
        : mode === "cotd-free" ? `Daily Board, free play, ${date} (UTC)`
          : mode === "challenge" ? "Race with a friend, same board for both of you"
            : "Free board";
  const did = (a: Move["action"]) => state.g.moves.filter((m) => m.action === a).length;
  const tip = state.status !== "playing" ? null
    : movedStart && state.g.moves.length === 1 ? "We opened the marked tile for you. It's always safe."
    : tipsDone ? null
    : did("flag") ? (did("chord") || twist.noChord ? null : "Flagged all its mines? Tap the number to open the rest.")
      : did("reveal") < 3 ? `A number counts the mines touching it.${board.start !== undefined && isFairDay(board.date) ? " You never have to guess." : ""}`
        : twist.noFlags ? null
          : <>Think it's a mine? <span className="mkg-touch">Switch to Flag.</span><span className="mkg-mouse">Right-click it.</span></>;
  const tap = <><span className="mkg-touch">Tap</span><span className="mkg-mouse">Click</span></>;
  const left = view ? minesLeft(board, view) : board.mines;
  const canCpu = mode === "practice" && !preset;
  const bars = (slim: boolean) => mode === "practice" && cpu !== "off" && !saved && (
    <Ticking on={state.status === "playing"}>{() => (
      <CpuBars
        slim={slim}
        level={cpu}
        safeTiles={board.cells.filter((c) => !c.mine).length}
        openedSafe={state.g.revealed.reduce((n, r, i) => n + (r && !board.cells[i].mine ? 1 : 0), 0)}
        elapsed={seconds(state)}
        over={done}
        won={state.status === "won"}
      />
    )}</Ticking>
  );
  const slimBars = bars(true);
  const clock = (named: boolean) => (
    <Ticking on={state.status === "playing" || (clockFrom != null && !done)}>{() => {
      const t = fmt(!view ? saved!.seconds : clockFrom != null && !done ? Math.max(0, Math.floor((Date.now() - clockFrom) / 1000)) : seconds(view));
      return <b role={named ? "timer" : undefined} aria-label={named ? `Time: ${t}` : undefined}>{t}</b>;
    }}</Ticking>
  );

  return (
    <div className="mkg" data-over={over} style={makerVars(meta.id)}>
      {menu && <div className="mkg-scrim" onClick={closeMenu} aria-hidden />}

      {/* Left on a computer. On a phone this is the menu. */}
      <section className="mkg-side" data-open={menu} role={menu ? "dialog" : undefined} aria-modal={menu || undefined} aria-label="About this board">
        <button type="button" className="mkg-back-wide" onClick={back}><Ico name="back" /> Back</button>
        <div className="mkg-side-head">
          <div>
            <h2 className="mkg-name">{portalLabel(meta.id)}</h2>
            <p className="mkg-maker">{makerOf(meta.id).material}</p>
          </div>
          <button ref={closeBtn} type="button" className="mkg-ib mkg-close" onClick={closeMenu} aria-label="Close"><Ico name="close" /></button>
        </div>
        <p className="mkg-small">{sub}. {board.cols} by {board.rows}, {board.mines} mines.</p>
        <RuleCards board={board} state={state} />
        {!saved && (
          <p className="mkg-how">
            <span className="mkg-touch">Tap to dig.{twist.noFlags ? "" : " Hold a tile to flag."}</span>
            <span className="mkg-mouse">Click to dig.{twist.noFlags ? "" : " Right-click to flag."}</span>
            {!twist.noChord && <> {tap} a number to clear around it.</>}
          </p>
        )}
        <button type="button" className="mkg-soft" onClick={openLesson}>How to play</button>
        <details className="mkg-about">
          <summary>About this board</summary>
          {!preset && !saved && <TwistPicker value={twistId} onChange={setTwistId} locked={locked} />}
          {canCpu && !saved && <div className="mkg-phone"><CpuPicker value={cpu} onChange={setCpu} locked={locked} /></div>}
          <SoundToggle muted={muted} onToggle={toggleSound} />
          <ul>{board.rules.map((r) => <li key={r.id}>{r.why}</li>)}{artName(meta) && <li>Art: {artName(meta)}.</li>}</ul>
          {mode !== "practice" && <CommitChip commit={board.commit} />}
        </details>
      </section>

      {/* The game: on a phone this fills the screen exactly. */}
      <section className="mkg-stage" aria-label="Game" inert={menu || undefined}>
        <header className="mkg-top">
          <button type="button" className="mkg-ib" onClick={back} aria-label="Back"><Ico name="back" /></button>
          <div>
            <h2>{portalLabel(meta.id)}</h2>
            <p>{makerOf(meta.id).material}</p>
          </div>
          {/* Short screens: the clock and counts move up here so the board can be bigger. */}
          <div className="mkg-mini" aria-hidden>
            {clock(false)}
            <span><Ico name="mine" />{left} {left === 1 ? "mine" : "mines"}{board.shields > 0 && view && <i data-used={view.shields === 0}><Ico name="shield" />{view.shields}</i>}</span>
          </div>
          <button ref={menuBtn} type="button" className="mkg-ib" onClick={() => setMenu(true)} aria-haspopup="dialog" aria-expanded={menu} aria-label="Menu: powers, sound and choices"><Ico name="dots" /></button>
        </header>

        <div className="mkg-mid" data-race={!!slimBars} style={{ "--cols": board.cols, "--rows": board.rows } as React.CSSProperties}>
          <div className="mkg-hud">
            <span role="img" aria-label={`Mines left: ${left}`}><Ico name="mine" />{left}<small>{left === 1 ? "mine" : "mines"}</small></span>
            {clock(true)}
            {board.shields > 0 && view
              ? <span role="img" className="mkg-hud-shield" data-used={view.shields === 0} aria-label={view.shields ? "Shield ready" : "Shield used"}><Ico name="shield" />{view.shields}</span>
              : <span />}
          </div>
          {slimBars && <div className="mkg-race-slot">{slimBars}</div>}

          <div className="mkg-box">
            {saved ? <SavedDay meta={meta} saved={saved} cols={board.cols} rows={board.rows} /> : (
              <>
                <Board
                  board={board}
                  meta={meta}
                  state={state}
                  twist={twist}
                  flagMode={flagMode && !twist.noFlags}
                  lifting={lifting}
                  disabled={!!lock}
                  onReveal={onReveal}
                  onFlag={onFlag}
                  onChord={onChord}
                  onGift={onGift}
                />
                {lock && (
                  <div className="mkg-lock" role="status" aria-live="assertive">
                    <div><b className={lock.text.length > 3 ? "small" : ""}>{lock.text}</b>{lock.sub && <span>{lock.sub}</span>}</div>
                  </div>
                )}
                {shieldFx > 0 && !done && (
                  <div key={shieldFx} className="mkg-shieldfx" role="status" aria-live="assertive">
                    <div><Ico name="shield" /><b>Shield saved you!</b><span>That was a mine. {shieldRule ? `${powerSource(shieldRule)} took the hit, so your shield is used up now.` : "Your shield is used up now."}</span></div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="mkg-say">
            {net === "retrying" ? <p role="alert">Reconnecting. Your game is saved. The clock is still running.</p>
              : net === "refused" ? <p role="alert">That move did not count. Refresh the page to carry on.</p>
              : giftNote ? <p role="status">Free flag. This one is a mine.</p>
              : state.status === "lost" && state.g.board.sealed && !raceOver ? <p>{mode === "challenge" ? "The other mines stay hidden while your friend can still play this board." : "The other mines stay hidden until the day ends, because everyone plays this board."}</p>
                : state.status === "lost" ? <p>You hit a mine.</p>
                : over || lock ? null
                  : state.status === "idle" ? <><p className="mkg-say-start">{board.start !== undefined ? <>{tap} the marked tile to start</> : <>{tap} any tile to start</>}</p><RuleBanner board={board} /></>
                    : tip && <p className="mkg-tip" role="status">{tip}</p>}
          </div>
        </div>

        <div className="mkg-dig">
          {over ? <button type="button" className="mkg-see" onClick={showResult}>See your result</button>
            : twist.noFlags ? <p>No flags in {twist.name}</p> : (
              <div role="group" aria-label="What a tap does">
                <button type="button" aria-pressed={!flagMode} onClick={() => setFlagMode(false)}><Ico name="dig" />Dig</button>
                <button type="button" aria-pressed={flagMode} onClick={() => setFlagMode(true)}><Ico name="flag" />Flag</button>
              </div>
            )}
        </div>
      </section>

      {/* Right on a computer, below the game on a phone. */}
      <aside className="mkg-more" aria-label="Result and board details" inert={menu || undefined}>
        {finished && (
          <div ref={resultRef} className="mkg-result">
            <Outcome meta={meta} won={finished.won} secs={finished.seconds} moves={finished.moves} mode={mode} onAgain={onAgain}
              rules={board.rules.map((r) => `${r.trait}: ${r.value}`)} size={`${board.cols} by ${board.rows}`} bestNote={saved ? null : bestNote}
              cleared={cleared} raceOver={raceOver} place={place} replay={finished.won && !saved && !remote && board.commit === boardProp.commit ? replay : null}
              share={finished.won && mode !== "challenge" ? { token: meta.id, date, time: Math.round(finished.seconds) } : null} />
            {finished.won && !saved && isHardcore(twistId) && <p className="mt-3"><span className="hardcore-badge">Hardcore</span> <span className="text-[13px] text-text2">Cleared with no help.</span></p>}
            {finished.won && mode !== "practice" && mode !== "cotd-free" && mode !== "challenge" && <ProofBadge date={date} token={meta.id} commit={board.commit} />}
          </div>
        )}

        {footer}

        {canCpu && !saved && <div className="mkg-wide"><CpuPicker value={cpu} onChange={setCpu} locked={locked} /></div>}
        {bars(false)}

        {(mode === "daily" || mode === "cotd") && <details className="mkg-stamps" open={!!shardNote}><summary>Day stamps {shardCount(shards)}/{SET_SIZE}</summary><div className="mt-2"><ShardBar shards={shards} note={shardNote} /></div></details>}
      </aside>
    </div>
  );
}

// Redraws only what is inside it while the clock runs, so the board is left alone.
function Ticking({ on, children }: { on: boolean; children: () => React.ReactNode }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(t);
  }, [on]);
  return <>{children()}</>;
}

function SavedDay({ meta, saved, cols, rows }: { meta: PortalMeta; saved: Saved; cols: number; rows: number }) {
  return (
    <div className="mkg-board" data-status={saved.won ? "won" : "lost"} data-saved style={{ ...makerVars(meta.id), "--cols": cols, "--rows": rows } as React.CSSProperties}>
      <div className="mkg-art" aria-hidden />
    </div>
  );
}
