"use client";
import { memo, useEffect, useRef, useState } from "react";
import type { Board as BoardT, PortalMeta } from "@/lib/types";
// Relative paths, so the test runner can load this file too.
import { neighbors } from "../lib/grid";
import { makerArt, makerOf, makerTile, makerVars, type MakerId } from "../lib/makers";
import type { GameState } from "./gameLogic";
import { TWISTS, type Twist } from "../lib/twists";

// Win confetti: small scraps in the game's colours, thrown out from the middle of the board.
const CONFETTI = Array.from({ length: 22 }, (_, k) => {
  const a = (k / 22) * Math.PI * 2 + (k % 3) * 0.3;
  const r = 22 + (k % 5) * 6;
  return {
    "--dx": `${Math.round(Math.cos(a) * r)}cqw`,
    "--dy": `${Math.round(Math.sin(a) * r - 12)}cqw`,
    "--r": `${(k % 2 ? 1 : -1) * (180 + k * 23)}deg`,
    "--t": `${0.45 + (k % 4) * 0.06}s`,
    "--c": ["var(--mk-accent)", "#FFFDF4", "#FFE07A", "#FFB48E", "#9BDCFF"][k % 5],
  } as React.CSSProperties;
});

const HOLD_MS = 380;

// The plain colour of each material, so the board can be played before its pictures arrive, or without them.
const SOLID: Record<MakerId, string> = {
  potter: "#A8703F", weaver: "#A56A4C", beads: "#C4301F", tailor: "#C2341F", smith: "#8A5038",
  dyer: "#4A66A8", carver: "#A5663A", barber: "#CFB3A2", drummer: "#EDC08A", okada: "#A8342C",
};

// The tile picture loads first. The maker's picture waits for it, so it can never show before it is covered.
function usePictures(id: number): { tile: boolean; art: boolean } {
  const [got, setGot] = useState({ tile: false, art: false });
  useEffect(() => {
    let live = true;
    setGot({ tile: false, art: false });
    const load = (src: string, then: (ok: boolean) => void) => {
      const img = new Image();
      img.onload = () => live && then(true);
      img.onerror = () => live && then(false);
      img.src = src;
    };
    const m = makerOf(id);
    load(makerTile(m), (tile) => {
      setGot({ tile, art: false });
      load(makerArt(m), (art) => setGot({ tile, art }));
    });
    return () => { live = false; };
  }, [id]);
  return got;
}

