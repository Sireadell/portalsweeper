"use client";
import { useCallback, useEffect, useState } from "react";
import { useWallet } from "./useWallet";
import { IBRIDGE_HISTORY_URL, IBRIDGE_URL, potAddress } from "@/lib/pot";
import { isAccountKey } from "@/lib/walletId";

export default function PotPanel() {
  const { address, error, busy, connect } = useWallet();
  const [pot, setPot] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    if (!address) return;
    setState("loading");
    try {
      const r = await fetch(`/api/pot?address=${address}`, { cache: "no-store" });
      if (!r.ok) throw new Error("load");
      setPot((await r.json()).pot);
      setState("ready");
    } catch {
      setState("failed");
    }
  }, [address]);
  useEffect(() => { setNote(""); load(); }, [load]);

  const mine = address ? potAddress(address) : null;
  async function copy() {
    if (!mine) return;
    try {
      await navigator.clipboard.writeText(mine);
      setNote("Address copied.");
    } catch {
      setNote("Copying is blocked here. Press and hold the address to copy it.");
    }
  }

  return (
    <>
      <section className="mkp-sec" aria-labelledby="pot-address">
        <h2 id="pot-address" className="mkp-h2">Your Portaldot address</h2>
        {!mine ? (
          <>
            <p className="mkp-p mt-3">Connect your wallet to see the address that receives your POT.</p>
            <button type="button" className="mkp-btn mt-5" onClick={connect} disabled={busy}>{busy ? "Connecting" : "Connect wallet"}</button>
            {error && <p className="mkp-err mt-3" role="alert">{error}</p>}
          </>
        ) : (
          <>
            <p className="mt-3 select-all break-all text-[17px] font-semibold leading-relaxed" data-testid="pot-address">{mine}</p>
            {!isAccountKey(address!) && (
              <p className="mkp-p mt-2">This is your 0x wallet written the Portaldot way. POT sent here shows up in the wallet you connected, less the 0.1 POT that Portaldot keeps to hold the account open.</p>
            )}
            <div className="mkp-acts mt-4">
              <button type="button" className="mkp-btn2" onClick={copy}>Copy address</button>
              <button type="button" className="mkp-btn2" onClick={load} disabled={state === "loading"}>Check balance</button>
            </div>
            <p className="mkp-p mt-3" role="status">
              {state === "loading" ? "Reading your balance." : state === "failed" ? "Couldn't read your balance. Try again in a moment." : <>You have <b>{pot} POT</b> on Portaldot.</>}
              {note && <> {note}</>}
            </p>
          </>
        )}
      </section>

      <section className="mkp-sec" aria-labelledby="pot-steps">
        <h2 id="pot-steps" className="mkp-h2">Bring POT over from BSC</h2>
        <ol className="mkp-list">
          <li><span><b>1. Open iBridge</b><small>It is Portaldot&apos;s own bridge. Connect the BSC wallet that holds your WPOT, and Portaldot Wallet.</small></span></li>
          <li><span><b>2. Paste your Portaldot address</b><small>Check the first and last letters. A transfer can&apos;t be undone.</small></span></li>
          <li><span><b>3. Send a small amount first</b><small>Make it more than 0.1 POT, because Portaldot keeps 0.1 to hold an account open. You also need a little BNB for the fee iBridge shows you.</small></span></li>
          <li><span><b>4. Come back and check your balance</b><small>If it hasn&apos;t arrived, look it up in your iBridge history.</small></span></li>
        </ol>
        <div className="mkp-acts mt-5">
          <a className="mkp-btn" href={IBRIDGE_URL} target="_blank" rel="noopener noreferrer">Open iBridge</a>
          <a className="mkp-btn2" href={IBRIDGE_HISTORY_URL} target="_blank" rel="noopener noreferrer">iBridge history</a>
        </div>
        <p className="mkp-sm mt-4">iBridge opens in a new tab. Portalsweeper never handles your transfer.</p>
      </section>
    </>
  );
}
