import Link from "next/link";
import HeroBoard, { BoardNotes } from "@/components/HeroBoard";
import QuickPlay from "@/components/QuickPlay";
import StreakChip from "@/components/StreakChip";
import { computeCells } from "@/lib/engine";
import { MAKERS, makerArt, makerTile, type Maker } from "@/lib/makers";
import { redeemEnabled } from "@/lib/mode";
import { POINTS_START, WAIVER_DAYS } from "@/lib/points";
import { REDEEM_PRICE } from "@/lib/redeemMessage";
import { addDays } from "@/lib/salt";
import { SHARD_PRIZES, STREAK_BONUS, STREAK_EVERY } from "@/lib/shardAward";

const maker = (m: Maker) => ({ "--mk-art": `url(${makerArt(m)})`, "--mk-tile": `url(${makerTile(m)})`, "--mk-bg": m.bg }) as React.CSSProperties;

const Flag = () => (
  <svg viewBox="0 0 24 24" aria-hidden><path d="M6 22V3" stroke="#2A1A10" strokeWidth="3" strokeLinecap="round" /><path d="M7 3h13l-3.8 5L20 13H7z" fill="#DE2A22" /></svg>
);

// A few real board pieces. The numbers are worked out from the mines by the game's own code, so they are always right.
function Piece({ who, cols, rows, mines, hidden = [], flags = [], label }: { who: Maker; cols: number; rows: number; mines: number[]; hidden?: number[]; flags?: number[]; label: string }) {
  const cells = computeCells(Array.from({ length: cols * rows }, (_, i) => mines.includes(i)), cols, rows);
  return (
    <div className="mkh-piece" role="img" aria-label={label} style={{ ...maker(who), "--n": cols, aspectRatio: `${cols} / ${rows}`, gridTemplateColumns: `repeat(${cols}, 1fr)` } as React.CSSProperties}>
      {cells.map((c, i) => {
        if (flags.includes(i)) return <i key={i} className="mkh-tile mkh-flag"><Flag /></i>;
        if (hidden.includes(i) || c.mine)
          return <i key={i} className="mkh-tile" style={{ backgroundPosition: `0 0, ${((i % cols) % 4) / 3 * 100}% ${(Math.floor(i / cols) % 4) / 3 * 100}%` }} />;
        return <i key={i} className="mkh-open" data-n={c.adj}>{c.adj || ""}</i>;
      })}
    </div>
  );
}

const T = MAKERS.tailor;
const MINES = [3, 11];
const STEPS = [
  { title: "Dig a tile", text: "The number tells you how many mines touch that tile.", piece: <Piece who={T} cols={4} rows={4} mines={MINES} hidden={[7, 15]} label="Open tiles with their numbers, and one column still under cloth" /> },
  { title: "Flag the mines", text: "Switch to Flag and mark every tile you're sure is a mine.", piece: <Piece who={T} cols={4} rows={4} mines={MINES} hidden={[7, 15]} flags={MINES} label="Two mines marked with flags" /> },
  { title: "Meet the maker", text: "Open every safe tile and the picture is yours to see.", piece: <Piece who={T} cols={4} rows={4} mines={MINES} flags={MINES} label="A cleared board showing the tailor" /> },
];

