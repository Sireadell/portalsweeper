"use client";
import Link from "next/link";
import type { PortalMeta } from "@/lib/types";
import type { Mode } from "./GameScreen";
import PortalArt from "./PortalArt";
import { portalLabel } from "@/lib/names";

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function untilTomorrow(): string {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const m = Math.max(0, Math.floor((next - now.getTime()) / 60000));
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

// What the player sees once the game is over.
export default function Outcome({ meta, won, secs, moves, mode, onAgain, rules, size, bestNote }: {
  meta: PortalMeta; won: boolean; secs: number; moves: number; mode: Mode; onAgain?: () => void; rules: string[]; size: string; bestNote?: string | null;
}) {
  if (won) {
    return (
      <section className="reveal-card" aria-live="polite">
        <div className="flex items-center gap-4">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-mint/60 shadow-[0_10px_30px_-10px_rgba(139,245,192,0.7)] [container-type:inline-size]">
            <PortalArt src={meta.image} tokenId={meta.id} className="h-full w-full" />
          </div>
          <div className="min-w-0">
            <p className="eyebrow">Board cleared</p>
            <h3 className="mt-1 truncate text-[30px] font-extrabold leading-none tracking-tight text-white">{portalLabel(meta.id)}</h3>
            <p className="mt-1.5 text-[13px] text-text2">Its art is fully revealed.</p>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="stat-tile"><dt className="stat-label">Time</dt><dd className="stat-value">{fmt(secs)}</dd></div>
          <div className="stat-tile"><dt className="stat-label">Moves</dt><dd className="stat-value">{moves}</dd></div>
          <div className="stat-tile"><dt className="stat-label">Board</dt><dd className="stat-value !text-[16px] !leading-[28px]">{size}</dd></div>
        </dl>
        <p className="mt-3 text-[14px] text-text2">
          Cleared in {fmt(secs)} with {moves} moves.{mode === "practice" ? " Practice runs are not ranked." : mode === "cotd-free" ? " This try is not ranked." : mode === "challenge" ? " The faster clear wins the challenge." : ""}
        </p>
        {bestNote && <p className="mt-2 text-[14px] font-semibold text-mint" data-testid="best-note">{bestNote}</p>}
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {rules.map((r) => (<li key={r} className="chip">{r}</li>))}
        </ul>
        {(mode === "practice" || mode === "cotd-free") && onAgain && <button className="btn-main mt-4 w-full sm:w-auto" onClick={onAgain}>{mode === "cotd-free" ? "Play today's Portal again" : "Play another Portal"}</button>}
        {mode !== "practice" && mode !== "cotd-free" && mode !== "challenge" && <p className="mt-3 text-[13px] text-mute">Next board in {untilTomorrow()}.</p>}
        {mode !== "practice" && mode !== "cotd-free" && <Exits />}
      </section>
    );
  }
  return (
    <section className="lost-card" aria-live="polite">
      <p className="eyebrow !text-[#F6A3AA]">Mine hit</p>
      <h3 className="mt-1 text-[30px] font-extrabold leading-none text-white">Boom.</h3>
      <p className="mt-2 text-[14px] text-[#EBD6C8]">
        {mode === "challenge"
          ? "That one got you, and your one try is used. If your friend clears it, they win."
          : mode !== "practice" && mode !== "cotd-free"
          ? `${portalLabel(meta.id)} stays hidden today. A fresh board opens in ${untilTomorrow()}. Come back tomorrow.`
          : "That one got you. Practice boards are free, so try again."}
      </p>
      {(mode === "practice" || mode === "cotd-free") && onAgain && <button className="btn-main mt-4 w-full sm:w-auto" onClick={onAgain}>Try again</button>}
      {mode !== "practice" && mode !== "cotd-free" && <Exits />}
    </section>
  );
}

function Exits() {
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      <Link href="/try" className="btn-main">Play a free practice board</Link>
      <Link href="/" className="btn-ghost">Home</Link>
    </div>
  );
}
