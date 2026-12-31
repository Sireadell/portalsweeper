"use client";
import type { Board, FiredRule } from "@/lib/types";
import type { GameState } from "./gameLogic";
import { Ico } from "./Board";
import { RULE_ICON } from "./RuleBanner";

function short(r: FiredRule, b: Board, s: GameState): string {
  if (r.id === "sigil-flag") return "One mine is flagged for you";
  if (r.id === "core-peek") return b.start === undefined ? "The ringed tile is safe" : s.startedAt !== null ? "Extra safe ground opened" : "Extra safe ground on your first tap";
  return s.shieldedAt.length ? "Shield used" : "Shield: survive one mine";
}

// What this Portal gives you, one line each. The full explanation is under "About this board".
export default function RuleCards({ board, state }: { board: Board; state: GameState }) {
  const rules = board.rules.filter((r) => r.id !== "tier-size");
  if (!rules.length) return null;
  return (
    <ul className="mkg-rules" aria-label="What this Portal gives you">
      {rules.map((r) => (
        <li key={r.id} data-used={r.id === "frame-shield" && state.shieldedAt.length > 0}>
          <Ico name={RULE_ICON[r.id]} />
          <b>{short(r, board, state)}</b>
        </li>
      ))}
    </ul>
  );
}
