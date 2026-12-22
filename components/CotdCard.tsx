"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { makerArt, makerOf, makerVars, type Maker } from "@/lib/makers";
import { portalLabel } from "@/lib/names";

export type CotdView = {
  date: string;
  tokenId: number;
  nextUtc: number;
  attempts: number;
  cleared?: number;
  recent?: { wallet: string; seconds: number; at: number }[];
  meta: { id: number; name: string; image: string };
  leaderboard: { rank: number; wallet: string; seconds: number; moves: number }[];
  yesterday: { date: string; tokenId: number; winner: { wallet: string; seconds: number } | null };
  mine?: { started: boolean; finished: boolean; won?: boolean; seconds?: number; rank: number | null };
};

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function ordinal(n: number): string {
  const t = n % 100;
  const end = t > 10 && t < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${end}`;
}

export const coverQuestion = (m: Maker | null) => `Who is under the ${m ? m.cover : "cover"}?`;

// Kept between pages, so going from home to today's Portal does not start from an empty screen again.
let last: CotdView | null = null;

// Today's Portal. With an address it also carries that wallet's own try; `checked` is the wallet it was read for.
export function useCotd(address?: string | null) {
  const [data, setData] = useState<CotdView | null>(() => (last && last.nextUtc > Date.now() ? { ...last, mine: undefined } : null));
  const [err, setErr] = useState(false);
  const [checked, setChecked] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const reload = useCallback(() => { setErr(false); setRound((n) => n + 1); }, []);
  useEffect(() => {
    let live = true;
    fetch(`/api/cotd${address ? `?address=${address}` : ""}`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<CotdView>) : Promise.reject(new Error("bad"))))
      .then((d) => {
        last = d;
        if (live) { setData(d); setErr(false); }
      })
      .catch(() => live && setErr(true))
      .finally(() => live && setChecked(address ?? null));
    return () => { live = false; };
  }, [address, round]);
  // A page left open over midnight picks up the new Portal.
  const next = data?.nextUtc;
  useEffect(() => {
    if (!next) return;
    const t = setTimeout(reload, Math.max(5_000, next - Date.now() + 2_000));
    return () => clearTimeout(t);
  }, [next, reload]);
  return { data, err: err && !data, checked, reload };
}

// "9 h 12 min", then "4 min 10 s" in the last hour. Empty until the page is running in the browser.
export function useTimeLeft(target: number | undefined): string {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!target) return;
    const t = () => setLeft(Math.max(0, Math.floor((target - Date.now()) / 1000)));
    t();
    const i = setInterval(t, 1000);
    return () => clearInterval(i);
  }, [target]);
  if (left === null) return "";
  const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60);
  return h > 0 ? `${h}\u00a0h\u00a0${m}\u00a0min` : `${m}\u00a0min\u00a0${left % 60}\u00a0s`;
}

// Midnight UTC on the player's own clock, for example "1:00 AM". Only used once data has arrived, so never on the server.
export const localTime = (at: number) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s/g, "\u00a0");

// What /api/points says about earning. `known` is true when this wallet has been paid for a place before.
export function usePointsRule(address: string | null | undefined, on: boolean) {
  const [rule, setRule] = useState<{ earlierFrom: string; known: boolean } | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    fetch(`/api/points${address ? `?address=${address}` : ""}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d) setRule({ earlierFrom: d.earlierTryNeededFrom, known: (d.log ?? []).some((l: object) => "place" in l) }); })
      .catch(() => { /* the page still works without this line */ });
    return () => { live = false; };
  }, [address, on]);
  return rule;
}

// The lines under a finished try. A place is never final before midnight UTC, and points come after that.
export function AfterTry({ data, address }: { data: CotdView; address: string | null }) {
  const mine = data.mine;
  const inPoints = !!mine?.won && !!mine.rank && mine.rank <= 30;
  const rule = usePointsRule(address, inPoints);
  if (!mine?.finished) return null;
  const at = localTime(data.nextUtc);
  return (
    <>
      <p className="mkh-line">The next Portal opens at {at}, your time.</p>
      {inPoints && <p className="mkh-small">Places can change until then. Points are added after that.</p>}
      {inPoints && rule && data.date >= rule.earlierFrom && !rule.known && (
        <p className="mkh-small">First ranked clear? It doesn&apos;t earn yet. Clear another day to start earning points.</p>
      )}
    </>
  );
}

