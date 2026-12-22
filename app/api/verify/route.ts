import { NextResponse } from "next/server";
import { PORTAL_SUPPLY, PORTALDOT_RPC } from "../../../lib/types";
import { dailyCommit, getDailySalt, isValidDate, utcToday } from "../../../lib/salt";
import { triesClosed } from "../../../lib/cotd";
import { findCommit } from "../../../lib/commits";
import { fingerprintOfTx, readLedgerDay } from "../../../lib/ledger";
import { readStoredRandom, usesChainRandom } from "../../../lib/chainRandom";
import { getStore } from "../../../lib/records";
import { getPortalMeta } from "../_deps";

export const dynamic = "force-dynamic";

async function rpc(method: string, params: unknown[]) {
  const r = await fetch(PORTALDOT_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(8000),
  });
  return (await r.json()).result;
}

type Chain = { found: boolean; data?: string; from?: string; to?: string; timestamp?: number; txHash?: string; block?: number; error?: string };

// Everything the /verify page needs: the Portal's art data, the revealed salt (finished days only),
// and what Portaldot says was posted for that day. The page does the maths itself in the browser.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const tokenId = Number(q.get("token"));
  const date = q.get("date") ?? "";
  if (!Number.isInteger(tokenId) || tokenId < 1 || tokenId > PORTAL_SUPPLY)
    return NextResponse.json({ error: `Pick a Portal number from 1 to ${PORTAL_SUPPLY}.` }, { status: 400 });
  if (!isValidDate(date)) return NextResponse.json({ error: "Use a date like 2026-10-20." }, { status: 400 });
  if (date > utcToday()) return NextResponse.json({ error: "That day has not started yet." }, { status: 400 });

  const revealed = triesClosed(date, Date.now());
  const post = await findCommit(date);
  let chain: Chain = { found: false };
  if (post?.kind === "remark" && post.blockHash && post.index !== undefined) {
    // Posted as a built-in Portaldot remark: read the note straight from its block.
    try {
      const { getApi } = await import("../../../lib/native");
      const { readNativeNote } = await import("../../../lib/nativeNote");
      const api = await getApi();
      const note = await readNativeNote(api, post.blockHash, post.index);
      if (note) {
        const at = await api.at(post.blockHash);
        const now = Number((await at.query.timestamp.now()).toString());
        chain = { found: true, data: note.text, from: note.sender, timestamp: Math.floor(now / 1000), txHash: post.txHash ?? undefined, block: post.block };
      } else chain = { found: false, txHash: post.txHash ?? undefined, error: "Portaldot did not return that note." };
    } catch {
      chain = { found: false, txHash: post.txHash ?? undefined, error: "Could not reach Portaldot just now." };
    }
  } else if (post?.txHash) {
    try {
      const tx = await rpc("eth_getTransactionByHash", [post.txHash]);
      if (tx?.blockNumber) {
        const block = await rpc("eth_getBlockByNumber", [tx.blockNumber, false]);
        chain = { found: true, data: fingerprintOfTx(tx.input, tx.to), from: tx.from, to: tx.to, timestamp: Number(BigInt(block.timestamp)), txHash: post.txHash, block: Number(BigInt(tx.blockNumber)) };
      } else chain = { found: false, txHash: post.txHash, error: "Portaldot did not return that transaction." };
    } catch {
      chain = { found: false, txHash: post.txHash, error: "Could not reach Portaldot just now." };
    }
  }
  let meta = null;
  try {
    meta = await getPortalMeta(tokenId);
  } catch {}
  const ledger = await readLedgerDay(date);
  const random = usesChainRandom(date) ? await readStoredRandom(date) : undefined;
  // The day's winner, with the ledger call that recorded them, once the award job has run for that day.
  let winner: { tokenId: number; wallet: string; ledgerTx: string } | null = null;
  try {
    const claim = (await getStore().claimList()).find((c) => c.date === date && c.ledgerTx);
    if (claim?.ledgerTx) winner = { tokenId: claim.tokenId, wallet: claim.wallet, ledgerTx: claim.ledgerTx };
  } catch {}
  return NextResponse.json(
    { tokenId, date, revealed, commit: dailyCommit(date), salt: revealed ? getDailySalt(date) : null, meta, chain, ledger, chainRandom: random?.value ?? null, randomInfo: random ?? null, winner },
    { headers: { "Cache-Control": "no-store" } },
  );
}
