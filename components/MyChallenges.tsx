"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { forgetChallenge, myChallenges } from "@/lib/myChallenges";
import type { ChallengeView } from "@/lib/challenge";
import { makerVars } from "@/lib/makers";
import { portalLabel } from "@/lib/names";

type Row = { id: string; view: ChallengeView | null; gone: boolean };

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function describe(v: ChallengeView, me: string): string {
  if (v.reason === "cancelled") return "Cancelled";
  if (v.status === "expired") return "Expired, nobody joined";
  if (v.status === "open") return `Waiting for your friend. Link open until ${clock(v.expiresAt)}`;
  if (v.status === "playing") return "In progress";
  if (!v.winner) return "Draw";
  return v.winner === me ? "You won" : "You lost";
}

// Every challenge this browser made or joined with the connected wallet, newest first.
export default function MyChallenges({ address }: { address: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    let live = true;
    const ids = myChallenges(address).slice(0, 12);
    Promise.all(ids.map(async ({ id }): Promise<Row> => {
      try {
        const r = await fetch(`/api/challenge?id=${id}`, { cache: "no-store" });
        if (r.status === 404) { forgetChallenge(id, address); return { id, view: null, gone: true }; }
        if (!r.ok) return { id, view: null, gone: false };
        return { id, view: (await r.json()).challenge as ChallengeView, gone: false };
      } catch {
        return { id, view: null, gone: false };
      }
    })).then((out) => { if (live) setRows(out.filter((x) => !x.gone)); });
    return () => { live = false; };
  }, [address]);

  if (!rows || rows.length === 0) return null;
  const me = address.toLowerCase();
  return (
    <section className="mkp-sec" aria-label="Your races">
      <h2 className="mkp-h2">Your races</h2>
      <ul className="mkp-list">
        {rows.map(({ id, view }) => (
          <li key={id}>
            <Link href={`/challenge/${id}`} className="mkp-row">
              <span className="flex min-w-0 items-center gap-3" style={view ? makerVars(view.tokenId) : undefined}>
                <span className="mkp-cover mkp-cover-sm !w-11" aria-hidden />
                <span className="min-w-0">
                  <b className="block truncate">{view ? portalLabel(view.tokenId) : "Race"}</b>
                  <small>{view ? describe(view, me) : "Could not load"}</small>
                </span>
              </span>
              <b className="mkp-a shrink-0">Open</b>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
