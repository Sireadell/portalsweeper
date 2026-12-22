"use client";
import Link from "next/link";
import { useState } from "react";
import { useWallet } from "./useWallet";
import { useFriends } from "./useFriends";
import { toRoomCode } from "@/lib/roomCode";
import { shortWallet } from "@/lib/walletId";

// Username, friends, requests and challenge invites. Needs a wallet only to prove who you are (free, no transaction).
export default function FriendsPanel() {
  const { address, error: walletError, busy: walletBusy, connect, disconnect } = useWallet();
  const { me, error, busy, call } = useFriends(address);
  const [name, setName] = useState("");
  const [find, setFind] = useState("");
  const [note, setNote] = useState("");

  if (!address)
    return (
      <section className="mkp-hero">
        <div className="mkp-hero-pic">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/makers/drummer.webp" alt="" width={1080} height={1080} />
        </div>
        <div className="mkp-hero-txt">
          <h1 className="mkp-h1">Friends</h1>
          <p className="mkp-lead">Add people by username and send them a race. It waits for them here.</p>
          <button type="button" className="mkp-btn mkp-wide mt-6" onClick={connect} disabled={walletBusy}>{walletBusy ? "Waiting for your wallet…" : "Connect wallet to start"}</button>
          <p className="mkp-sm mt-3">Signing is free and sends no transaction.</p>
          {walletError && <p className="mkp-err mt-3" role="alert">{walletError}</p>}
        </div>
      </section>
    );

  if (!me) return <><h1 className="mkp-h1">Friends</h1><p className="mkp-lead" role="status">{error || "Check your wallet to sign in…"}</p></>;

  async function claim(e: React.FormEvent) {
    e.preventDefault();
    if (await call("claim", { name })) setName("");
  }
  async function ask(e: React.FormEvent) {
    e.preventDefault();
    const ok = await call("request", { name: find });
    if (ok) { setNote(`Request sent to ${find.replace(/^@/, "").toLowerCase()}. They see it next time they open Friends.`); setFind(""); }
  }

  return (
    <div className="mkp-s">
      <div className="mkp-who"><span>{shortWallet(address)}</span><button type="button" onClick={disconnect}>Disconnect</button></div>
      <h1 className="mkp-h1">Friends</h1>
      {me.username && <p className="mkp-lead">You are <b className="text-white">@{me.username}</b>. Friends add you by that name.</p>}
      {error && <p className="mkp-err mt-3" role="alert">{error}</p>}

      {!me.username ? (
        <form onSubmit={claim} className="mkp-step">
          <h2 className="mkp-h2">Choose your username</h2>
          <p className="mkp-p mt-2">3 to 16 letters, numbers or underscores. You pick it once and it can&apos;t be changed.</p>
          <div className="mkp-form">
            <input className="mkp-field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Username" aria-label="Username" autoCapitalize="none" autoComplete="off" maxLength={17} />
            <button type="submit" className="mkp-btn" disabled={busy}>Save</button>
          </div>
        </form>
      ) : (
        <>
          <section className="mkp-sec" aria-label="Invites">
            <h2 className="mkp-h2">Races waiting for you</h2>
            {me.invites.length === 0 ? (
              <p className="mkp-none">None right now.</p>
            ) : (
              <ul className="mkp-list">
                {me.invites.map((i) => (
                  <li key={i.challengeId}>
                    <span className="min-w-0"><b>@{i.fromName}</b><small>{toRoomCode(i.challengeId)}</small></span>
                    <span className="flex shrink-0 gap-2">
                      <Link href={`/challenge/${i.challengeId}`} className="mkp-btn mkp-sq">Race</Link>
                      <button type="button" className="mkp-btn2" onClick={() => call("dismiss", { challengeId: i.challengeId })}>Dismiss</button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {me.requests.length > 0 && (
            <section className="mkp-sec" aria-label="Friend requests">
              <h2 className="mkp-h2">Friend requests</h2>
              <ul className="mkp-list">
                {me.requests.map((p) => (
                  <li key={p.wallet}>
                    <b className="min-w-0 truncate">@{p.name}</b>
                    <span className="flex shrink-0 gap-2">
                      <button type="button" className="mkp-btn mkp-sq" onClick={() => call("accept", { name: p.name })}>Accept</button>
                      <button type="button" className="mkp-btn2" onClick={() => call("decline", { name: p.name })}>Decline</button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="mkp-sec" aria-label="Friends">
            <h2 className="mkp-h2">Your friends</h2>
            {me.friends.length === 0 ? (
              <p className="mkp-none">Nobody yet. Add someone by their username.</p>
            ) : (
              <ul className="mkp-list">
                {me.friends.map((p) => (
                  <li key={p.wallet}>
                    <b className="min-w-0 truncate">@{p.name}</b>
                    <span className="flex shrink-0 gap-2">
                      <Link href={`/challenge?with=${encodeURIComponent(p.name)}`} className="mkp-btn mkp-sq">Race</Link>
                      <button type="button" className="mkp-btn2" onClick={() => call("remove", { name: p.name })} aria-label={`Remove ${p.name}`}>Remove</button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <form onSubmit={ask} className="mkp-form">
              <input className="mkp-field" value={find} onChange={(e) => { setFind(e.target.value); setNote(""); }} placeholder="Friend's username" aria-label="Friend's username" autoCapitalize="none" autoComplete="off" />
              <button type="submit" className="mkp-btn2" disabled={busy || !find.trim()}>Add</button>
            </form>
            {note && <p className="mkp-sm mt-3" role="status">{note}</p>}
          </section>
        </>
      )}
    </div>
  );
}
