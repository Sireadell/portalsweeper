"use client";
import { useEffect, useState } from "react";
import { checkProof, type ProofCheck, type ProofInput, type ProofVerdict } from "@/lib/proof";
import { shortFingerprint } from "@/lib/share";
import type { Board, PortalMeta } from "@/lib/types";
import { PORTALDOT_RPC, blockLink } from "@/lib/types";
import { isWallet } from "@/lib/walletId";

type LedgerInfo = { address: string; revealed: boolean; chainRandom: string | null; randomBlock: number | null } | null;
type RandomInfo = { value: string; block: number; epoch: number; commitBlock: number } | null;
type WinnerInfo = { tokenId: number; wallet: string; ledgerTx: string } | null;
type Api = ProofInput & { tokenId: number; revealed: boolean; ledger?: LedgerInfo; randomInfo?: RandomInfo; winner?: WinnerInfo };
type Result = { verdict: ProofVerdict; headline: string; checks: ProofCheck[]; board?: Board; api: Api };

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const today = () => iso(Date.now());
const yesterday = () => iso(Date.now() - 86_400_000);

// A plain note carries the fingerprint as its data. A call to the daily ledger (selector, day, fingerprint) carries it as the last 32 bytes.
const fingerprintOf = (input: string) => (/^0x[0-9a-fA-F]{136}$/.test(input) ? `0x${input.slice(-64)}` : input);

