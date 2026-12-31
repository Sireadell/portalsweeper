"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useWallet } from "./useWallet";
import { openLesson } from "@/lib/lesson";
import { todayUTC } from "./dailySalt";
import { PORTALDOT_MAINNET } from "@/lib/types";

const MAIN = [
  { href: "/", label: "Daily Board", also: "/cotd", icon: "M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z" },
  { href: "/challenge", label: "Play a Friend", also: "/challenge", icon: "M13 2 4 14h7l-1 8 9-12h-7z" },
  { href: "/wall", label: "All 500 Portals", tab: "500 Portals", also: "/wall", icon: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm7 4a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zM6 18.5h12c-.5-2.6-3-4-6-4s-5.5 1.4-6 4z" },
];
const isHere = (path: string, m: (typeof MAIN)[number]) => path === m.href || path.startsWith(m.also);

const MORE_GROUPS = [
  {
    heading: "Play",
    items: [
      { href: "/practice", label: "Quick Play", hint: "One board after another, no wallet" },
      { href: "/try", label: "Pick a Portal", hint: "Any number from 1 to 500, no wallet" },
      { href: "/play", label: "Portals I Own", hint: "Each has its own ranked board every day" },
      { href: "/friends", label: "Friends", hint: "Requests and race invites" },
      { href: "/live", label: "Watch a Game", hint: "Watch games being played right now" },
    ],
  },
  {
    heading: "Results",
    items: [
      { href: "/shard", label: "Points", hint: "Earn them by playing, save them for Portals" },
      { href: "/hall", label: "Past Winners", hint: "Who won each past daily board" },
      { href: "/pot", label: "Get POT", hint: "Bring POT over with iBridge" },
    ],
  },
  {
    heading: "Fair and open",
    items: [
      { href: "/verify", label: "Was It Fair?", hint: "Confirm a past board wasn't changed" },
      { href: "/chain", label: "Proof on Portaldot", hint: "Every game action, with checkable links" },
      ...(PORTALDOT_MAINNET ? [] : [{ href: "/money", label: "How we earn", hint: "We keep 5% of backing pools" }]),
    ],
  },
];
const MORE = MORE_GROUPS.flatMap((g) => g.items);

// The logo is a tiny board: three covered tiles and one cleared tile showing a Portal.
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <span className="mkh-logo" style={{ width: size, height: size }} aria-hidden>
      <i /><i /><i />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/portals/404.webp" alt="" />
    </span>
  );
}

function Icon({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden><path d={d} /></svg>;
}

// "More" holds the pages most people open less often. It closes when you pick one, tap outside or press Escape.
function MoreMenu({ path, inbox, up = false }: { path: string; inbox: number; up?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const inMore = MORE.some((m) => path.startsWith(m.href));
  return (
    <div ref={box} className="mkh-more">
      <button ref={button} type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu"
        className={up ? "mkh-tab" : "mkh-nav"} data-active={inMore ? "true" : undefined}>
        {up ? <Icon d="M5 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" /> : null}
        <span>More</span>
        {!up && <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden><path d="m7 10 5 5 5-5z" /></svg>}
        <Badge n={inbox} />
      </button>
      {open && (
        <div role="menu" className={`mkh-menu ${up ? "mkh-menu-up" : ""}`}>
          {MORE_GROUPS.map((g) => (
            <div key={g.heading} role="group" aria-label={g.heading}>
              <p>{g.heading}</p>
              {g.items.map((m) => (
                <Link key={m.href} href={m.href} role="menuitem" title={m.hint} aria-current={path.startsWith(m.href) ? "page" : undefined} onClick={() => setOpen(false)}>
                  {m.label}{m.href === "/friends" && <Badge n={inbox} />}
                </Link>
              ))}
              {g.heading === "Play" && <button type="button" role="menuitem" className="lesson-menu" onClick={() => { setOpen(false); openLesson(); }}>How to play</button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// A connected wallet's points, shown in the top bar. Read again when you change page, so a new day's points turn up.
function usePoints(address: string | null, path: string): number | null {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    if (!address) { setN(null); return; }
    let live = true;
    fetch(`/api/points?address=${address}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && typeof d?.balance === "number") setN(d.balance); })
      .catch(() => { /* the link still opens the points page */ });
    return () => { live = false; };
  }, [address, path]);
  return n;
}

// How many friend requests and challenge invites are waiting. It only looks if you already signed in on the
// Friends page today (that signature is kept for the tab), so it never opens a wallet prompt by itself.
function useInboxCount(address: string | null): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!address) { setN(0); return; }
    let live = true;
    const check = async () => {
      let sig: string | null = null;
      try { sig = sessionStorage.getItem(`portalsweeper:friends-sign:${address.toLowerCase()}:${todayUTC()}`); } catch { /* blocked */ }
      if (!sig) return;
      try {
        const r = await fetch("/api/friends", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "me", address, signature: sig }) });
        if (!r.ok) return;
        const me = (await r.json()).me;
        if (live) setN((me?.invites?.length ?? 0) + (me?.requests?.length ?? 0));
      } catch { /* the next check tries again */ }
    };
    void check();
    const t = setInterval(check, 30_000);
    return () => { live = false; clearInterval(t); };
  }, [address]);
  return n;
}

const Badge = ({ n }: { n: number }) => (n > 0 ? <span className="nav-badge" aria-label={`${n} waiting`}>{n > 9 ? "9+" : n}</span> : null);

export default function SiteHeader() {
  const path = usePathname() ?? "/";
  const { address, connect, busy, error } = useWallet();
  const inbox = useInboxCount(address);
  const points = usePoints(address, path);
  return (
    <>
      <header className="site-top">
        <div className="mkh-top">
          <Link href="/" className="mkh-brand" aria-label="Portalsweeper home">
            <Logo />
            <span>Portalsweeper</span>
          </Link>
          <nav aria-label="Main" className="mkh-top-nav">
            {MAIN.map((n) => (
              <Link key={n.href} href={n.href} aria-current={isHere(path, n) ? "page" : undefined} className="mkh-nav">{n.label}</Link>
            ))}
            <MoreMenu path={path} inbox={inbox} />
          </nav>
          {address
            ? <Link href="/shard" className="mkh-top-act">{points === null ? "My points" : `${points.toLocaleString("en-US")} ${points === 1 ? "point" : "points"}`}</Link>
            : <button type="button" className="mkh-top-act mkh-top-connect" onClick={connect} disabled={busy}>{busy ? "Connecting" : "Connect wallet"}</button>}
        </div>
        {error && !address && !error.startsWith("No wallet") && <p className="mkh-top-err" role="alert">{error}</p>}
      </header>
      {/* phones and tablets: a tab bar under your thumb */}
      <nav aria-label="Main" className="site-tabs">
        {MAIN.map((n) => (
          <Link key={n.href} href={n.href} aria-current={isHere(path, n) ? "page" : undefined} className="mkh-tab">
            <Icon d={n.icon} /><span>{n.tab ?? n.label}</span>
          </Link>
        ))}
        <MoreMenu path={path} inbox={inbox} up />
      </nav>
    </>
  );
}
