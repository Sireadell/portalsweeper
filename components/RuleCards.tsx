"use client";
import type { Board, FiredRule } from "@/lib/types";
import type { GameState } from "./gameLogic";
import { Ico } from "./Board";
import { powerSource, RULE_ICON, RULE_TITLE } from "./RuleBanner";

function plain(r: FiredRule, b: Board, s: GameState): string {
  if (r.id === "tier-size") return `${b.cols} by ${b.rows}, with ${b.mines} mines.`;
  const thanks = `Thanks to ${powerSource(r).replace(/^The/, "the")},`;
  if (r.id === "sigil-flag") return `${thanks} one mine is already flagged.`;
  if (r.id === "core-peek") return b.start === undefined ? `${thanks} the ringed tile is safe.` : `${thanks} extra safe ground ${s.startedAt !== null ? "opened" : "opens"} with your first tap.`;
  return s.shieldedAt.length ? `${powerSource(r)} took a mine for you. Your shield is used up.` : `${thanks} one mine hit won't end your game.`;
}

// What this Portal gives you, in plain words. Powers first, the board size last.
export default function RuleCards({ board, state }: { board: Board; state: GameState }) {
  if (!board.rules.length) return null;
  const rules = [...board.rules].sort((a, b) => Number(a.id === "tier-size") - Number(b.id === "tier-size"));
  return (
    <ul className="mkg-rules" aria-label="What this Portal gives you">
      {rules.map((r) => (
        <li key={r.id} data-used={r.id === "frame-shield" && state.shieldedAt.length > 0}>
          <Ico name={RULE_ICON[r.id]} />
          <div>
            <b>{RULE_TITLE[r.id]}</b>
            <p>{plain(r, board, state)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
