import Link from "next/link";
import { getStore, type PortalRecord } from "@/lib/records";
import { PORTAL_SUPPLY } from "@/lib/types";
import CotdCard from "@/components/CotdCard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Past winners", description: "Fastest clears of the Portal of the day, most boards cleared and longest daily streaks." };

const time = (s: number | null) => (s === null ? "-" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`);

type Col = { head: string; right?: boolean };

function Board({ title, note, empty, cols, rows }: { title: string; note?: string; empty: string; cols: Col[]; rows: { key: string; cells: React.ReactNode[] }[] }) {
  return (
    <section className="min-w-0">
      <h2 className="mkp-h2">{title}</h2>
      {note && <p className="mkp-sm mt-2">{note}</p>}
      {rows.length === 0 ? <p className="mkp-none">{empty}</p> : (
        <div className="mkp-scroll">
          <table className="mkp-table">
            <thead>
              <tr>
                <th>#</th>
                {cols.map((c) => <th key={c.head} className={c.right ? "r" : ""}>{c.head}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.key}>
                  <td className={i === 0 ? "mkp-a font-extrabold" : ""}>{i + 1}</td>
                  {r.cells.map((c, j) => <td key={j} className={cols[j]?.right ? "r" : ""}>{c}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const portalCell = (id: number) => (
  <span className="inline-flex items-center gap-2 font-semibold text-white">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={`/portals/${id}.webp`} alt="" width={28} height={28} loading="lazy" className="h-7 w-7 rounded-md object-cover" />
    #{id}
  </span>
);

export default async function HallPage() {
  const store = getStore();
  const records = await store.listRecords();
  const won = records.filter((r: PortalRecord) => r.wins > 0);
  const cleared = [...won].sort((a, b) => b.wins - a.wins || (a.bestSeconds ?? 1e9) - (b.bestSeconds ?? 1e9)).slice(0, 10);
  const streaks = [...won].sort((a, b) => b.longestStreak - a.longestStreak || b.wins - a.wins).slice(0, 10);

  return (
    <main className="mkp">
      <div className="mkp-in">
        <h1 className="mkp-h1">Past winners</h1>
        <p className="mkp-lead">The fastest clears today, and the Portals with the best records. A record belongs to the Portal, so it goes with it if the Portal is sold.</p>
        <div className="mt-8"><CotdCard hideActions /></div>
        <div className="mt-12 grid gap-x-12 gap-y-12 lg:grid-cols-2">
          <Board
            title="Most boards cleared"
            note="Daily boards won by each Portal. A tie goes to the faster best time."
            empty="No Portal has cleared a daily board yet."
            cols={[{ head: "Portal" }, { head: "Cleared", right: true }, { head: "Fastest", right: true }]}
            rows={cleared.map((r) => ({ key: String(r.tokenId), cells: [portalCell(r.tokenId), String(r.wins), time(r.bestSeconds)] }))}
          />
          <Board
            title="Longest streaks"
            note="Days in a row a Portal's board was cleared."
            empty="No streaks yet. Two days in a row starts one."
            cols={[{ head: "Portal" }, { head: "Best", right: true }, { head: "Now", right: true }]}
            rows={streaks.map((r) => ({ key: String(r.tokenId), cells: [portalCell(r.tokenId), `${r.longestStreak} d`, `${r.currentStreak} d`] }))}
          />
        </div>
        <p className="mt-12"><Link href="/wall" className="mkp-link">See the Collection, {won.length} of {PORTAL_SUPPLY} cleared</Link></p>
      </div>
    </main>
  );
}
