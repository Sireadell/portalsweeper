"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useWallet } from "./useWallet";
import { signText } from "./signing";
import { redeemMessage } from "@/lib/redeemMessage";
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
  const have = info?.balance ?? 0;
  const price = info?.price ?? 100;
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
      else setMsg({ ok: true, text: `Portal #${body.portal} is now yours. ${price} points were spent.`, block: body.block });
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
            : `You have ${have} points. You need ${price}.`
          : closed
            ? "Swapping opens soon. Keep earning points."
          : full
            ? `Today's limit of ${info?.redeemsPerDay} redeems is used up. Try after midnight UTC.`
            : valid
              ? `Portal #${n} is free.`
              : "";
  const ladder = info?.ladder ?? [];
  const tier = (from: number, to: number) => (ladder[from] === ladder[to] ? `${ladder[from]}` : `${ladder[from]} to ${ladder[to]}`);

  return (
    <div className="mt-6 grid gap-4">
      <section className="card p-4" aria-label="Your points">
        <h2 className="text-[16px] font-bold text-white">Your points</h2>
        {!address ? (
          <div className="mt-3">
            <button className="btn-main" onClick={connect} disabled={connecting}>
              {connecting ? "Connecting…" : "Connect wallet"}
            </button>
            {walletError && <p className="mt-2 text-[13px] text-text2">{walletError}</p>}
          </div>
        ) : (
          <>
            <p className="mt-2 text-[28px] font-extrabold tabular-nums text-white">
              {info?.balance ?? "…"} <span className="text-[14px] font-semibold text-mute">of {price} for a Portal</span>
            </p>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-ink2" role="progressbar" aria-valuemin={0} aria-valuemax={price} aria-valuenow={Math.min(have, price)}>
              <div className="h-full rounded-full bg-portal" style={{ width: `${Math.min(100, (have / price) * 100)}%` }} />
            </div>
            <p className="mt-2 break-all text-[12px] text-mute">Wallet {short(address)}. Points are kept by the game and are added after midnight UTC.</p>
            {info && info.log.length > 0 && (
              <ul className="mt-3 space-y-1 text-[13px] text-text2">
                {info.log.map((l, i) => (
                  <li key={i}>
                    {l.date}: {"place" in l ? `place ${l.place}, +${l.amount}${l.bonus ? ` and +${l.bonus} streak bonus` : ""}` : `redeemed Portal #${l.redeemed}, -${l.spent}`}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <section className="card p-4" aria-label="Redeem a Portal">
        <h2 className="text-[16px] font-bold text-white">Swap {price} points for a Portal</h2>
        <p className="mt-1 text-[14px] text-text2">
          Pick a number from 1 to 500 that nobody owns yet. You sign one message in your wallet, which is free. We then take the {price} points and mint that Portal to your wallet.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="portal-pick">
            Portal number
          </label>
          <input
            id="portal-pick"
            inputMode="numeric"
            className="w-28 rounded-lg border border-edge bg-ink2 px-3 py-2 text-[16px] tabular-nums text-white"
            placeholder="1 to 500"
            value={pick}
            onChange={(e) => setPick(e.target.value.replace(/\D/g, "").slice(0, 3))}
          />
          <button className="btn-ghost" onClick={freePick} disabled={!info?.minted}>
            Pick a free one
          </button>
          <button className="btn-main" onClick={redeem} disabled={!address || !valid || isTaken || !enough || full || closed || working}>
            {working ? "Working…" : `Redeem ${price} points`}
          </button>
        </div>
        <p className="mt-2 text-[13px] text-text2" role="status">
          {status}
        </p>
        {msg && (
          <p className={`toast mt-2 ${msg.ok ? "" : "!border-red-400/50"}`} role="status">
            {msg.text}{" "}
            {msg.block ? (
              <a className="underline" href={blockLink(msg.block)} target="_blank" rel="noreferrer">
                See block {msg.block}
              </a>
            ) : null}
          </p>
        )}
        <p className="mt-2 text-[12px] text-mute">Redeems are limited to {info?.redeemsPerDay ?? 3} a day for now.</p>
      </section>

      <section className="card p-4" aria-label="How points are won">
        <h2 className="text-[16px] font-bold text-white">How points are won</h2>
        {ladder.length > 0 && (
          <p className="mt-1 text-[14px] text-text2">
            Portal of the day only, one ranked try per wallet. Fastest clear {ladder[0]}, second {ladder[1]}, third {ladder[2]}, places 4 to 10 get {tier(3, 9)}, places 11 to 30 get {tier(10, 29)}. Place on {info?.streakEvery} days in a row for {info?.streakBonus} more.
            A clear faster than 0.3 seconds per safe tile is held back for a look. From {info?.earlierTryNeededFrom} you also need a ranked day you cleared earlier.
          </p>
        )}
        {loadFailed && <p className="mt-2 text-[13px] text-text2">Could not load the latest results just now.</p>}
        {info && info.days.length === 0 && (
          <p className="mt-3 rounded-xl border border-dashed border-edge2 px-3 py-3 text-[14px] text-text2">No points have been paid yet. The first are paid just after midnight UTC.</p>
        )}
        {info?.days.map((d) => (
          <div key={d.date} className="mt-3 overflow-x-auto rounded-xl border border-edge bg-ink2">
            <div className="px-3 py-2 text-[13px] text-mute">{d.date}</div>
            <table className="w-full border-collapse text-[14px] tabular-nums">
              <tbody>
                {d.rows.map((r) => (
                  <tr key={r.place} className="border-t border-edge">
                    <td className="px-3 py-1.5 text-mute">#{r.place}</td>
                    <td className="px-3 py-1.5 text-white">{short(r.wallet)}</td>
                    <td className="px-3 py-1.5 text-right text-white">
                      +{r.amount}
                      {r.bonus ? ` +${r.bonus} streak` : ""}
                    </td>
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
