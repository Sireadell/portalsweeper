import Link from "next/link";
import CotdCard from "@/components/CotdCard";
import StreakChip from "@/components/StreakChip";
import HeroBoard from "@/components/HeroBoard";
import QuickPlay from "@/components/QuickPlay";

const PROOF = [
  { big: "500", small: "Portals, each with its own daily board" },
  { big: "Daily", small: "new boards at 00:00 UTC, fingerprint on Portaldot" },
  { big: "No wallet", small: "needed to try any Portal" },
];

const RULES = [
  { ico: "▦", trait: "Tier", rule: "Board size", text: "Common Portals get 8 by 8 with 10 mines. Legendary Portals get 14 by 14 with 30." },
  { ico: "✨", trait: "Core", rule: "Free peek", text: "A bright core (prism, starlight, solar, glow, pulse, shimmer) lights one safe tile before you start." },
  { ico: "⚑", trait: "Sigil", rule: "Free flag", text: "Any sigil (rune, eye, star, moon, spark) senses one real mine and flags it for you." },
  { ico: "🛡", trait: "Frame", rule: "Shield", text: "A solid frame (stone, iron, brass, obsidian) takes the hit from one mine." },
];

const MODES = [
  { href: "/try?id=7", title: "Try a Portal", tag: "No wallet", text: "Type any Portal from 1 to 500 and play a practice board right away.", art: [7, 9, 26] },
  { href: "/practice", title: "Practice", tag: "No wallet", text: "Endless boards. Clear one and the next Portal is lined up. Build a chain.", art: [34, 69, 333] },
  { href: "/play", title: "My Portals", tag: "Ranked daily", text: "Connect the wallet that holds your Portals. Each one gets one ranked board a day.", art: [420, 209, 2] },
  { href: "/cotd", title: "Portal of the day", tag: "One shared board", text: "Everyone plays the same unclaimed Portal. One ranked try per wallet. The 30 fastest clears earn points.", art: [250, 500, 42] },
  { href: "/challenge", title: "Challenge a friend", tag: "Player vs player", text: "Send a link. You and a friend play the same hidden board, one try each, and the faster clear wins.", art: [88, 140, 301] },
  { href: "/wall", title: "Reveal wall", tag: "500 Portals", text: "When anyone clears a Portal on its daily board, it lights up here in full colour.", art: [12, 345, 405] },
  { href: "/verify", title: "Check a board", tag: "Fairness", text: "Rebuild any past board in your browser and match it against the post on Portaldot.", art: [55, 99, 170] },
];

const HOW = [
  ["Tap a tile open", "Tap any tile to open it. A number tells you how many mines touch that tile."],
  ["Flag where mines hide", "Turn on Flag mode, then tap a tile you think hides a mine."],
  ["Uncover the whole portrait", "Open every safe tile to reveal the Portal underneath, one of 500 portraits of Nigerian artisans."],
];

const ROADMAP = [
  ["Now", "Clear the Portal of the day and earn points after midnight UTC. Swapping 100 points for a Portal opens once it has been tested."],
  ["Next", "A Profile tab with your points, streak, Portals and wins in one place. Then mint your Portal straight to your wallet."],
  ["Then", "Day stamps, the weekday set that only lives in your browser today, move onto Portaldot so it follows you across devices."],
  ["After that", "More phone players, hard modes retuned from real games and a bot rival on the same board."],
  ["Later", "A fresh look for the whole site, and swapping Portals with other players."],
];

