"use client";
import Link from "next/link";
import type { PortalMeta } from "@/lib/types";
import type { Mode } from "./GameScreen";
import PortalArt from "./PortalArt";
import ShareButton, { DareButton } from "./ShareButton";
import { portalLabel } from "@/lib/names";
import { makerArt, makerOf, makerVars } from "@/lib/makers";
import { formatTime, makerInText, pointsLine, type Replay, type ShareParams } from "@/lib/share";

function untilTomorrow(): string {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const m = Math.max(1, Math.ceil((next - now.getTime()) / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
}

type Props = {
  meta: PortalMeta; won: boolean; secs: number; moves: number; mode: Mode; onAgain?: () => void; rules: string[]; size: string; bestNote?: string | null;
  // Give this and the main button shares the picture. Leave it out where there is nothing to share.
  share?: ShareParams | null;
  place?: number | null; // ranked only: the place the server gave this clear
  cleared?: number; // after a loss: how much of the board was open, 0 to 100
  raceOver?: boolean; // a friend race with a result: nobody is still playing it
  replay?: Replay | null; // unranked only: what a friend needs to get this same board
};

// What the player sees once the game is over.
export default function Outcome(props: Props) {
  return props.won ? <Won {...props} /> : <Lost {...props} />;
}

function Won({ meta, secs, moves, mode, onAgain, rules, size, bestNote, share, place, replay }: Props) {
  const maker = makerOf(meta.id);
  const free = mode === "practice" || mode === "cotd-free";
  // Free boards earn nothing, so point the player at the ranked try. A plain <a> so it also works from /cotd itself.
  const note =
    mode === "practice" || mode === "cotd-free" ? <>This board was free, so it earns no points. <a href="/cotd" className="underline underline-offset-2">Play for Points on the Daily Board</a>.</>
      : mode === "challenge" ? "The faster clear wins the race."
          : `The next board opens in ${untilTomorrow()}.`;
  const again = mode === "cotd-free" ? "Play it again" : "Next Board";
  return (
    <section className="mkr-result mkr-won" style={makerVars(meta.id)} aria-live="polite">
      <div className="mkr-in">
        <div className="mkr-pic">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={makerArt(maker)} alt={`${maker.name}, the full picture`} width={1080} height={1080} draggable={false} />
          <span className="mkr-cloth" aria-hidden />
        </div>

        <div className="mkr-body">
          <div className="mkr-head">
            <div>
              <p className="mkr-time"><span className="sr-only">Cleared in </span>{formatTime(secs)}</p>
              <h3 className="mkr-who">You found {makerInText(meta.id)}</h3>
            </div>
            <div className="mkr-gate-pic" aria-hidden><PortalArt src={meta.image} tokenId={meta.id} className="h-full w-full" /></div>
          </div>
          {mode === "cotd" && place ? <p className="mkr-place">{ordinal(place)} so far today</p> : null}
          <p className="mkr-line">{moves} {moves === 1 ? "move" : "moves"} on {size.startsWith("8") ? "an" : "a"} {size} board. {note}</p>
          {mode === "cotd" && <p className="mkr-line">{pointsLine(share?.date ?? new Date().toISOString().slice(0, 10))}</p>}
          {bestNote && <p className="mkr-best" data-testid="best-note">{bestNote}</p>}

          {share && <ShareButton params={share} replay={free ? replay : null} />}
          <div className="mkr-pair">
            {free && replay
              ? <DareButton token={meta.id} replay={replay} seconds={secs} />
              : <Link href="/challenge" className={`mkr-btn ${share ? "mkr-quiet" : "mkr-first"}`}>Play a Friend</Link>}
            {free && onAgain
              ? <button type="button" className="mkr-btn mkr-quiet" onClick={onAgain}>{again}</button>
              : <Link href="/try" className="mkr-btn mkr-quiet">Pick a Portal</Link>}
          </div>
        </div>
      </div>

      <div className="mkr-gate">
        <h4>{portalLabel(meta.id)}</h4>
        <ul aria-label="This Portal's traits">
          {traitList(meta, rules).map((t) => <li key={t.k}><span>{t.k}</span><b>{t.v}</b></li>)}
        </ul>
      </div>
    </section>
  );
}

// Every trait the Portal has, except the ones that are "None". Falls back to the rules if a Portal came without traits.
function traitList(meta: PortalMeta, rules: string[]): { k: string; v: string }[] {
  const all = meta.traits?.length
    ? meta.traits.map((t) => ({ k: t.trait_type, v: t.value.replace(/ Frame$/, "") }))
    : rules.map((r) => { const [k, ...v] = r.split(": "); return { k, v: v.join(": ") }; });
  return all.filter((t) => t.v && t.v !== "None");
}

// The board with the mine stays in view above this, so it is short.
function Lost({ meta, mode, onAgain, cleared, raceOver }: Props) {
  const free = mode === "practice" || mode === "cotd-free";
  const next = untilTomorrow();
  const line =
    mode === "challenge" ? `That was your one try.${raceOver ? "" : " If your friend clears it, they win."}`
      : mode === "cotd" ? `That was today's ranked try. Next one in ${next}.`
        : mode === "daily" ? `That was today's try. ${portalLabel(meta.id)} gets a new board in ${next}.`
          : "This board is free, so play as many as you like.";
  return (
    <section className="mkr-result mkr-lost" style={makerVars(meta.id)} aria-live="polite">
      <h3 className="mkr-boom"><Mine />You hit a mine.{cleared !== undefined && <> <span>{Math.floor(cleared)}% cleared.</span></>}</h3>
      <p className="mkr-line">{line}</p>
      {free && onAgain ? (
        <button type="button" className="mkr-btn mkr-first" onClick={onAgain}>Next Board</button>
      ) : (
        <Link href="/try" className="mkr-btn mkr-first">Pick a Portal</Link>
      )}
    </section>
  );
}

function Mine() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M12 1.5v21M1.5 12h21M4.6 4.6l14.8 14.8M19.4 4.6 4.6 19.4" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
      <circle cx="12" cy="12" r="6.6" fill="currentColor" />
    </svg>
  );
}
