"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { chooseWalletKind, onNoWallet, onWalletQuestion } from "./walletChoice";

// Phone browsers cannot see a wallet app, so a phone needs different help from a computer.
const isPhone = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

export default function WalletPicker() {
  const [open, setOpen] = useState(false);
  const [none, setNone] = useState(false);
  useEffect(() => onWalletQuestion(setOpen), []);
  useEffect(() => onNoWallet(setNone), []);
  useEffect(() => {
    if (!open && !none) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { if (open) chooseWalletKind(null); setNone(false); } };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, none]);
  if (none) return <NoWallet onClose={() => setNone(false)} />;
  if (!open) return null;
  return (
    <div className="mkp-shade" onClick={() => chooseWalletKind(null)}>
      <div role="dialog" aria-modal="true" aria-label="Choose a wallet" className="mkp-dialog" onClick={(e) => e.stopPropagation()}>
        <h2 className="mkp-h2">Which wallet?</h2>
        <div className="mt-5 grid gap-3">
          <button type="button" autoFocus className="mkp-btn" onClick={() => chooseWalletKind("pot")}>Portaldot Wallet</button>
          <button type="button" className="mkp-btn" onClick={() => chooseWalletKind("eth")}>MetaMask or another 0x wallet</button>
          <button type="button" className="mkp-btn2" onClick={() => chooseWalletKind(null)}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

function NoWallet({ onClose }: { onClose: () => void }) {
  const phone = isPhone();
  const [note, setNote] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setNote("Link copied. Paste it in your wallet app's browser.");
    } catch {
      setNote(window.location.href);
    }
  }
  return (
    <div className="mkp-shade" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="mkp-nowallet" className="mkp-dialog" onClick={(e) => e.stopPropagation()}>
        <h2 id="mkp-nowallet" className="mkp-h2">{phone ? "Open this page in your wallet app's browser" : "No wallet in this browser"}</h2>
        <p className="mkp-p mt-3">{phone
          ? "This browser can't see your wallet app. Copy the link, open your wallet app, find its browser and paste the link there."
          : "Install Portaldot Wallet, MetaMask, SubWallet or Talisman, refresh this page, then connect again."}</p>
        <div className={`mt-5 grid gap-3 ${phone ? "grid-cols-2" : ""}`}>
          {phone && <button type="button" autoFocus className="mkp-btn mkp-half" onClick={copy}>Copy link</button>}
          <Link href="/try" className={`mkp-btn ${phone ? "mkp-half mkp-light" : ""}`} onClick={onClose}>Play without a wallet</Link>
        </div>
        {note && <p className="mkp-sm mt-3 break-all" role="status">{note}</p>}
        <button type="button" autoFocus={!phone} className="mkp-btn2 mkp-wide mt-3" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
