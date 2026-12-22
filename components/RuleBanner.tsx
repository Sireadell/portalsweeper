"use client";
import type { Board, FiredRule } from "@/lib/types";
import { Ico, type IconName } from "./Board";

export const RULE_ICON: Record<FiredRule["id"], IconName> = { "tier-size": "grid", "core-peek": "spark", "sigil-flag": "flag", "frame-shield": "shield" };
export const RULE_TITLE: Record<FiredRule["id"], string> = {
  "tier-size": "Board size",
  "core-peek": "Free peek",
  "sigil-flag": "Free flag",
  "frame-shield": "Shield",
};
const SHORT: Record<FiredRule["id"], string> = {
  "tier-size": "",
  "core-peek": "extra safe ground",
  "sigil-flag": "one mine is marked",
  "frame-shield": "survive one mine",
};

// What on this Portal gives the power, in words: "The Iron Frame", "The Vines", "The Solar core", "The Forest realm".
// Any power can come from any trait, so this is always read from the rule and never guessed from the power.
export function powerSource(r: FiredRule): string {
  return r.trait === "Frame" ? `The ${r.value}` : `The ${r.value} ${r.trait.toLowerCase()}`;
}
const inside = (s: string) => s.replace(/^The /, "");

// The rule worth announcing first: the ones that help you beat the ones that only set the size.
const ORDER = ["frame-shield", "sigil-flag", "core-peek", "tier-size"];

export function headlineRule(rules: FiredRule[]): FiredRule | null {
  if (!rules.length) return null;
  return [...rules].sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id))[0];
}

// One short line under the board before the first tap, naming the best power this Portal gives you.
// Display only: it reads the rules the engine already fired and never changes the game.
export default function RuleBanner({ board }: { board: Board }) {
  const rule = headlineRule(board.rules);
  if (!rule || rule.id === "tier-size") return null;
  return (
    <p className="mkg-gift-line">
      <Ico name={RULE_ICON[rule.id]} /> <span><b>{RULE_TITLE[rule.id]}</b> ({inside(powerSource(rule))}): {SHORT[rule.id]}</span>
    </p>
  );
}
