// Portaldot Wallet, the chain's own browser add-on. It puts itself on window.injectedWeb3 (the Polkadot way),
// not on window.ethereum, so it needs its own few lines.
import { decodeAddress } from "@polkadot/util-crypto";
import { u8aToHex, stringToHex } from "@polkadot/util";

type Account = { address: string; type?: string };
type Injected = {
  accounts: { get(): Promise<Account[]> };
  signer: { signRaw?: (r: { address: string; data: string; type: "bytes" }) => Promise<{ signature: string }> };
};
type Provider = { enable?: (origin: string) => Promise<Injected>; connect?: (origin: string) => Promise<Injected> };

const NAMES = ["portaldot extension", "portaldot-extension"];

function provider(): Provider | null {
  if (typeof window === "undefined") return null;
  const all = (window as unknown as { injectedWeb3?: Record<string, Provider> }).injectedWeb3 ?? {};
  return NAMES.map((n) => all[n]).find((p) => p && (p.enable || p.connect)) ?? null;
}

export const hasPotWallet = () => provider() !== null;

async function open(): Promise<{ injected: Injected; accounts: { address: string; key: string }[] }> {
  const p = provider();
  if (!p) throw new Error("Portaldot Wallet was not found.");
  const injected = await (p.connect ? p.connect("Portalsweeper") : p.enable!("Portalsweeper"));
  const accounts = (await injected.accounts.get())
    .filter((a) => a.type !== "ethereum")
    .map((a) => ({ address: a.address, key: u8aToHex(decodeAddress(a.address)).toLowerCase() }));
  return { injected, accounts };
}

// The first account the wallet shares with this site, as the player's id (0x + public key).
export async function potAccount(prefer?: string): Promise<string> {
  const { accounts } = await open();
  const a = accounts.find((x) => x.key === prefer) ?? accounts[0];
  if (!a) throw new Error("NO_ACCOUNT");
  return a.key;
}

export async function potSign(text: string, key: string): Promise<string> {
  const { injected, accounts } = await open();
  const a = accounts.find((x) => x.key === key.toLowerCase());
  if (!a || !injected.signer.signRaw) throw new Error("That account is no longer in Portaldot Wallet.");
  return (await injected.signer.signRaw({ address: a.address, data: stringToHex(text), type: "bytes" })).signature;
}
