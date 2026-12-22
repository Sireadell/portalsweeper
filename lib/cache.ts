// Small in-memory caches for one running copy of the site. They only save work: anything missing here is read or
// worked out again, and nothing is trusted from here that the database could disagree with (see playStored).
import { createHash } from "node:crypto";
import { recoverWallet } from "./walletId";

// Keeps the most recently used entries, up to `max`.
export class Lru<V> {
  private map = new Map<string, V>();
  constructor(private max: number) {}
  get(key: string): V | undefined {
    const v = this.map.get(key);
    if (v === undefined) return undefined;
    this.map.delete(key);
    this.map.set(key, v);
    return v;
  }
  set(key: string, v: V): void {
    this.map.delete(key);
    this.map.set(key, v);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value as string);
  }
  delete(key: string): void {
    this.map.delete(key);
  }
  get size() {
    return this.map.size;
  }
}

// One cache per database, so two databases (or two tests) never see each other's entries.
export function perStore<V>(max: number): (store: object) => Lru<V> {
  const all = new WeakMap<object, Lru<V>>();
  return (store) => {
    let c = all.get(store);
    if (!c) all.set(store, (c = new Lru<V>(max)));
    return c;
  };
}

// Who signed a message. A player sends the same signature with every tap, so a signature that has already been
// checked is remembered with the wallet it proved. The key covers the whole message and the whole signature: change
// one letter of either and it is checked from scratch. Signatures that fail are never remembered.
const signers = new Lru<string>(5000);
export async function recoverOnce(message: string, signature: string, recover: typeof recoverWallet = recoverWallet): Promise<string> {
  const key = createHash("sha256").update(JSON.stringify([message, signature])).digest("hex");
  const known = signers.get(key);
  if (known) return known;
  const who = await recover(message, signature);
  signers.set(key, who);
  return who;
}