// Ask Portaldot directly from this browser, so the answer does not rely on our server.
async function readChain(hash: string, fallback: Api["chain"]): Promise<Api["chain"]> {
  try {
    const call = async (method: string, params: unknown[]) =>
      (await (await fetch(PORTALDOT_RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json()).result;
    const tx = await call("eth_getTransactionByHash", [hash]);
    const block = await call("eth_getBlockByNumber", [tx.blockNumber, false]);
    return { found: true, data: fingerprintOf(tx.input), timestamp: Number(BigInt(block.timestamp)), txHash: hash, block: Number(BigInt(tx.blockNumber)) };
  } catch {
    return fallback;
  }
}

async function getApi(token: string, date: string): Promise<Api> {
  const res = await fetch(`/api/verify?token=${encodeURIComponent(token)}&date=${encodeURIComponent(date)}`);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? "Something went wrong.");
  return body as Api & { meta: PortalMeta | null };
}

const COLORS = { pass: "#8FE3A6", fail: "#FF9C93", wait: "#FFC930", partial: "#FFC930" } as const;
const MARK = { pass: "M4 12.5l5 5L20 6.500", fail: "M5 5l14 14M19 5L5 19", wait: "M12 5v8M12 18v1", partial: "M12 5v8M12 18v1" } as const;
const mono = { fontFamily: "ui-monospace, monospace", wordBreak: "break-all" } as const;

const Mark = ({ state, size = 18 }: { state: keyof typeof MARK; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className="mt-[3px] shrink-0" fill="none" stroke={COLORS[state]} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={MARK[state]} /></svg>
);

function StepHead({ n, title }: { n: number; title: string }) {
  return <h2 className="mkp-h2"><span className="mkp-a mr-2">{n}</span>{title}</h2>;
}

export default function ProofSteps() {
  const [now, setNow] = useState<Api | null>(null);
  const [nowErr, setNowErr] = useState("");
  const [token, setToken] = useState("1");
  const [date, setDate] = useState(yesterday());
  const [wallet, setWallet] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [out, setOut] = useState<Result | null>(null);

  useEffect(() => {
    getApi("1", today())
      .then(async (a) => setNow({ ...a, chain: a.chain.txHash ? await readChain(a.chain.txHash, a.chain) : a.chain }))
      .catch((e) => setNowErr(e instanceof Error ? e.message : "Could not load today's fingerprint."));
  }, []);

  async function go() {
    setBusy(true);
    setErr("");
    setOut(null);
    try {
      const api = await getApi(token.trim(), date);
      const chain = api.chain.txHash ? await readChain(api.chain.txHash, api.chain) : api.chain;
      const w = wallet.trim();
      if (w && !isWallet(w)) throw new Error("A wallet looks like 0x followed by 40 letters and numbers (64 for Portaldot Wallet).");
      const full = { ...api, chain, wallet: w || null };
      setOut({ ...checkProof(full), api: full });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const card = "mkp-sec";
  const nowOk = now && now.chain.found && now.chain.data?.toLowerCase() === now.commit.toLowerCase();

  return (
    <div>
      <section className={card}>
        <StepHead n={1} title="See today's fingerprint" />
        <p className="mkp-p mt-2">Posted on Portaldot each morning. It locks in today's secret before anyone plays.</p>
        {nowErr && <p className="mkp-err mt-3" role="alert">{nowErr}</p>}
        {!now && !nowErr && <p className="mkp-p mt-3">Loading…</p>}
        {now && (
          <div className="mkp-sm mt-3 space-y-2">
            <p>Day {now.date} (UTC)</p>
            <p style={mono}>{now.commit}</p>
            {now.chain.txHash ? (
              <p>
                <span style={{ color: nowOk ? COLORS.pass : COLORS.fail }}>{nowOk ? "The same fingerprint is on Portaldot. " : "Portaldot shows a different value. "}</span>
                {now.chain.block ? (
                  <a className="underline" href={blockLink(now.chain.block)} target="_blank" rel="noreferrer">Open block {now.chain.block} ({shortFingerprint(now.chain.txHash)})</a>
                ) : (
                  <span style={mono}>{shortFingerprint(now.chain.txHash)}</span>
                )}
              </p>
            ) : (
              <p style={{ color: COLORS.wait }}>Not posted on Portaldot yet for today. The fingerprint above is the one this site shows now. Step 2 works on any earlier day.</p>
            )}
          </div>
        )}
      </section>

      <section className={card}>
        <StepHead n={2} title="Pick a past day and a Portal" />
        <p className="mkp-p mt-2">Your browser takes that day's secret and builds the board again from scratch. Yesterday can be checked from 00:10 UTC.</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="mkp-sm grid gap-1">
            Portal number
            <input className="mkp-field !w-32" inputMode="numeric" value={token} onChange={(e) => setToken(e.target.value)} />
          </label>
          <label className="mkp-sm grid gap-1">
            Day (UTC)
            <input className="mkp-field !w-48" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="mkp-sm grid gap-1">
            Wallet (only for a ranked try)
            <input className="mkp-field !w-64 max-w-full" placeholder="0x... or leave empty" value={wallet} onChange={(e) => setWallet(e.target.value)} />
          </label>
          <button type="button" onClick={go} disabled={busy} className="mkp-btn max-sm:w-full">
            {busy ? "Checking…" : "Check this board"}
          </button>
        </div>
        {err && <p className="mkp-err mt-3" role="alert">{err}</p>}
      </section>

      <section className={card} aria-live="polite">
        <StepHead n={3} title="Match or mismatch" />
        {!out && <p className="mkp-p mt-2">The answer shows here after step 2.</p>}
        {out && (
          <>
            <div className="mt-3 flex items-center gap-3">
              <Mark state={out.verdict} size={34} />
              <p className="mkp-h3">{out.headline}</p>
            </div>
            <ul className="mkp-p mt-4 grid gap-3">
              {out.checks.map((c) => (
                <li key={c.label} className="flex gap-2">
                  <Mark state={c.state} />
                  <span><b>{c.label}.</b> {c.note}</span>
                </li>
              ))}
            </ul>
            <dl className="mkp-sm mt-5 grid gap-1">
              <div><dt className="inline">Fingerprint: </dt><dd className="inline" style={mono}>{out.api.commit}</dd></div>
              {out.api.salt && <div><dt className="inline">Secret: </dt><dd className="inline" style={mono}>{out.api.salt}</dd></div>}
              {out.api.chain.txHash && (
                <div><dt className="inline">Portaldot post: </dt><dd className="inline" style={mono}>{out.api.chain.block ? <a className="underline" href={blockLink(out.api.chain.block)} target="_blank" rel="noreferrer">{shortFingerprint(out.api.chain.txHash)} (block {out.api.chain.block})</a> : shortFingerprint(out.api.chain.txHash)}</dd></div>
              )}
            </dl>
            {(out.api.ledger || out.api.randomInfo || out.api.winner) && (
              <div className="mkp-sm mt-5">
                <p className="mkp-h3 text-white">On the Portaldot ledger contract</p>
                <dl className="mt-2 grid gap-1">
                  {out.api.ledger && (
                    <>
                      <div><dt className="inline">Ledger contract: </dt><dd className="inline" style={mono}>{out.api.ledger.address}</dd></div>
                      <div>
                        <dt className="inline">Secret checked by the contract: </dt>
                        <dd className="inline" style={{ color: out.api.ledger.revealed ? COLORS.pass : COLORS.wait }}>{out.api.ledger.revealed ? "yes, the contract accepted the secret" : "not yet, the secret has not opened"}</dd>
                      </div>
                    </>
                  )}
                  {out.api.randomInfo && (
                    <div>
                      <dt className="inline">Chain random number: </dt>
                      <dd className="inline" style={mono}>{shortFingerprint(out.api.randomInfo.value)}</dd>
                      <dd className="inline"> read from <a className="underline" href={blockLink(out.api.randomInfo.block)} target="_blank" rel="noreferrer">block {out.api.randomInfo.block}</a>, after the fingerprint was posted in block {out.api.randomInfo.commitBlock}</dd>
                    </div>
                  )}
                  {out.api.winner && (
                    <div>
                      <dt className="inline">Winner record: </dt>
                      <dd className="inline">Portal #{out.api.winner.tokenId} to <span style={mono}>{shortFingerprint(out.api.winner.wallet)}</span>, with the fingerprint of their move log, in transaction <span style={mono}>{shortFingerprint(out.api.winner.ledgerTx)}</span></dd>
                    </div>
                  )}
                </dl>
              </div>
            )}
            {out.board && (
              <div className="mt-4">
                <p className="mkp-sm mb-2">Mine layout for Portal #{out.api.tokenId} on {out.api.date} (● is a mine, numbers count mines next to a square):</p>
                <div style={{ display: "grid", gridTemplateColumns: `repeat(${out.board.cols}, minmax(0, 26px))`, gap: 2 }}>
                  {out.board.cells.map((c, i) => (
                    <div key={i} style={{ aspectRatio: "1", display: "grid", placeItems: "center", fontSize: 11, borderRadius: 4, background: c.mine ? "#B8322A" : "rgba(255,255,255,0.09)", color: "#fff" }}>
                      {c.mine ? "●" : c.adj > 0 ? c.adj : ""}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <section className="mkp-sec">
        <h2 className="mkp-h2">What this proves</h2>
        <p className="mkp-p mt-2">The day's secret was locked on Portaldot before the day ended, and every board that day was built from that same secret. Nobody, including us, can quietly change a board afterwards.</p>
      </section>
    </div>
  );
}
