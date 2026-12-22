"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PORTAL_SUPPLY } from "@/lib/types";

// "Type any Portal number" box on the home page. It opens that Portal on the try page, no wallet.
export default function QuickPlay() {
  const router = useRouter();
  const [v, setV] = useState("7");
  const [err, setErr] = useState("");
  function go(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > PORTAL_SUPPLY) { setErr(`Type a number from 1 to ${PORTAL_SUPPLY}.`); return; }
    router.push(`/try?id=${n}`);
  }
  function random() {
    router.push(`/try?id=${1 + Math.floor(Math.random() * PORTAL_SUPPLY)}`);
  }
  return (
    <form onSubmit={go} className="mkh-quick">
      <label>
        <span>Portal number, 1 to {PORTAL_SUPPLY}</span>
        <input inputMode="numeric" aria-label="Portal number" value={v} placeholder="7"
          onChange={(e) => { setErr(""); setV(e.target.value.replace(/\D/g, "").slice(0, 4)); }} />
      </label>
      <button type="submit" className="mkh-btn">Try it</button>
      <button type="button" onClick={random} className="mkh-btn mkh-btn-q" aria-label="Play a random Portal">Surprise me</button>
      {err && <p className="mkh-err" role="alert">{err}</p>}
    </form>
  );
}