const LADDER: [string, number][] = [
  ["Fastest", SHARD_PRIZES[0]], ["2nd", SHARD_PRIZES[1]], ["3rd", SHARD_PRIZES[2]], ["4th to 10th", SHARD_PRIZES[3]], ["11th to 30th", SHARD_PRIZES[10]],
];
const HISTORY_FROM = new Date(`${addDays(POINTS_START, WAIVER_DAYS)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

const WAYS = [
  { href: "/practice", title: "Quick Play", text: "One board after another. No wallet." },
  { href: "/play", title: "Portals I Own", text: "Own a Portal? It has a ranked board of its own every day." },
  { href: "/friends", title: "Friends", text: "Add people and send them a race." },
  { href: "/live", title: "Watch a Game", text: "See games being played right now." },
  { href: "/wall", title: "All 500 Portals", text: "See who made each one, and which have been cleared." },
  { href: "/hall", title: "Past Winners", text: "The fastest clears and longest streaks." },
];

export default function Home() {
  return (
    <HeroBoard>
      <section className="mkh-sec" aria-labelledby="how-h">
        <h2 id="how-h">How it works</h2>
        <ol className="mkh-steps">
          {STEPS.map((s) => (
            <li key={s.title}>
              {s.piece}
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
        <BoardNotes />
      </section>

      <section className="mkh-sec" aria-labelledby="makers-h">
        <h2 id="makers-h">Ten makers, 500 Portals</h2>
        <p className="mkh-lead">Every Portal has a Nigerian maker inside, and the board is covered in what they work with. You won&apos;t know who you&apos;ve got until you clear it.</p>
        <ul className="mkh-makers">
          {Object.values(MAKERS).map((m) => (
            <li key={m.id} style={maker(m)}>
              <div className="mkh-maker-art">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={makerArt(m)} alt="" loading="lazy" width={320} height={320} />
                <div aria-hidden>
                  {Array.from({ length: 10 }, (_, i) => (
                    <i key={i} className="mkh-tile" style={{ backgroundPosition: `0 0, ${((i % 5) % 4) / 3 * 100}% ${Math.floor(i / 5) / 3 * 100}%` }} />
                  ))}
                </div>
              </div>
              <h3>{m.name}</h3>
              <p>{m.material}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mkh-sec mkh-two" aria-labelledby="points-h">
        <div>
          <h2 id="points-h">Be quick, earn points</h2>
          <p className="mkh-lead">
            The 30 fastest ranked clears of the day can earn points, added after midnight UTC.
            {redeemEnabled() ? ` ${REDEEM_PRICE.toLocaleString("en-US")} points buy a Portal that nobody owns yet, on Portaldot.` : " Swapping points for a Portal isn't open yet."}
          </p>
          <p className="mkh-small">
            Clear it {STREAK_EVERY} days in a row and finish in the points on the last day for {STREAK_BONUS} more. Clears that are too fast to be real aren&apos;t paid.
            From {HISTORY_FROM} your first ranked clear doesn&apos;t earn: clear another day to start earning points. Points have no money value.
          </p>
          <StreakChip className="mkh-streak" />
          <Link href="/shard" className="mkh-btn mkh-btn-q">See my points</Link>
        </div>
        <dl className="mkh-ladder">
          {LADDER.map(([place, n]) => <div key={place}><dt>{place}</dt><dd>{n} {n === 1 ? "point" : "points"}</dd></div>)}
        </dl>
      </section>

      <section className="mkh-sec mkh-two mkh-flip" aria-labelledby="race-h">
        <div className="mkh-race" aria-hidden>
          <figure><Piece who={MAKERS.dyer} cols={4} rows={4} mines={MINES} hidden={[7]} flags={MINES} label="" /><figcaption>You</figcaption></figure>
          <figure><Piece who={MAKERS.dyer} cols={4} rows={4} mines={MINES} hidden={[0, 1, 4, 5, 7, 8, 9, 10, 12, 13, 15]} label="" /><figcaption>Your friend</figcaption></figure>
        </div>
        <div>
          <h2 id="race-h">Play a Friend</h2>
          <p className="mkh-lead">Send a link. You both get the same board and one try each, and the faster clear wins. Play at the same time or whenever suits you. You each need a wallet, and signing is free.</p>
          <Link href="/challenge" className="mkh-btn">Play a Friend</Link>
        </div>
      </section>

      <section className="mkh-sec mkh-two" aria-labelledby="fair-h">
        <div>
          <h2 id="fair-h">Was It Fair?</h2>
          <p className="mkh-lead">Every morning a fingerprint of the day&apos;s secret is posted on Portaldot. The secret comes out 10 minutes after the day ends, at 00:10 UTC, and then you can rebuild the board yourself to see that nobody changed it.</p>
        </div>
        <div className="mkh-links">
          <Link href="/verify">Check a past board <small>Takes about a minute, no wallet</small></Link>
          <Link href="/chain">See the proof on Portaldot <small>Every record, with links</small></Link>
        </div>
      </section>

      <section id="try" className="mkh-sec" aria-labelledby="ways-h">
        <h2 id="ways-h">Pick a Portal</h2>
        <p className="mkh-lead">No wallet, nothing to sign, and it isn&apos;t ranked.</p>
        <QuickPlay />
        <ul className="mkh-ways">
          {WAYS.map((w) => <li key={w.href}><Link href={w.href}><b>{w.title}</b><span>{w.text}</span></Link></li>)}
        </ul>
      </section>
    </HeroBoard>
  );
}
