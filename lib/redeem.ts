// Redeem 1,000 SHARD for one Portal. The player signs a free message (no gas). The server checks it, then the
// issuer sends ONE transaction: take the 1,000 SHARD, burn it, mint the chosen Portal to the player, write its traits, write a note.
// If the player no longer holds 1,000 SHARD the take step fails and nothing else in the transaction happens.
import { keccak256, toBytes } from "viem";
import { PORTAL_SUPPLY } from "./types";
import { utcToday } from "./salt";
import { burnedKey } from "./shardAward";
import { REDEEM_PRICE, redeemMessage } from "./redeemMessage";
import type { Kv } from "./shardKv";
import { isWallet, recoverWallet } from "./walletId";

export { REDEEM_PRICE, redeemMessage };
export const REDEEMS_PER_DAY = 3; // limit while the game wallet pays for each Portal mint
export const SIGNATURE_WINDOW_MS = 10 * 60 * 1000;

const SEND_DEADLINE_MS = 50_000;
const withDeadline = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error("The chain timed out.")), ms))]);

// Redeems that were started but not finished. A cron settles them: if the wallet now owns the Portal it is done, if nobody does the points go back.
export const pendingKey = "redeem:pending";
export type Pending = { sh: string; wallet: string; portal: number; at: number; points: boolean };
const readPending = async (kv: Kv): Promise<Pending[]> => {
  try {
    return JSON.parse((await kv.get(pendingKey)) ?? "[]");
  } catch {
    return [];
  }
};
const addPending = async (kv: Kv, p: Pending) => kv.set(pendingKey, JSON.stringify([...(await readPending(kv)).filter((x) => x.sh !== p.sh), p].slice(-100)));
const removePending = async (kv: Kv, sh: string) => kv.set(pendingKey, JSON.stringify((await readPending(kv)).filter((x) => x.sh !== sh)));

export async function reconcileRedeems(
  deps: { kv: Kv; now?: () => number; portalOwner: (id: number) => Promise<string | null>; refund: (wallet: string, n: number) => Promise<void>; ownerIs?: (owner: string, wallet: string) => boolean },
  waitMs = 10 * 60 * 1000,
): Promise<{ done: number; refunded: number; waiting: number }> {
  const now = (deps.now ?? Date.now)();
  const out = { done: 0, refunded: 0, waiting: 0 };
  for (const p of await readPending(deps.kv)) {
    if (now - p.at < waitMs) {
      out.waiting++;
      continue;
    }
    const owner = (await deps.portalOwner(p.portal)) ?? null;
    const same = deps.ownerIs ?? ((o: string, w: string) => o.toLowerCase() === w.toLowerCase());
    if (owner && same(owner, p.wallet)) {
      await deps.kv.set(sigKey(p.sh), JSON.stringify({ state: "done", portal: p.portal, txHash: "", block: 0 }));
      out.done++;
    } else if (!owner) {
      // The marker makes sure the same redeem is never refunded twice, even if two runs overlap.
      if (p.points && (await deps.kv.setnx(`redeem:refunded:${p.sh}`, "1"))) await deps.refund(p.wallet, REDEEM_PRICE);
      await deps.kv.del(portalKey(p.portal));
      await deps.kv.del(sigKey(p.sh));
      await deps.kv.incrby(dayKey(utcToday(new Date(p.at))), -1);
      out.refunded++;
    } else {
      out.done++; // the Portal went to someone else: leave it and drop the entry
    }
    await removePending(deps.kv, p.sh);
  }
  return out;
}

export const sigHash = (signature: string) => keccak256(toBytes(signature.toLowerCase())).slice(0, 18); // short fingerprint for the note

export type RedeemDeps = {
  kv: Kv;
  now?: () => number;
  recover?: (message: string, signature: string) => Promise<string>;
  portalOwner: (id: number) => Promise<string | null>; // native owner, null when not minted
  shardBalance: (wallet: string) => Promise<number>;
  // Points mode: the balance is read from the app, and the points are taken before the Portal is sent (and given back if it fails).
  points?: { spend: (wallet: string, n: number) => Promise<boolean>; refund: (wallet: string, n: number) => Promise<void>; onDone?: (wallet: string, portal: number) => Promise<void> };
  send: (o: { wallet: string; portal: number; note: string }) => Promise<{ txHash: string; block: number }>;
};

export type RedeemResult =
  | { ok: true; portal: number; txHash: string; block: number; again?: boolean }
  | { ok: false; status: number; error: string };

const recoverDefault = recoverWallet;
const portalKey = (id: number) => `redeem:portal:${id}`;
const sigKey = (h: string) => `redeem:sig:${h}`;
const dayKey = (d: string) => `redeem:day:${d}`;
export const redeemLogKey = "redeem:log"; // JSON list of finished redeems, newest last

export type RedeemRecord = { portal: number; wallet: string; txHash: string; block: number; at: number };