// Every small picture on the game screen, drawn as SVG so it looks the same on every phone.
const ART = {
  flag: <><path d="M6 22V3" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /><path d="M7 3h13l-3.800 5L20 13H7z" fill="currentColor" /></>,
  redflag: <><path d="M6 22V3" stroke="#2A1A10" strokeWidth="3" strokeLinecap="round" /><path d="M7 3h13l-3.800 5L20 13H7z" fill="#DE2A22" /></>,
  wrongflag: <><g opacity=".45"><path d="M6 22V3" stroke="#2A1A10" strokeWidth="3" strokeLinecap="round" /><path d="M7 3h13l-3.800 5L20 13H7z" fill="#DE2A22" /></g><path d="M4 4l16 16M20 4 4 20" stroke="#2A1A10" strokeWidth="3.400" strokeLinecap="round" /></>,
  mine: <><path d="M12 1.500v21M1.500 12h21M4.600 4.600l14.800 14.800M19.400 4.600 4.600 19.400" stroke="currentColor" strokeWidth="2.300" strokeLinecap="round" /><circle cx="12" cy="12" r="6.600" fill="currentColor" /></>,
  shield: <path d="M12 1.500l9 3.400v6.500c0 5.300-3.700 9.300-9 11.100-5.300-1.800-9-5.800-9-11.100V4.900z" fill="currentColor" />,
  back: <path d="M15 4l-8 8 8 8" fill="none" stroke="currentColor" strokeWidth="3.200" strokeLinecap="round" strokeLinejoin="round" />,
  dots: <g fill="currentColor"><circle cx="4.500" cy="12" r="2.500" /><circle cx="12" cy="12" r="2.500" /><circle cx="19.500" cy="12" r="2.500" /></g>,
  close: <path d="M5 5l14 14M19 5 5 19" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />,
  dig: <><path d="M16.500 2.500l5 5M19 5l-8 8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /><path d="M7.200 9.800l7 7-2.600 2.600c-2.200 2.200-6 2.700-9.200 2.200-.5-3.200 0-7 2.200-9.200z" fill="currentColor" /></>,
  lock: <><path d="M7.500 11V7.500a4.500 4.500 0 0 1 9 0V11" fill="none" stroke="currentColor" strokeWidth="3" /><rect x="4" y="10" width="16" height="12" rx="2.500" fill="currentColor" /></>,
  grid: <g fill="currentColor"><rect x="3" y="3" width="8" height="8" rx="1.800" /><rect x="13" y="3" width="8" height="8" rx="1.800" /><rect x="3" y="13" width="8" height="8" rx="1.800" /><rect x="13" y="13" width="8" height="8" rx="1.800" /></g>,
  spark: <path d="M12 1.500l2.700 7.800 7.800 2.700-7.800 2.700L12 22.500l-2.700-7.800L1.500 12l7.800-2.700z" fill="currentColor" />,
  sound: <><path d="M3 9v6h4l6 5V4L7 9z" fill="currentColor" /><path d="M16.500 8.500a5 5 0 0 1 0 7M19 5.500a9 9 0 0 1 0 13" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" /></>,
  mute: <><path d="M3 9v6h4l6 5V4L7 9z" fill="currentColor" /><path d="M16.500 9.500l5 5M21.500 9.500l-5 5" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" /></>,
};
export type IconName = keyof typeof ART;
export function Ico({ name, className }: { name: IconName; className?: string }) {
  return <svg viewBox="0 0 24 24" className={className} aria-hidden focusable="false">{ART[name]}</svg>;
}

// Hidden tiles that tapping an open number would lift, or none if too few flags are around it.
export function chordTargets(s: GameState, i: number, cols: number, rows: number): number[] {
  if (!s.revealed[i] || !s.cells[i].adj || s.cells[i].mine) return [];
  const near = neighbors(i, cols, rows);
  if (near.filter((n) => s.flagged[n] || s.shieldedAt.includes(n)).length !== s.cells[i].adj) return [];
  return near.filter((n) => !s.revealed[n] && !s.flagged[n]);
}

type Props = {
  board: BoardT;
  meta: PortalMeta;
  state: GameState;
  flagMode: boolean;
  onReveal: (i: number) => void;
  onFlag: (i: number) => void;
  onChord: (i: number) => void;
  disabled?: boolean;
  hint?: number | null;
  twist?: Twist;
  // Tiles already tapped whose answer has not come back yet: they start lifting at once.
  lifting?: ReadonlySet<number>;
  onGift?: () => void; // the free flag was tapped: it cannot be moved
};

