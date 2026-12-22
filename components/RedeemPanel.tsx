"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useWallet } from "./useWallet";
import { signText } from "./signing";
import { REDEEM_PRICE, redeemMessage } from "@/lib/redeemMessage";
import { blockLink } from "@/lib/types";
import { shortWallet } from "@/lib/walletId";

type DayRow = { place: number; wallet: string; amount: number; bonus: number };
type Info = {
  price: number;
  ladder: number[];
  maxPerDay: number;
  streakEvery: number;
  streakBonus: number;
  startsOn: string;
  earlierTryNeededFrom: string;
  balance: number | null;
  redeemOpen: boolean;
  log: ({ date: string; place: number; amount: number; bonus: number } | { date: string; redeemed: number; spent: number })[];
  redeemsToday: number;
  redeemsPerDay: number;
  minted: number[] | null;
  days: { date: string; rows: DayRow[] }[];
};

const short = shortWallet;

export default function RedeemPanel() {
  const { address, error: walletError, busy: connecting, connect } = useWallet();
  const [info, setInfo] = useState<Info | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pick, setPick] = useState("");
  const [working, setWorking] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; block?: number } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/points${address ? `?address=${address}` : ""}`, { cache: "no-store" });
      if (!r.ok) throw new Error("load");
      setInfo(await r.json());
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, [address]);
  useEffect(() => {
    load();
  }, [load]);

  const taken = useMemo(() => new Set(info?.minted ?? []), [info]);
  const n = Number(pick);
  const valid = Number.isInteger(n) && n >= 1 && n <= 500;
  const isTaken = valid && taken.has(n);
  const fmt = (v: number) => v.toLocaleString("en-US");
  const have = info?.balance ?? 0;
  const price = info?.price ?? REDEEM_PRICE;
  const enough = have >= price;
  const full = !!info && info.redeemsToday >= info.redeemsPerDay;
  const closed = !!info && !info.redeemOpen;

  const freePick = () => {
    const free: number[] = [];
    for (let i = 1; i <= 500; i++) if (!taken.has(i)) free.push(i);
    if (free.length) setPick(String(free[Math.floor(Math.random() * free.length)]));
  };

  const redeem = async () => {
    if (!address || !valid || isTaken) return;
    setWorking(true);
    setMsg(null);
    try {
      const issuedAt = Date.now();
      const signature = await signText(redeemMessage(n, issuedAt), address);
      const r = await fetch("/api/redeem", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address, signature, portal: n, issuedAt }) });
      const body = await r.json().catch(() => null);
      if (!body) setMsg({ ok: false, text: "No answer yet. Check your points and wallet in a minute before trying again." });
      else if (!r.ok) setMsg({ ok: false, text: body.error ?? "Could not redeem." });
      else setMsg({ ok: true, text: `Portal #${body.portal} is now yours. ${fmt(price)} points were spent.`, block: body.block });
      await load();
    } catch (e) {
      const t = e instanceof Error ? e.message : "";
      setMsg({ ok: false, text: /reject|denied/i.test(t) ? "You closed the wallet request. Nothing was spent." : "No answer yet. Check your points and wallet in a minute before trying again." });
    } finally {
      setWorking(false);
    }
  };

  const status = !address
    ? "Connect your wallet first."
    : !valid && pick
      ? "Use a number from 1 to 500."
      : isTaken
        ? `Portal #${n} is already taken. Pick another.`
        : !enough
          ? info?.balance === null
            ? "Could not read your points just now. Try again in a moment."
            : `You have ${fmt(have)} points. You need ${fmt(price)}.`
          : closed
            ? "Swapping points for a Portal isn't open yet."
          : full
            ? `Today's limit of ${info?.redeemsPerDay} redeems is used up. Try after midnight UTC.`
            : valid
              ? `Portal #${n} is free.`
              : "";
  const ladder = info?.ladder ?? [];
  const each = (from: number, to: number) => (ladder[from] === ladder[to] ? `${ladder[from]}` : `${ladder[from]} to ${ladder[to]}`);

  return (
    <div>
      <section className="mkp-step" aria-label="Your points">
        {!address ? (
          <>
            <button type="button" className="mkp-btn mkp-wide" onClick={connect} disabled={connecting}>{connecting ? "Waiting for your wallet…" : "Connect wallet to see yours"}</button>
            {walletError && <p className="mkp-err mt-3" role="alert">{walletError}</p>}
          </>
        ) : (
          <>
            <div className="mkp-count"><b>{info?.balance == null ? "…" : fmt(info.balance)}</b><span>{info?.redeemOpen ? `of the ${fmt(price)} a Portal costs` : have === 1 ? "point" : "points"}</span></div>
            <div className="mkp-bar mt-4" role="progressbar" aria-label={`Points towards ${fmt(price)}`} aria-valuemin={0} aria-valuemax={price} aria-valuenow={Math.min(have, price)}>
              <i data-me="true" style={{ width: `${Math.min(100, (have / price) * 100)}%` }} />
            </div>
            <p className="mkp-sm mt-3">Wallet {short(address)}</p>
            {info && info.log.length > 0 && (
              <ul className="mkp-list">
                {info.log.map((l, i) => (
                  <li key={i}>
                    {"place" in l
                      ? <><span>{l.date}<small>Place {l.place}{l.bonus ? `, and ${l.bonus} for your streak` : ""}</small></span><b>+{l.amount + l.bonus}</b></>
                      : <><span>{l.date}<small>Swapped for Portal #{l.redeemed}</small></span><b>-{l.spent}</b></>}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <section className="mkp-sec" aria-label="Swap points for a Portal">
        <h2 className="mkp-h2">Swap {fmt(price)} points for a Portal</h2>
        {closed ? (
          <p className="mkp-none">Swapping points for a Portal isn&apos;t open yet.</p>
        ) : !info ? (
          <p className="mkp-none" role="status">{loadFailed ? "Could not check this just now. Refresh to try again." : "Checking…"}</p>
        ) : (
          <>
            <p className="mkp-p mt-2">Pick a number from 1 to 500 that nobody owns yet. You sign one message in your wallet, which is free. We then take the {fmt(price)} points and mint that Portal to your wallet.</p>
            <div className="mkp-acts mt-4">
              <label className="sr-only" htmlFor="portal-pick">Portal number</label>
              <input id="portal-pick" inputMode="numeric" className="mkp-field !w-32" placeholder="1 to 500" value={pick} onChange={(e) => setPick(e.target.value.replace(/\D/g, "").slice(0, 3))} />
              <button type="button" className="mkp-btn2" onClick={freePick} disabled={!info.minted}>Pick a free one</button>
              <button type="button" className="mkp-btn" onClick={redeem} disabled={!address || !valid || isTaken || !enough || full || closed || working}>{working ? "Working…" : `Swap ${fmt(price)} points`}</button>
            </div>
            <p className="mkp-p mt-3" role="status">{status}</p>
            <p className="mkp-sm mt-2">Up to {info.redeemsPerDay} swaps a day for now, across all players.</p>
          </>
        )}
        {msg && (
          <p className={msg.ok ? "mkp-p mt-3" : "mkp-err mt-3"} role="status">
            {msg.text}{" "}
            {msg.block ? <a className="underline underline-offset-4" href={blockLink(msg.block)} target="_blank" rel="noreferrer">See block {msg.block}</a> : null}
          </p>
        )}
      </section>

      <section className="mkp-sec" aria-label="How points are won">
        <h2 className="mkp-h2">How points are won</h2>
        {ladder.length > 0 && (
          <>
            <ul className="mkp-list">
              <li><span>Fastest clear</span><b>{ladder[0]}</b></li>
              <li><span>2nd</span><b>{ladder[1]}</b></li>
              <li><span>3rd</span><b>{ladder[2]}</b></li>
              <li><span>4th to 10th</span><b>{each(3, 9)}</b></li>
              <li><span>11th to 30th</span><b>{each(10, 29)}</b></li>
              <li><span>Every {info?.streakEvery} days in a row</span><b>+{info?.streakBonus}</b></li>
            </ul>
            <p className="mkp-sm mt-3">Daily Board only, one ranked try per wallet. A clear faster than 0.3 seconds per safe tile is held back for a look. For the days-in-a-row bonus, clear the ranked board every day and earn points on the last of those days. From {info ? new Date(`${info.earlierTryNeededFrom}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }) : "23 December"} you also need to have cleared a ranked board on an earlier day.</p>
          </>
        )}
        {loadFailed && <p className="mkp-sm mt-3">Could not load the latest results just now.</p>}
      </section>

      <section className="mkp-sec" aria-label="Points paid so far">
        <h2 className="mkp-h2">Paid so far</h2>
        {info && info.days.length === 0 && <p className="mkp-none">No points have been paid yet.</p>}
        {info?.days.map((d) => (
          <div key={d.date} className="mt-5">
            <h3 className="mkp-h3">{d.date}</h3>
            <table className="mkp-table !mt-1">
              <tbody>
                {d.rows.map((r) => (
                  <tr key={r.place}>
                    <td>{r.place}</td>
                    <td>{short(r.wallet)}</td>
                    <td className="r">+{r.amount}{r.bonus ? ` and ${r.bonus} for a streak` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>
    </div>
  );
}
