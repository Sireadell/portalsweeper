"use client";
import type { ChallengeView, ChallengeBoards, SeatBoard } from "@/lib/challenge";
import { makerVars } from "@/lib/makers";
import { shortWallet } from "@/lib/walletId";

export const FlagIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden><path d="M6 22V3" stroke="#2A1A10" strokeWidth="3" strokeLinecap="round" /><path d="M7 3h13l-3.8 5L20 13H7z" fill="#DE2A22" /></svg>
);

// Where a tile sits on the maker's material, which repeats every four tiles.
export const tileSpot = (i: number, cols: number) => `0 0, ${((i % cols) % 4) / 3 * 100}% ${(Math.floor(i / cols) % 4) / 3 * 100}%`;

// A small picture of what a player has opened so far. No numbers and no mines, only open, flagged or closed.
// It takes its material from the maker colours set around it.
export function MiniBoard({ b, maxHeight = "44svh" }: { b: SeatBoard; maxHeight?: string }) {
  return (
    <div
      className="mkp-mini"
      role="img"
      aria-label={`${b.revealed.filter(Boolean).length} tiles open`}
      style={{ ["--c" as string]: b.cols, gridTemplateColumns: `repeat(${b.cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${b.rows}, minmax(0, 1fr))`, aspectRatio: `${b.cols} / ${b.rows}`, maxWidth: `calc(${maxHeight} * ${b.cols} / ${b.rows})` }}
    >
      {b.revealed.map((r, i) => {
        const flag = b.flagged[i] && !r;
        return <i key={i} data-open={r} data-flag={flag} style={r || flag ? undefined : { backgroundPosition: tileSpot(i, b.cols) }}>{flag && <FlagIcon />}</i>;
      })}
    </div>
  );
}

const STATE_TEXT = { waiting: "Ready", playing: "Playing", won: "Cleared it", lost: "Hit a mine" } as const;
const short = (w: string | null) => (w ? shortWallet(w) : "Waiting");

// Both players' boards side by side. `me` names your own side; leave it null on the watch page.
export default function DuelBoards({ view, boards, me, progress }: { view: ChallengeView; boards: ChallengeBoards | null; me: string | null; progress?: { creator?: number; opponent?: number } | null }) {
  if (!boards) return null;
  return (
    <div className="mkp-duel" aria-label="Both boards" style={makerVars(view.tokenId)}>
      {view.players.map((p) => {
        const b = boards[p.role];
        const mine = !!p.wallet && p.wallet === me;
        const label = mine ? "You" : p.role === "creator" ? "Challenger" : "Friend";
        return (
          <div key={p.role} data-me={mine}>
            <div className="mkp-duel-head">
              <b>{label}</b>
              <span>{p.wallet ? short(p.wallet) : "Not here yet"}</span>
              <span>{b ? STATE_TEXT[b.state] : "Waiting"}{progress?.[p.role] != null ? `, ${progress[p.role]}%` : ""}</span>
            </div>
            {b ? <MiniBoard b={b} /> : <div className="mkp-cover mkp-duel-empty"><span>Waiting for this player</span></div>}
          </div>
        );
      })}
    </div>
  );
}