function Board({ board, meta, state, flagMode, onReveal, onFlag: onFlagRaw, onChord: onChordRaw, disabled, hint, twist = TWISTS[0], lifting, onGift }: Props) {
  const { cols, rows } = board;
  // Twists only limit what the player may do on screen. The game itself is never changed.
  const onFlag = (i: number) => {
    if (i === board.freeFlag) { onGift?.(); return; }
    if (!twist.noFlags) onFlagRaw(i);
  };
  const onChord = (i: number) => {
    if (twist.noChord) return;
    onChordRaw(i);
    // Too early: show which covered tiles this number is talking about.
    if (state.cells[i].adj && !state.cells[i].mine && !chordTargets(state, i, cols, rows).length) {
      const near = neighbors(i, cols, rows).filter((n) => !state.revealed[n] && !state.flagged[n]);
      if (near.length) glow(near, "flash", 450);
    }
  };
  const pics = usePictures(meta.id);
  const maker = makerOf(meta.id);
  // Tiles lit up for a moment: the ones around a number, or the marked start when the first tap was elsewhere.
  const [lit, setLit] = useState<{ tiles: number[]; why: "flash" | "nudge" } | null>(null);
  const litTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (litTimer.current) clearTimeout(litTimer.current); }, []);
  function glow(tiles: number[], why: "flash" | "nudge", ms: number) {
    if (litTimer.current) clearTimeout(litTimer.current);
    setLit({ tiles, why });
    litTimer.current = setTimeout(() => setLit(null), ms);
  }
  const [focus, setFocus] = useState(board.start ?? 0);
  const press = useRef<{ t: ReturnType<typeof setTimeout> | null; long: boolean; touch: boolean; x: number; y: number }>({ t: null, long: false, touch: false, x: 0, y: 0 });
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const lost = state.status === "lost";
  const won = state.status === "won";
  const over = won || lost;
  const idle = state.status === "idle";
  // The cloth repeats after this many tiles, so it reads as one piece and not as a pattern of stamps.
  const span = cols <= 8 ? 4 : cols <= 11 ? 5 : 6;

  // A patch opens outwards from the tapped tile. Each tile keeps the delay it opened with, so a later tap never replays it.
  const tapped = useRef(-1);
  const ripple = useRef<Map<number, number>>(new Map());
  const fresh: number[] = [];
  board.cells.forEach((_, i) => {
    if (!state.revealed[i]) ripple.current.delete(i);
    else if (!ripple.current.has(i)) fresh.push(i);
  });
  const far = (a: number, b: number) => Math.hypot((a % cols) - (b % cols), Math.floor(a / cols) - Math.floor(b / cols));
  if (fresh.length) {
    const from = tapped.current >= 0 && fresh.some((i) => far(i, tapped.current) < 2) ? tapped.current : fresh[0];
    for (const i of fresh) ripple.current.set(i, Math.min(260, Math.round(far(i, from) * 38)));
  }

  function cancelHold() {
    if (press.current.t) clearTimeout(press.current.t);
    press.current.t = null;
  }
  function down(e: React.PointerEvent, i: number) {
    cancelHold();
    press.current = { t: null, long: false, touch: e.pointerType !== "mouse", x: e.clientX, y: e.clientY };
    if (e.button !== 0 || state.revealed[i] || disabled || over) return;
    press.current.t = setTimeout(() => {
      press.current.t = null;
      press.current.long = true;
      onFlag(i);
      if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(15);
    }, HOLD_MS);
  }
  function move(e: React.PointerEvent) {
    if (press.current.t && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 14) cancelHold();
  }
  function click(i: number) {
    if (press.current.long) { press.current.long = false; return; }
    if (disabled || over) return;
    tapped.current = i;
    if (state.revealed[i]) { onChord(i); return; }
    if (flagMode || i === board.freeFlag) { onFlag(i); return; }
    if (state.flagged[i]) return; // digging on a flag does nothing
    if (idle && board.start !== undefined && i !== board.start) glow([board.start], "nudge", 900);
    onReveal(i);
  }
  function menu(e: React.MouseEvent, i: number) {
    e.preventDefault();
    // On a phone a long press also asks for this menu. The hold already put the flag down.
    if (press.current.touch) return;
    if (!disabled && !over) onFlag(i);
  }
  function key(e: React.KeyboardEvent, i: number) {
    press.current.long = false;
    press.current.touch = false;
    const x = i % cols, y = Math.floor(i / cols);
    let n = i;
    if (e.key === "ArrowRight" && x < cols - 1) n = i + 1;
    else if (e.key === "ArrowLeft" && x > 0) n = i - 1;
    else if (e.key === "ArrowDown" && y < rows - 1) n = i + cols;
    else if (e.key === "ArrowUp" && y > 0) n = i - cols;
    else if (e.key === "f" || e.key === "F") { e.preventDefault(); if (!disabled && !over) onFlag(i); return; }
    else return;
    e.preventDefault();
    setFocus(n);
    refs.current[n]?.focus();
  }

  return (
    <div
      className="mkg-board"
      data-status={state.status}
      data-maker={maker.id}
      style={{ ...makerVars(meta.id), ...(pics.tile ? {} : { "--mk-tile": "none" }), "--solid": SOLID[maker.id], "--cols": cols, "--rows": rows, "--span": span } as React.CSSProperties}
    >
      {pics.art && <div className="mkg-art" aria-hidden />}
      <div role="grid" aria-label={`Portal #${meta.id} board, ${cols} by ${rows}`} className="mkg-grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}>
        {board.cells.map((_, i) => {
          const c = state.cells[i];
          const rev = state.revealed[i];
          const fl = state.flagged[i];
          const x = i % cols, y = Math.floor(i / cols);
          const start = i === board.start && idle;
          const saved = state.shieldedAt.includes(i);
          const hit = lost && state.hit === i;
          const showMine = lost && c.mine && !fl && !saved && !hit; // a sealed board only knows the mine that was hit
          const wrongFlag = lost && !state.g.board.sealed && fl && !c.mine; // a sealed board must not say which flags were right
          const cls = ["mkg-tile"];
          if (rev) cls.push("is-open", c.adj && !c.mine ? "has-num" : "is-blank");
          else {
            if (fl) cls.push("is-flag");
            else if (showMine) cls.push("is-mine");
            if (!fl && !over && lifting?.has(i)) cls.push("is-lifting");
          }
          if (hit) cls.push("is-hit");
          if (start) cls.push("is-start");
          // On a fair board the free tile opens with the first tap, so only the marked start is ringed before it.
          if (i === board.freePeek && (rev || board.start === undefined)) cls.push("is-peek");
          if (i === board.freeFlag && !over) cls.push("is-gift");
          if (saved) cls.push("is-saved");
          if (hint === i && !rev && !fl) cls.push("is-hint");
          if (lit?.tiles.includes(i)) cls.push(lit.why === "flash" ? "is-flash" : "is-nudge");
          const label = saved ? "mine, your shield took it" : hit ? "the mine you hit" : showMine ? "mine" : wrongFlag ? "wrong flag"
            : rev ? (c.adj ? `${c.adj} nearby` : "clear") : fl ? "flagged" : start ? "start here" : "hidden";
          return (
            <button
              key={i}
              ref={(el) => { refs.current[i] = el; }}
              role="gridcell"
              type="button"
              tabIndex={i === focus ? 0 : -1}
              aria-label={`row ${y + 1} column ${x + 1}, ${label}`}
              className={cls.join(" ")}
              style={{ "--px": `${((x % span) / (span - 1)) * 100}%`, "--py": `${((y % span) / (span - 1)) * 100}%`, "--d": `${(x + y) * 26}ms`, "--o": `${ripple.current.get(i) ?? 0}ms`, "--m": lost && state.hit != null ? `${Math.min(900, Math.round(200 + far(i, state.hit) * 75))}ms` : "0ms" } as React.CSSProperties}
              onFocus={() => setFocus(i)}
              onKeyDown={(e) => key(e, i)}
              onPointerDown={(e) => down(e, i)}
              onPointerMove={move}
              onPointerUp={cancelHold}
              onPointerLeave={cancelHold}
              onPointerCancel={cancelHold}
              onContextMenu={(e) => menu(e, i)}
              onClick={() => click(i)}
            >
              {rev && c.adj > 0 && !c.mine && <span className={twist.fadeNumbers && !over ? "mkg-num num-fade" : "mkg-num"} data-n={c.adj}>{c.adj}</span>}
              {saved && <Ico name="shield" />}
              {!rev && fl && <Ico name={wrongFlag ? "wrongflag" : "redflag"} />}
              {!rev && i === board.freeFlag && !over && <Ico name="lock" className="mkg-lockico" />}
              {start && !fl && <span className="mkg-startword" aria-hidden>Start</span>}
              {(showMine || hit) && <Ico name="mine" />}
            </button>
          );
        })}
      </div>
      {won && <div className="mkg-sheen" aria-hidden />}
      {won && (
        <div className="mkg-confetti" aria-hidden>
          {CONFETTI.map((st, k) => <i key={k} style={st} />)}
        </div>
      )}
    </div>
  );
}

export default memo(Board);
