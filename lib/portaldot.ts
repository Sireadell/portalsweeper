import { defineChain } from "viem";
import { PORTALDOT_CHAIN_ID, PORTALDOT_MAINNET, PORTALDOT_RPC } from "./types";

// Portaldot V3, EVM side (pallet-revive). Testnet token tPOT, mainnet token POT; the EVM side shows it with 18 decimals.
export const portaldot = defineChain({
  id: PORTALDOT_CHAIN_ID,
  name: PORTALDOT_MAINNET ? "Portaldot V3" : "Portaldot V3 Testnet",
  nativeCurrency: { name: "Portaldot", symbol: PORTALDOT_MAINNET ? "POT" : "tPOT", decimals: 18 },
  rpcUrls: { default: { http: [PORTALDOT_RPC] } },
});