function ArtStack({ ids }: { ids: number[] }) {
  return (
    <div className="flex -space-x-3" aria-hidden>
      {ids.map((id, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={id} src={`/portals/${id}.webp`} alt="" width={44} height={44} loading="lazy"
          className="h-11 w-11 rounded-xl border-2 border-panel object-cover shadow-lg transition group-hover:translate-y-[-2px]"
          style={{ transform: `rotate(${(i - 1) * 6}deg)`, zIndex: 3 - i }} />
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <main className="page">
      {/* Hero: what it is, one main button, and the art turning into a board */}
      <section className="grid items-center gap-x-14 gap-y-8 pb-6 pt-4 sm:pt-8 lg:grid-cols-[1.05fr_0.95fr] lg:pt-12">
        <div className="lg:col-start-1 lg:row-start-1">
          <p className="eyebrow">A daily puzzle on Portaldot</p>
          <h1 className="mt-3 text-[44px] font-extrabold leading-[0.98] tracking-[-0.03em] text-white sm:text-[64px] lg:text-[76px]">
            Your Portal is<br /><span className="bg-gradient-to-r from-[#b9abff] via-[#F2C873] to-mint bg-clip-text text-transparent">the board.</span>
          </h1>
          <p className="lead mt-5 max-w-[36ch]">
            Portalsweeper turns each of 500 Portals into its own minesweeper board, new every day. The Portal&apos;s traits change the rules. Clear the board and its art appears. Finish in the top 30 of the Portal of the day to earn points, and 100 points buy a Portal, minted on Portaldot.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link href="/try?id=7" className="btn-main btn-lg w-full sm:w-auto">Try Portal #7 now</Link>
            <Link href="/play" className="btn-ghost !min-h-[56px] w-full !px-5 !text-[15px] sm:w-auto">Play my own Portals</Link>
          </div>
          <p className="mt-3 text-[13px] text-mute">No wallet, nothing to sign. One board takes about a minute.</p>
        </div>
        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <HeroBoard />
        </div>
        <ul className="grid grid-cols-3 gap-2 self-start lg:col-start-1 lg:row-start-2" aria-label="Quick facts">
          {PROOF.map((p) => (
            <li key={p.big} className="rounded-2xl border border-edge bg-panel/70 px-2.5 py-3 sm:px-3.5">
              <p className="font-display text-[17px] font-extrabold leading-none text-white sm:text-[20px]">{p.big}</p>
              <p className="mt-1 text-[11px] leading-snug text-mute sm:text-[12px]">{p.small}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* One-minute try card */}
      <section id="try" aria-label="Try it in one minute" className="card mt-10 overflow-hidden">
        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1fr_380px] lg:items-center">
          <div>
            <p className="eyebrow">Try it in one minute, no wallet</p>
            <ol className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                ["Pick a Portal", "Type any number from 1 to 500. Portal #7 is a good first board."],
                ["Read its rules", "Its traits set the board size and can give a peek, a flag or a shield."],
                ["Clear the board", "Every safe tile you open shows more of the art. Clear it all to see the whole Portal."],
              ].map(([t, d], i) => (
                <li key={t} className="flex gap-3 sm:block">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-portal font-display text-[15px] font-extrabold text-[#1A1206] shadow-[0_3px_0_#9C6F1F]">{i + 1}</span>
                  <div className="sm:mt-3">
                    <p className="font-display text-[16px] font-bold text-white">{t}</p>
                    <p className="mt-0.5 text-[14px] leading-snug text-text2">{d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="rounded-2xl border border-edge2 bg-ink2 p-4">
            <QuickPlay />
            <p className="mt-3 text-[12px] text-mute">Opens the try page. Practice boards are not ranked.</p>
          </div>
        </div>
      </section>

      {/* New to minesweeper */}
      <section className="mt-16" aria-labelledby="how-h">
        <p className="eyebrow">New to minesweeper?</p>
        <h2 id="how-h" className="mt-2 text-[30px] font-extrabold tracking-[-0.02em] text-white sm:text-[38px]">How to play</h2>
        <ol className="mt-6 grid gap-3 sm:grid-cols-3">
          {HOW.map(([t, d], i) => (
            <li key={t} className="rule-card flex-col">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-portal font-display text-[15px] font-extrabold text-[#1A1206] shadow-[0_3px_0_#9C6F1F]">{i + 1}</span>
              <p className="mt-2 font-display text-[17px] font-bold text-white">{t}</p>
              <p className="text-[14px] leading-snug text-text2">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Traits change the rules */}
      <section className="mt-16" aria-labelledby="rules-h">
        <p className="eyebrow">What makes it different</p>
        <h2 id="rules-h" className="mt-2 text-[30px] font-extrabold tracking-[-0.02em] text-white sm:text-[38px]">Traits change the rules</h2>
        <p className="lead mt-2 max-w-[60ch]">The game reads four traits from each NFT and turns them into rules. The screen tells you when one fires.</p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {RULES.map((r) => (
            <li key={r.trait} className="rule-card flex-col">
              <div className="flex items-center gap-3">
                <span className="rule-ico" aria-hidden>{r.ico}</span>
                <div>
                  <p className="font-display text-[16px] font-bold leading-tight text-white">{r.rule}</p>
                  <p className="text-[12px] font-semibold uppercase tracking-wider text-mute">from {r.trait}</p>
                </div>
              </div>
              <p className="mt-1 text-[14px] leading-snug text-text2">{r.text}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Today */}
      <section className="mt-16 grid gap-6 lg:grid-cols-[1.4fr_1fr]" aria-label="Today">
        <CotdCard />
        <div className="card flex flex-col justify-between gap-4 p-5">
          <div>
            <p className="eyebrow">Come back tomorrow</p>
            <h2 className="mt-2 text-[24px] font-extrabold tracking-tight text-white">Every board resets at 00:00 UTC</h2>
            <p className="mt-2 text-[14px] leading-snug text-text2">Each Portal gets a fresh board every day. Clear one each day to grow your streak, and watch the reveal wall fill up.</p>
          </div>
          <StreakChip />
          <div className="flex flex-wrap gap-2">
            <Link href="/wall" className="btn-ghost">See the reveal wall</Link>
            <Link href="/hall" className="btn-ghost">Hall of Portals</Link>
          </div>
        </div>
      </section>

      {/* Every way in */}
      <section className="mt-16" aria-labelledby="modes-h">
        <p className="eyebrow">Ways to play</p>
        <h2 id="modes-h" className="mt-2 text-[30px] font-extrabold tracking-[-0.02em] text-white sm:text-[38px]">Pick how you want to play</h2>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MODES.map((m) => (
            <li key={m.href}>
              <Link href={m.href} className="card group flex h-full flex-col gap-4 p-5 transition hover:-translate-y-0.5 hover:border-portal">
                <div className="flex items-start justify-between gap-3">
                  <ArtStack ids={m.art} />
                  <span className="chip shrink-0">{m.tag}</span>
                </div>
                <div>
                  <p className="font-display text-[19px] font-bold text-white">{m.title} <span className="text-portal transition group-hover:ml-1">→</span></p>
                  <p className="mt-1 text-[14px] leading-snug text-text2">{m.text}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* What comes next */}
      <section className="mt-16" aria-labelledby="road-h">
        <p className="eyebrow">Roadmap</p>
        <h2 id="road-h" className="mt-2 text-[30px] font-extrabold tracking-[-0.02em] text-white sm:text-[38px]">What I&apos;m building next</h2>
        <p className="lead mt-2 max-w-[60ch]">Points have no money value. Portals are real NFTs on Portaldot.</p>
        <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {ROADMAP.map(([when, what]) => (
            <li key={when} className="rule-card flex-col">
              <p className="text-[12px] font-bold uppercase tracking-wider text-portal">{when}</p>
              <p className="text-[14px] leading-snug text-text2">{what}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
