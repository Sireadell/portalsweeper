import { NextResponse } from "next/server";
import { createPublicClient, createWalletClient, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { portaldot as chain } from "@/lib/portaldot";
import { addDays, dailyCommit, utcToday } from "@/lib/salt";
import { commitToLedger, ledgerAddress, readLedgerDay, revealToLedger } from "@/lib/ledger";
import { findCommit, saveStoredPost } from "@/lib/commits";
import { triesClosed } from "@/lib/cotd";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Called once a day by the Vercel timer (vercel.json). Posts the day's fingerprint to Portaldot from the
// small poster wallet and remembers the transaction so /verify can show it.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });

  // ?ahead=1 posts tomorrow's fingerprint, so the chain can make its random number for that day before play starts.
  const date = new URL(req.url).searchParams.get("ahead") === "1" ? addDays(utcToday(), 1) : utcToday();
  const existing = await findCommit(date);
  if (existing?.txHash) return NextResponse.json({ ok: true, already: true, date, txHash: existing.txHash });

  // With NOTE_POSTER_MNEMONIC set, the fingerprint goes out as a built-in Portaldot remark: no contract and no 0x wallet.
  const noteMnemonic = process.env.NOTE_POSTER_MNEMONIC?.trim();
  if (noteMnemonic) {
    try {
      const { Keyring } = await import("@polkadot/keyring");
      const { cryptoWaitReady } = await import("@polkadot/util-crypto");
      const { getApi } = await import("@/lib/native");
      const { postNativeNote } = await import("@/lib/nativeNote");
      await cryptoWaitReady();
      const pair = new Keyring({ type: "sr25519", ss58Format: 42 }).addFromUri(noteMnemonic);
      const commit = dailyCommit(date);
      const note = await postNativeNote(await getApi(), pair, commit);
      const saved = await saveStoredPost({ date, commit, txHash: note.txHash, block: note.blockNumber, kind: "remark", blockHash: note.blockHash, index: note.index });
      return NextResponse.json({ ok: true, date, kind: "remark", txHash: note.txHash, block: note.blockNumber, blockHash: note.blockHash, index: note.index, saved });
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : "Failed." }, { status: 500 });
    }
  }

  const key = process.env.POSTER_PRIVATE_KEY;
  if (!key) return NextResponse.json({ error: "No poster wallet is set up on the server." }, { status: 500 });

  const account = privateKeyToAccount((key.trim().startsWith("0x") ? key.trim() : `0x${key.trim()}`) as Hex);
  const pub = createPublicClient({ chain, transport: http() });
  const wallet = createWalletClient({ account, chain, transport: http() });

  try {
    if ((await pub.getBalance({ address: account.address })) === 0n)
      return NextResponse.json({ error: `The poster wallet ${account.address} has no tPOT. Send it a little.` }, { status: 500 });
    const commit = dailyCommit(date);
    // With the ledger contract set up, the fingerprint goes there. If that is not set up, or the call fails,
    // the plain note below is sent as before, so a day is never left without a fingerprint on the chain.
    let hash: Hex | null = null;
    let kind: "note" | "ledger" = "note";
    if (ledgerAddress()) {
      try {
        hash = await commitToLedger(date, wallet, pub);
        if (hash) kind = "ledger";
      } catch {
        hash = null;
      }
    }
    if (!hash) {
      hash = await wallet.sendTransaction({ to: account.address, value: 0n, data: commit });
      const receipt = await pub.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") return NextResponse.json({ error: `The post failed: ${hash}` }, { status: 500 });
    }
    const block = Number((await pub.getTransactionReceipt({ hash })).blockNumber);
    const saved = await saveStoredPost({ date, commit, txHash: hash, block, kind });
    // Reveal the last finished day's secret to the contract, which checks it against that day's fingerprint. A day whose
    // tries can still be played is never revealed (with ?ahead=1 the day before `date` is today). Never blocks the post.
    let revealed: Hex | null = null;
    if (kind === "ledger") {
      try {
        const last = [addDays(date, -1), addDays(date, -2)].find((d) => triesClosed(d, Date.now()));
        const day = last ? await readLedgerDay(last, pub) : null;
        if (last && day?.commit && !day.revealed) revealed = await revealToLedger(last, wallet, pub);
      } catch {}
    }
    return NextResponse.json({ ok: true, date, kind, txHash: hash, block, saved, revealed });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed." }, { status: 500 });
  }
}
