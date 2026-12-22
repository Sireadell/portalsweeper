"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { proofBadge } from "@/lib/proofBadge";

// Small note for the win screen: the board was fixed before play, with a link to check it.
// It asks the verify route whether Portaldot has the day's post, and only then says "posted".
export default function ProofBadge({ date, token, commit }: { date: string; token: number; commit: string }) {
  const [posted, setPosted] = useState(false);
  useEffect(() => {
    let live = true;
    setPosted(false);
    fetch(`/api/verify?date=${date}&token=${token}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (live && j?.chain?.found && j.commit === commit) setPosted(true); })
      .catch(() => { /* the note still shows, just without the posted claim */ });
    return () => { live = false; };
  }, [date, token, commit]);

  const b = proofBadge({ date, token, commit, posted });
  return (
    <div className="mkr-proof" data-testid="proof-badge">
      <svg viewBox="0 0 24 24" aria-hidden><path d="M12 1.5l9 3.4v6.5c0 5.3-3.7 9.3-9 11.1-5.3-1.8-9-5.8-9-11.1V4.9z" fill="currentColor" /><path d="M7.8 12l3 3 5.4-6" fill="none" stroke="var(--mk-bg, #14110F)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <div>
        <b>{b.headline}</b>
        <p>
          {posted
            ? "This day's code is on Portaldot, so the board could not be swapped after you played. "
            : "This day's code is set, but it is not on Portaldot yet. "}
          <code>{b.fingerprint}</code>
        </p>
        <Link href={b.verifyPath}>Check it yourself</Link>
      </div>
    </div>
  );
}