// The whole board under its maker's material. With `cleared` the cover is off and the picture shows.
const COLS = 8, ROWS = 10, REPEAT = 4;
export function CoverBoard({ cleared = null, label, className = "" }: { cleared?: Maker | null; label: string; className?: string }) {
  return (
    <div className={`mkh-board ${className}`} role="img" aria-label={label}>
      {cleared ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={makerArt(cleared)} alt="" className="mkh-board-art" draggable={false} />
      ) : (
        Array.from({ length: COLS * ROWS }, (_, i) => (
          <i key={i} className="mkh-tile" style={{ "--d": `${(i % COLS + Math.floor(i / COLS)) * 45}ms`, backgroundPosition: `0 0, ${((i % COLS) % REPEAT) / (REPEAT - 1) * 100}% ${(Math.floor(i / COLS) % REPEAT) / (REPEAT - 1) * 100}%` } as React.CSSProperties} />
        ))
      )}
    </div>
  );
}

// Fastest clears today. Only real entries: with none it says so.
export function FastestToday({ data, count = 5 }: { data: CotdView | null; count?: number }) {
  const rows = data?.leaderboard.slice(0, count) ?? [];
  return (
    <section className="mkh-fast" aria-label="Fastest today" aria-busy={!data}>
      <h2>Fastest today</h2>
      {data && rows.length === 0 && <p className="mkh-soft">Nobody has cleared today&apos;s board yet. First place is open.</p>}
      {rows.length > 0 && (
        <ol>
          {rows.map((r) => (
            <li key={r.rank} data-me={data?.mine?.rank === r.rank ? "true" : undefined}>
              <span>{r.rank}</span>
              <span>{r.wallet}{data?.mine?.rank === r.rank ? " (you)" : ""}</span>
              <b>{fmtTime(r.seconds)}</b>
            </li>
          ))}
        </ol>
      )}
      {data && !!data.cleared && (
        <p className="mkh-small" data-testid="cleared-today">{data.cleared} cleared out of {data.attempts} {data.attempts === 1 ? "try" : "tries"} so far.</p>
      )}
    </section>
  );
}

// Yesterday is over, so its picture can be shown. It stays away when the same maker is under today's board.
export function Yesterday({ data }: { data: CotdView | null }) {
  if (!data) return null;
  const { tokenId, winner } = data.yesterday;
  if (!data.mine?.won && makerOf(tokenId).id === makerOf(data.tokenId).id) return null;
  return (
    <div className="mkh-yest">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/portals/${tokenId}.webp`} alt="" width={64} height={64} loading="lazy" />
      <p>
        <b>Yesterday: {makerOf(tokenId).name.toLowerCase()}</b>
        <span>{portalLabel(tokenId)}{winner && `. ${winner.wallet} was fastest, ${fmtTime(winner.seconds)}`}</span>
      </p>
    </div>
  );
}

// The small card on the past winners page. It never shows who today's Portal is.
export default function CotdCard({ hideActions = false }: { hideActions?: boolean }) {
  const { data, err } = useCotd();
  const left = useTimeLeft(data?.nextUtc);
  if (err) return null;
  const maker = data ? makerOf(data.tokenId) : null;
  return (
    <section className="mkh-card" style={data ? makerVars(data.tokenId) : undefined} aria-label="Daily Board" aria-busy={!data}>
      <div className="mkh-card-top">
        <CoverBoard className="mkh-card-board" label="Today's board, still covered" />
        <div>
          <h2>{coverQuestion(maker)}</h2>
          <p className="mkh-soft">{data ? `${portalLabel(data.tokenId)}. One ranked try today.` : "Loading today's Portal."}{left && ` ${left} left.`}</p>
          {!hideActions && <Link href="/cotd" className="mkh-btn">Play</Link>}
        </div>
      </div>
      <FastestToday data={data} count={3} />
      <Yesterday data={data} />
    </section>
  );
}
