import type { Metadata } from "next";
import Link from "next/link";
import { makerOf } from "@/lib/makers";
import { verifyPath } from "@/lib/proofBadge";
import { goodSalt } from "@/lib/practice";
import { coverQuestion, darePath, dayIsOver, formatTime, makerInText, parseShareParams, previewPath } from "@/lib/share";

type SP = Promise<{ token?: string; date?: string; time?: string; salt?: string }>;

const ORIGIN = process.env.NEXT_PUBLIC_SITE_URL ?? "https://portalsweeper.sireadell.tech";

const longDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const p = parseShareParams(await searchParams);
  if (!p) return { title: "Shared board" };
  const title = `Portal #${p.token} cleared in ${formatTime(p.time)}`;
  const description = dayIsOver(p.date)
    ? `It was ${makerInText(p.token)}. Clear a minesweeper board to find out who is in the next Portal.`
    : `${coverQuestion(p.token)} Clear the board to find out.`;
  const image = { url: ORIGIN + previewPath(p), width: 1200, height: 630, type: "image/jpeg", alt: title };
  return {
    metadataBase: new URL(ORIGIN),
    title,
    description,
    openGraph: { title, description, type: "website", siteName: "Portalsweeper", images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [{ url: image.url, alt: title }] },
  };
}

export default async function SharePage({ searchParams }: { searchParams: SP }) {
  const q = await searchParams;
  const p = parseShareParams(q);
  if (!p) {
    return (
      <main className="page-narrow mkr-shared">
        <h1>That link does not work.</h1>
        <p>Part of it may be missing. Ask for it again, or play a board yourself.</p>
        <Link className="mkr-btn mkr-first" href="/try">Play a free board</Link>
      </main>
    );
  }
  const open = dayIsOver(p.date);
  const maker = makerOf(p.token);
  const time = formatTime(p.time);
  const salt = goodSalt(q.salt);
  // Colours only: the person's picture is never named on this page while the Portal is still covered.
  const colours = { "--mk-bg": maker.bg, "--mk-accent": maker.accent, "--mk-ink": maker.accentInk } as React.CSSProperties;
  return (
    <main className="page-narrow mkr-shared" style={colours}>
      <style>{`body{background:${maker.bg}}`}</style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={previewPath(p)} width={1200} height={630} alt={`Portal #${p.token}, board cleared in ${time}. ${open ? `The picture shows ${makerInText(p.token)}.` : "The board is still covered."}`} />
      <h1>{open ? `It was ${makerInText(p.token)}` : coverQuestion(p.token)}</h1>
      <p>
        Portal #{p.token} was cleared in {time} on {longDate(p.date)}. {open
          ? "All 500 Portals have someone inside. Clear a board to see who you get."
          : "The picture stays covered until midnight UTC, so clear the board to see for yourself."}
      </p>
      {salt ? (
        <Link className="mkr-btn mkr-first" href={darePath(p.token, { salt, date: p.date }, p.time)}>Beat {time} on this board</Link>
      ) : (
        <>
          <Link className="mkr-btn mkr-first" href={`/try?id=${p.token}`}>Play Portal #{p.token}</Link>
          <p className="mkr-small">You get a new board of your own, not the one in the picture.</p>
        </>
      )}
      <div className="mkr-links">
        <Link href="/">Today&apos;s Portal</Link>
        <Link href={verifyPath(p.date, p.token)}>Check this board</Link>
      </div>
    </main>
  );
}
