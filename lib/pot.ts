// Where a player receives POT, and how an amount is shown.
import { encodeAddress } from "@polkadot/util-crypto";
import { hexToU8a } from "@polkadot/util";
import { isAccountKey, isWallet } from "./walletId";

export const IBRIDGE_URL = "https://bridge.portaldot.dev/en";
export const IBRIDGE_HISTORY_URL = "https://bridge.portaldot.dev/en/history";

// The Portaldot address of a connected wallet. An 0x wallet owns the account made of its own 20 bytes and twelve 0xEE bytes.
export function potAddress(wallet: string): string {
  if (!isWallet(wallet)) throw new Error("Not a wallet address.");
  if (isAccountKey(wallet)) return encodeAddress(wallet, 42);
  return encodeAddress(hexToU8a(wallet.toLowerCase() + "ee".repeat(12)), 42);
}

// Whole units with up to 4 decimals, always rounded down so nobody is shown more than they have.
export function formatPot(units: bigint, decimals: number): string {
  const one = 10n ** BigInt(decimals);
  const whole = (units / one).toString().replace(/\B(?=(\d{3})+$)/g, ",");
  const part = (units % one).toString().padStart(decimals, "0").slice(0, 4).replace(/0+$/, "");
  if (!part && units > 0n && units < one) return "less than 0.0001";
  return part ? `${whole}.${part}` : whole;
}
