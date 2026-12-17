"use client";
import { useEffect, useState } from "react";
import { chooseWalletKind, onWalletQuestion } from "./walletChoice";

export default function WalletPicker() {
  const [open, setOpen] = useState(false);
  useEffect(() => onWalletQuestion(setOpen), []);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") chooseWalletKind(null); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => chooseWalletKind(null)}>
      <div role="dialog" aria-modal="true" aria-label="Choose a wallet" className="w-full max-w-xs border border-white/20 bg-[#14110F] p-5" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-white">Which wallet?</h2>
        <div className="mt-4 flex flex-col gap-3">
          <button autoFocus className="btn-main" onClick={() => chooseWalletKind("pot")}>Portaldot Wallet</button>
          <button className="btn-main" onClick={() => chooseWalletKind("eth")}>MetaMask or another 0x wallet</button>
          <button className="btn-ghost" onClick={() => chooseWalletKind(null)}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
