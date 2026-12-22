"use client";
import { stakesEnabled } from "@/lib/stakesFlag";
import { PORTALDOT_MAINNET } from "@/lib/types";

export const STAKE_CHOICES = ["0", "0.01", "0.05", "0.1"];
// Stakes only ever ran on the testnet. The words follow the network the site is on.
export const COIN = PORTALDOT_MAINNET ? "POT" : "tPOT";
export const WORTH = PORTALDOT_MAINNET ? "" : " This is the testnet, so none of it has any value.";
export const PORTAL_STAKE = "portal"; // not an amount: each player puts up one Portal

// Shows nothing unless NEXT_PUBLIC_STAKES=1, so the challenge screen can mount it without a check.
// StakeSelector: the creator picks what each player puts up. PotDisplay: what is at stake in a match.
export function StakeSelector({ value, onChange }: { value: string; onChange: (tpot: string) => void }) {
  if (!stakesEnabled()) return null;
  return (
    <fieldset className="mt-4 text-[15px]">
      <legend className="mkp-h3 mb-1">Stake{PORTALDOT_MAINNET ? "" : " (test coins, no value)"}</legend>
      {STAKE_CHOICES.map((c) => (
        <label key={c} className="mr-4 inline-flex min-h-[44px] items-center gap-2">
          <input type="radio" name="stake" checked={value === c} onChange={() => onChange(c)} /> {c === "0" ? "No stake" : `${c} ${COIN}`}
        </label>
      ))}
      <label className="mr-4 inline-flex min-h-[44px] items-center gap-2">
        <input type="radio" name="stake" checked={value === PORTAL_STAKE} onChange={() => onChange(PORTAL_STAKE)} /> A Portal each
      </label>
    </fieldset>
  );
}

export function PotDisplay({ stakeTpot, potTpot, locked, asset = "tpot", portals = [] }: { stakeTpot: string; potTpot: string; locked: number; asset?: "tpot" | "portal"; portals?: number[] }) {
  if (!stakesEnabled()) return null;
  if (asset === "portal")
    return (
      <p className="mkp-p mt-4">
        Portal stake: <strong>{locked} of 2 players</strong> have put up a Portal{portals.length ? ` (${portals.map((p) => `#${p}`).join(", ")})` : ""}. The winner takes both. You trust the game to hold them until the race ends.{WORTH}
      </p>
    );
  return (
    <p className="mkp-p mt-4">
      Pot: <strong>{potTpot} {COIN}</strong> ({locked} of 2 players have put up {stakeTpot} {COIN}). The winner takes the pot.{WORTH}
    </p>
  );
}