export async function redeem(deps: RedeemDeps, input: { address: unknown; signature: unknown; portal: unknown; issuedAt: unknown }): Promise<RedeemResult> {
  const now = (deps.now ?? Date.now)();
  const portal = Number(input.portal);
  if (!Number.isInteger(portal) || portal < 1 || portal > PORTAL_SUPPLY) return { ok: false, status: 400, error: `Pick a Portal from 1 to ${PORTAL_SUPPLY}.` };
  if (typeof input.address !== "string" || !isWallet(input.address) || typeof input.signature !== "string")
    return { ok: false, status: 400, error: "Connect your wallet and sign to redeem." };
  const issuedAt = Number(input.issuedAt);
  if (!Number.isFinite(issuedAt) || Math.abs(now - issuedAt) > SIGNATURE_WINDOW_MS) return { ok: false, status: 400, error: "That signature is too old. Sign again." };

  let who: string;
  try {
    who = (await (deps.recover ?? recoverDefault)(redeemMessage(portal, issuedAt), input.signature)).toLowerCase();
  } catch {
    return { ok: false, status: 401, error: "Could not read that signature." };
  }
  if (who !== input.address.toLowerCase()) return { ok: false, status: 401, error: "That signature does not match your wallet." };

  // The same signature never works twice: a repeat gets the first answer back.
  const sh = sigHash(input.signature);
  if (!(await deps.kv.setnx(sigKey(sh), JSON.stringify({ state: "running", at: now })))) {
    const prev = JSON.parse((await deps.kv.get(sigKey(sh))) ?? "null") as { state: string; portal?: number; txHash?: string; block?: number } | null;
    if (prev?.state === "done" && prev.txHash) return { ok: true, portal: prev.portal ?? portal, txHash: prev.txHash, block: prev.block ?? 0, again: true };
    return { ok: false, status: 409, error: "That request is already being handled." };
  }
  const undo: (() => Promise<unknown>)[] = [() => deps.kv.del(sigKey(sh))];
  const fail = async (status: number, error: string): Promise<RedeemResult> => {
    for (const f of undo.reverse()) await f().catch(() => {});
    await removePending(deps.kv, sh).catch(() => {});
    return { ok: false, status, error };
  };

  try {
    // Daily limit.
    const day = utcToday(new Date(now));
    if ((await deps.kv.incrby(dayKey(day), 1)) > REDEEMS_PER_DAY) {
      await deps.kv.incrby(dayKey(day), -1);
      return await fail(429, `Only ${REDEEMS_PER_DAY} Portals can be redeemed a day for now. Try again after midnight UTC.`);
    }
    undo.push(() => deps.kv.incrby(dayKey(day), -1));

    // The Portal must be free: not minted, and not being redeemed by someone else right now.
    if (await deps.portalOwner(portal)) return await fail(409, `Portal #${portal} is already taken. Pick another.`);
    if (!(await deps.kv.setnx(portalKey(portal), who))) return await fail(409, `Portal #${portal} is being redeemed by someone else. Pick another.`);
    undo.push(() => deps.kv.del(portalKey(portal)));

    const unit = deps.points ? "points" : "SHARD";
    if ((await deps.shardBalance(who)) < REDEEM_PRICE) return await fail(402, `You need ${REDEEM_PRICE} ${unit} to redeem a Portal.`);
    if (deps.points) {
      const pts = deps.points;
      if (!(await pts.spend(who, REDEEM_PRICE))) return await fail(402, `You need ${REDEEM_PRICE.toLocaleString("en-US")} points to redeem a Portal.`);
      undo.push(() => pts.refund(who, REDEEM_PRICE));
    }

    // Written before sending, so a redeem that dies halfway can be checked and settled later (see reconcileRedeems).
    await addPending(deps.kv, { sh, wallet: who, portal, at: now, points: !!deps.points });
    const sent = await withDeadline(deps.send({ wallet: who, portal, note: `portalsweeper:redeem:${portal}:${sh}` }), SEND_DEADLINE_MS);
    // The Portal is minted. From here nothing is undone, whatever happens to the bookkeeping below.
    undo.length = 0;
    try {
      await deps.kv.set(sigKey(sh), JSON.stringify({ state: "done", portal, ...sent }));
      if (deps.points) await deps.points.onDone?.(who, portal).catch(() => {});
      else await deps.kv.incrby(burnedKey, REDEEM_PRICE);
      const log: RedeemRecord[] = JSON.parse((await deps.kv.get(redeemLogKey)) ?? "[]");
      await deps.kv.set(redeemLogKey, JSON.stringify([...log, { portal, wallet: who, ...sent, at: now }].slice(-50)));
      await removePending(deps.kv, sh);
    } catch (e) {
      console.error("redeem bookkeeping failed after a successful mint", e instanceof Error ? e.message : e);
    }
    return { ok: true, portal, ...sent };
  } catch (e) {
    const error = e instanceof Error ? e.message : "Redeem failed.";
    // A timeout may still have landed: keep the locks so nothing is sent twice, and say so.
    // Only a clear refusal before anything was minted is undone at once. Any other error may have landed, so it is checked later like a timeout.
    const refused = /^(assets|nfts|balances|utility|system)\./.test(error) || /low on coins/i.test(error) || /^ISSUER_MNEMONIC/.test(error);
    if (/timed out/i.test(error) || !refused) return { ok: false, status: 504, error: "The chain did not answer in time. Your points are safe: they come back within a few minutes if no Portal was minted. Check your wallet before trying again." };
    return await fail(502, error.startsWith("assets.") || error.startsWith("nfts.") ? `The chain refused it (${error}).` : "Could not send it to the chain. Nothing was taken.");
  }
}
