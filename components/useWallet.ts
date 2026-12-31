"use client";
import { useCallback, useEffect, useState } from "react";
import { createWalletClient, custom, type EIP1193Provider } from "viem";
import { PORTALDOT_CHAIN_ID } from "@/lib/types";
import { portaldot } from "@/lib/portaldot";
import { isAccountKey } from "@/lib/walletId";
import { hasPotWallet, potAccount } from "./potWallet";
import { askWalletKind, showNoWalletHelp } from "./walletChoice";

declare global {
  interface Window { ethereum?: EIP1193Provider }
}

const KEY = "portalsweeper:wallet-connected";
// The top bar and the page each use this hook, so a connect or disconnect in one is told to the others.
const CHANGED = "portalsweeper:wallet-changed";
const tell = (a: string | null) => window.dispatchEvent(new CustomEvent(CHANGED, { detail: a }));

export function useWallet() {
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const on = (e: Event) => setAddress((e as CustomEvent<string | null>).detail);
    window.addEventListener(CHANGED, on);
    return () => window.removeEventListener(CHANGED, on);
  }, []);

  // Connected on another page of this visit? Pick the same account up again without asking, so the wallet
  // does not have to be connected twice (for example right after making a challenge).
  useEffect(() => {
    let flagged = false;
    try { flagged = sessionStorage.getItem(KEY) === "1"; } catch { /* storage may be blocked */ }
    let saved: string | null = null;
    try { saved = sessionStorage.getItem(KEY); } catch { /* storage may be blocked */ }
    let live = true;
    if (saved && isAccountKey(saved)) {
      // Browser add-ons can arrive a moment after the page.
      const t = setTimeout(() => { potAccount(saved).then((a) => { if (live && a === saved) setAddress(a); }).catch(() => {}); }, 300);
      return () => { live = false; clearTimeout(t); };
    }
    const eth = window.ethereum;
    if (!flagged || !eth) return;
    Promise.resolve(eth.request({ method: "eth_accounts" })).then((accts) => {
      const a = (accts as string[] | undefined)?.[0];
      if (live && a) setAddress(a);
    }).catch(() => { /* leave it disconnected */ });
    return () => { live = false; };
  }, []);

  const connect = useCallback(async () => {
    setError(null);
    // Given back to the caller, so a button can carry on only when the connect worked.
    let connected: string | null = null;
    const eth = typeof window !== "undefined" ? window.ethereum : undefined;
    const pot = hasPotWallet();
    if (!eth && !pot) {
      setError("No wallet found in this browser. Install Portaldot Wallet, MetaMask, SubWallet or Talisman, or use Pick a Portal, which needs no wallet.");
      showNoWalletHelp();
      return null;
    }
    const kind = eth && pot ? await askWalletKind() : pot ? "pot" : "eth";
    if (!kind) return null;
    setBusy(true);
    if (kind === "pot" || !eth) {
      try {
        const key = await potAccount();
        tell(key);
        connected = key;
        try { sessionStorage.setItem(KEY, key); } catch { /* fine */ }
      } catch (e) {
        setError(e instanceof Error && e.message === "NO_ACCOUNT" ? "Portaldot Wallet shared no account. Make one in the wallet, allow this site, then press Connect again." : "Could not connect to Portaldot Wallet. Allow this site in the wallet and try again.");
      } finally {
        setBusy(false);
      }
      return connected;
    }
    try {
      const client = createWalletClient({ chain: portaldot, transport: custom(eth) });
      const [addr] = await client.requestAddresses();
      const current = await client.getChainId();
      if (current !== PORTALDOT_CHAIN_ID) {
        try {
          await client.switchChain({ id: PORTALDOT_CHAIN_ID });
        } catch {
          await client.addChain({ chain: portaldot });
          await client.switchChain({ id: PORTALDOT_CHAIN_ID });
        }
      }
      tell(addr);
      connected = addr;
      try { sessionStorage.setItem(KEY, "1"); } catch { /* fine */ }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      setError(/reject|denied/i.test(msg) ? "You closed the wallet request. Press Connect to try again." : "Could not connect. Check your wallet and try again.");
    } finally {
      setBusy(false);
    }
    return connected;
  }, []);

  return { address, error, busy, connect, disconnect: () => { try { sessionStorage.removeItem(KEY); } catch { /* fine */ } tell(null); } };
}
