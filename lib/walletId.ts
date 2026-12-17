// Who a player is. Two kinds of wallet:
//  - an 0x wallet (MetaMask and similar): 0x + 40 hex characters.
//  - a Portaldot Wallet account: 0x + 64 hex characters, its public key. Lower case is safe for both.
import { encodeAddress } from "@polkadot/util-crypto";
import { recoverMessageAddress, type Hex } from "viem";

export const isWallet = (w: unknown): w is string => typeof w === "string" && /^0x([0-9a-fA-F]{40}|[0-9a-fA-F]{64})$/.test(w);
export const isAccountKey = (w: string) => /^0x[0-9a-fA-F]{64}$/.test(w);

// What a person should see: their Portaldot address for Portaldot Wallet, the 0x address otherwise.
export const displayWallet = (w: string) => (isAccountKey(w) ? encodeAddress(w, 42) : w);
export const shortWallet = (w: string) => {
  const d = displayWallet(w);
  return `${d.slice(0, 6)}…${d.slice(-4)}`;
};

// A Portaldot Wallet signature cannot give back who signed, so it travels with the public key.
const POT = /^pot:(0x[0-9a-fA-F]{64}):(0x[0-9a-fA-F]{128,132})$/;
export const potSignature = (key: string, signature: string) => `pot:${key}:${signature}`;

// Returns the wallet that signed the message, or throws.
export async function recoverWallet(message: string, signature: string): Promise<string> {
  const pot = POT.exec(signature);
  if (!pot) return recoverMessageAddress({ message, signature: signature as Hex });
  const { cryptoWaitReady, signatureVerify } = await import("@polkadot/util-crypto");
  await cryptoWaitReady();
  // signatureVerify also accepts the <Bytes> wrapping that browser wallets add before signing.
  if (!signatureVerify(message, pot[2], pot[1]).isValid) throw new Error("Bad signature.");
  return pot[1].toLowerCase();
}
