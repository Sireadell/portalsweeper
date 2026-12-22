"use client";
import { TWISTS, type TwistId } from "@/lib/twists";
import { CPU_LEVELS, type CpuLevel } from "@/lib/cpu";
import { PORTAL_SUPPLY } from "@/lib/types";
import type { PracticeStats } from "@/lib/practice";

export type Setup = { twist: TwistId; cpu: CpuLevel; pick: "random" | "number"; number: string };
export const DEFAULT_SETUP: Setup = { twist: "classic", cpu: "off", pick: "random", number: "" };

const RIVAL: Record<CpuLevel, [string, string]> = {
  off: ["Nobody", "Just you and the board."],
  easy: ["Easy", "The computer plays slowly beside you."],
  medium: ["Medium", "The computer keeps you honest."],
  hard: ["Hard", "The computer is fast. Don't blink."],
};
const TWIST_LINE: Record<TwistId, string> = {
  classic: "Normal rules.",
  harmattan: "Each number fades after 3 seconds.",
  conductor: "No flags allowed.",
  street: "Fading numbers, no flags, no tapping a number. Clear it for the Hardcore badge.",
};

function Group({ title, line, children }: { title: string; line: string; children: React.ReactNode }) {
  return (
    <section className="mkp-group">
      <h2>{title}</h2>
      {children}
      <p className="mkp-line">{line}</p>
    </section>
  );
}

// Everything you decide before a game starts. The game page itself stays clean.
export default function PracticeSetup({ value, onChange, onPlay, stats, error }: {
  value: Setup; onChange: (s: Setup) => void; onPlay: () => void; stats: PracticeStats; error: string;
}) {
  const set = (p: Partial<Setup>) => onChange({ ...value, ...p });
  return (
    <form onSubmit={(e) => { e.preventDefault(); onPlay(); }}>
      <h1 className="mkp-h1">Quick Play</h1>
      <p className="mkp-lead">One board after another. No wallet, and nothing here is ranked.</p>

      <Group title="Which Portal?" line={value.pick === "random" ? `Any of the ${PORTAL_SUPPLY}.` : `Type a number from 1 to ${PORTAL_SUPPLY}.`}>
        <div className="mkp-seg" role="group" aria-label="Which Portal">
          <button type="button" aria-pressed={value.pick === "random"} onClick={() => set({ pick: "random" })}>Surprise me</button>
          <button type="button" aria-pressed={value.pick === "number"} onClick={() => set({ pick: "number" })}>I&apos;ll pick</button>
        </div>
        {value.pick === "number" && (
          <input inputMode="numeric" autoFocus value={value.number} onChange={(e) => set({ number: e.target.value.replace(/\D/g, "").slice(0, 4) })}
            className="mkp-field mt-3" aria-label={`Portal number, 1 to ${PORTAL_SUPPLY}`} placeholder={`1 to ${PORTAL_SUPPLY}`} />
        )}
      </Group>
      <Group title="Play the Computer?" line={RIVAL[value.cpu][1]}>
        <div className="mkp-seg" role="group" aria-label="Play the Computer">
          {CPU_LEVELS.map((l) => <button key={l.id} type="button" aria-pressed={value.cpu === l.id} onClick={() => set({ cpu: l.id })}>{RIVAL[l.id][0]}</button>)}
        </div>
      </Group>
      <Group title="Twist" line={TWIST_LINE[value.twist]}>
        <div className="mkp-seg mkp-seg-4" role="group" aria-label="Twist">
          {TWISTS.map((t) => <button key={t.id} type="button" aria-pressed={value.twist === t.id} onClick={() => set({ twist: t.id })}>{t.name}</button>)}
        </div>
      </Group>

      {error && <p className="mkp-err mt-4" role="alert">{error}</p>}
      <button type="submit" className="mkp-btn mkp-wide mt-6">Play</button>
      {stats.boards > 0 && (
        <p className="mkp-sm mt-4 tabular-nums">
          {stats.streak} in a row now, {stats.best} at best. {stats.tiles.toLocaleString("en-US")} tiles cleared in this browser.
        </p>
      )}
    </form>
  );
}
