"use client";
import Link from "next/link";
import { isFairDay } from "@/lib/fairBoard";
import { makerOf, makerVars } from "@/lib/makers";
import { portalLabel } from "@/lib/names";
import { useEffect, useState } from "react";
import { AfterTry, CoverBoard, FastestToday, Yesterday, coverQuestion, fmtTime, ordinal, useCotd, useTimeLeft } from "./CotdCard";
import { todayUTC } from "./dailySalt";
import { useWallet } from "./useWallet";

const FALLBACK = 7; // opens as a practice board when today's Portal cannot be loaded

// Wraps the home page: today's Portal sets the colours, and its board is the first thing on the screen.
export default function HeroBoard({ children }: { children?: React.ReactNode }) {
  const { address } = useWallet();
  const { data, err, reload } = useCotd(address);
  const left = useTimeLeft(data?.nextUtc);
  const maker = data ? makerOf(data.tokenId) : err ? makerOf(FALLBACK) : null;
  const mine = data?.mine;
  const won = !!mine?.finished && !!mine.won;
  const id = data?.tokenId ?? (err ? FALLBACK : null);

  const portal = data ? portalLabel(data.tokenId) : "";
  const title = won ? maker!.name : mine?.finished ? `Still under the ${maker!.cover}` : coverQuestion(maker);

  // One main button that fits the person. The covered board does the same thing when you tap it.
  const main = err ? { href: `/try?id=${FALLBACK}`, label: `Try ${portalLabel(FALLBACK)}` }
    : mine?.finished ? { href: "/challenge", label: "Race a friend" }
    : mine?.started ? { href: "/cotd", label: "Continue my try" }
    : address ? { href: "/cotd", label: "Play my ranked try" }
    : { href: "/cotd?free=1", label: "Play" };
  const board = <CoverBoard cleared={won ? maker : null} label={won ? `${maker!.name}, the picture you uncovered` : "Today's board, still covered"} />;

  return (
    <main className="mkh-page" data-ready={id !== null} style={id !== null ? makerVars(id) : undefined}>
      <div className="mkh-stage mkh-stage-home">
        {mine?.finished ? board : <Link href={main.href} className="mkh-board-link" tabIndex={-1} aria-label={main.label}>{board}</Link>}
        <div className="mkh-main">
          <h1 data-done={mine?.finished ? "true" : undefined}>{title}</h1>
          {mine?.finished ? (
            <>
              <p className="mkh-line">
                {won ? `You cleared ${portal} in ${fmtTime(mine.seconds ?? 0)}.${mine.rank ? ` ${ordinal(mine.rank)} so far today.` : ""}` : `Your ranked try on ${portal} is used.`}
              </p>
              <AfterTry data={data!} address={address} />
            </>
          ) : (
            <p className="mkh-line">Daily minesweeper. Clear the tiles to see who it is.</p>
          )}
          {err && <p className="mkh-line">Today&apos;s Portal didn&apos;t load. {portalLabel(FALLBACK)} is a practice board you can play instead.</p>}
          <div className="mkh-do">
            <Link href={main.href} className="mkh-btn">{main.label}</Link>
            {address && !mine && !err && <Link href="/cotd?free=1" className="mkh-btn mkh-btn-q">Practice first</Link>}
          </div>
          {!mine?.finished && !err && (
            <p className="mkh-small mkh-under">
              {mine?.started ? "Your clock runs from your first tap, even while you're away."
                : address ? "One try a day. The clock starts on your first tap."
                : "Free, no wallet. Not ranked."}
            </p>
          )}
          {err ? <button type="button" className="mkh-text" onClick={reload}>Load today&apos;s Portal again</button>
            : mine?.finished ? <Link href="/cotd" className="mkh-text">See today&apos;s times</Link>
            : !address && <Link href="/cotd" className="mkh-text">Take the ranked try with a wallet</Link>}
          {data && !mine?.finished && <p className="mkh-small mkh-meta">{portal}{left && `, ${left} left`}</p>}
        </div>
        <aside className="mkh-side">
          {!err && <FastestToday data={data} />}
          <Yesterday data={data} />
          {!mine?.finished && <Link href="/challenge" className="mkh-btn mkh-btn-q">Race a friend</Link>}
        </aside>
      </div>
      {children}
    </main>
  );
}

// Lines for "How it works" that are only true on days with the new boards. Added in the browser, so the date is today's.
export function BoardNotes() {
  const [fair, setFair] = useState(false);
  useEffect(() => setFair(isFairDay(todayUTC())), []);
  if (!fair) return null;
  return <p className="mkh-lead">You never have to guess. Start on the marked tile and there&apos;s always a safe one you can work out. Your board may be a mirror image of someone else&apos;s.</p>;
}
