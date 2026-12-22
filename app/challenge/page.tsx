"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useWallet } from "@/components/useWallet";
import { signText } from "@/components/signing";
import { todayUTC } from "@/components/dailySalt";
import { COIN, PORTAL_STAKE, StakeSelector, WORTH } from "@/components/StakePanel";
import { challengeCreateMessage } from "@/lib/challenge-message";
import { fromRoomCode } from "@/lib/roomCode";
import { useFriends } from "@/components/useFriends";
import MyChallenges from "@/components/MyChallenges";
import ExampleDuel from "@/components/ExampleDuel";
import { rememberChallenge } from "@/lib/myChallenges";
import { shortWallet } from "@/lib/walletId";

export default function NewChallengePage() {
  const { address, error, busy, connect, disconnect } = useWallet();
  const router = useRouter();
  const [making, setMaking] = useState(false);
  const [msg, setMsg] = useState("");
  const [stake, setStake] = useState("0");
  const [duel, setDuel] = useState(true);
  const { call: friendCall } = useFriends(address, false);
  const [code, setCode] = useState("");
  const [friend, setFriend] = useState("");
  useEffect(() => { setFriend((new URLSearchParams(window.location.search).get("with") ?? "").toLowerCase()); }, []);
  const [codeErr, setCodeErr] = useState("");
  function join(e: React.FormEvent) {
    e.preventDefault();
    const id = fromRoomCode(code);
    if (!id) { setCodeErr("That code should be 12 letters and numbers, like A1B2-C3D4-E5F6."); return; }
    router.push(`/challenge/${id}`);
  }

  async function make() {
    if (!address) return;
    setMsg("");
    setMaking(true);
    let sig: string;
    try {
      sig = await signText(challengeCreateMessage(todayUTC()), address);
    } catch {
      setMsg("You closed the wallet request, so no race was made. Press the button to try again.");
      setMaking(false);
      return;
    }
    try {
      const r = await fetch("/api/challenge", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "create", address, signature: sig, duel, ...(stake === PORTAL_STAKE ? { stakePortal: true } : stake !== "0" ? { stakeTpot: stake } : {}) }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Could not make the race.");
      rememberChallenge(j.challenge.id, address, "creator");
      if (friend) await friendCall("invite", { name: friend, challengeId: j.challenge.id }); // tells them in their inbox
      router.push(`/challenge/${j.challenge.id}`);
    } catch (e) {
      setMsg(e instanceof Error && e.message ? e.message : "No connection. Check your internet and try again.");
      setMaking(false);
    }
  }

  return (
    <main className="mkp">
      <div className="mkp-in">
        {address && <div className="mkp-who"><span>{shortWallet(address)}</span><button type="button" onClick={disconnect}>Disconnect</button></div>}
        <section className="mkp-hero">
          <div className="mkp-hero-pic">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/makers/okada.webp" alt="" width={1080} height={1080} />
          </div>
          <div className="mkp-hero-txt">
            <h1 className="mkp-h1">{friend ? `Race @${friend}` : "Race a friend"}</h1>
            <p className="mkp-lead">Same hidden board, one try each. The faster clear wins, and hitting a mine loses.</p>
            {!address ? (
              <div className="mt-6">
                <button type="button" className="mkp-btn mkp-wide" onClick={connect} disabled={busy}>{busy ? "Waiting for your wallet…" : "Connect wallet to start"}</button>
                <p className="mkp-sm mt-3">The race uses your wallet to know who you are. Signing is free and sends no transaction.</p>
                {error && <p className="mkp-err mt-3" role="alert">{error}</p>}
              </div>
            ) : (
              <div className="mt-6">
                <div className="mkp-seg" role="group" aria-label="How to race">
                  <button type="button" aria-pressed={duel} onClick={() => setDuel(true)}>At the same time</button>
                  <button type="button" aria-pressed={!duel} onClick={() => setDuel(false)}>Any time</button>
                </div>
                <p className="mkp-line">{duel ? "3, 2, 1, go. You see each other's boards while you play." : "Each of you plays when you like. The link stays open for 24 hours."}</p>
                <StakeSelector value={stake} onChange={setStake} />
                {stake === PORTAL_STAKE ? <p className="mkp-sm mt-2">Each player hands one Portal to the game before playing. The winner gets both. You trust the game to hold them until the race ends, and each one goes back on a draw or a cancel.{WORTH}</p>
                  : stake !== "0" && <p className="mkp-sm mt-2">Each player puts up {stake} {COIN} before playing. The winner takes both.{WORTH}</p>}
                <button type="button" className="mkp-btn mkp-wide mt-4" onClick={make} disabled={making}>{making ? "Check your wallet…" : friend ? `Send @${friend} a race` : "Make a race link"}</button>
                {msg && <p className="mkp-err mt-3" role="alert">{msg}</p>}
              </div>
            )}
          </div>
        </section>

        <details className="mkp-more">
          <summary>Join with a code</summary>
          <div>
            <p className="mkp-p">Sitting next to a friend? Type the code from their screen, or scan it with your phone camera.</p>
            <form onSubmit={join} className="mkp-form max-w-[520px]">
              <input className="mkp-field uppercase" value={code} onChange={(e) => { setCode(e.target.value); setCodeErr(""); }} placeholder="A1B2-C3D4-E5F6" aria-label="Race code" autoCapitalize="characters" autoComplete="off" />
              <button type="submit" className="mkp-btn">Join</button>
            </form>
            {codeErr && <p className="mkp-err mt-3" role="alert">{codeErr}</p>}
          </div>
        </details>
        {address && <MyChallenges address={address} />}
        <ExampleDuel />
        <p className="mkp-p mt-8">Nobody to race? <Link href="/cotd" className="mkp-link">Play today&apos;s Portal</Link></p>
      </div>
    </main>
  );
}
