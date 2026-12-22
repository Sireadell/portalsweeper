// SHARED CONTRACT. Every session codes against these types. Change only with the lead session's OK.

// Portaldot V3 testnet. The EVM side (pallet-revive) carries the daily fingerprint posts and the
// player's wallet; the native side holds the Portal NFT collection (pallet-nfts).
// Set NEXT_PUBLIC_PORTALDOT_WS to the mainnet node (wss://live-v3-node.portaldot.dev) for a mainnet copy of the site.
// The wallet side (chain id and EVM RPC) follows it.
export const PORTALDOT_WS = process.env.NEXT_PUBLIC_PORTALDOT_WS ?? "wss://test-node-v3.portaldot.dev";
export const PORTALDOT_MAINNET = PORTALDOT_WS.includes("live-v3-node");
export const PORTALDOT_CHAIN_ID = PORTALDOT_MAINNET ? 780780777 : 420420777;
export const PORTALDOT_RPC = PORTALDOT_MAINNET ? "https://live-evm-rpc-v3.portaldot.dev" : "https://test-evm-rpc-v3.portaldot.dev";
export const PORTALDOT_CONSOLE = `https://node-console.portaldot.dev/?rpc=${encodeURIComponent(PORTALDOT_WS)}`;
// Link to a block in the Portaldot Node Console (there is no EVM explorer for V3 yet).
export const blockLink = (block: number | string) => `${PORTALDOT_CONSOLE}#/explorer/query/${block}`;
// The native NFT collection that holds the Portals. Set PORTAL_COLLECTION_ID once the collection is created.
export const PORTAL_COLLECTION_ID = Number(process.env.NEXT_PUBLIC_PORTAL_COLLECTION_ID ?? process.env.PORTAL_COLLECTION_ID ?? -1);
export const PORTAL_SUPPLY = 500;

export type Trait = { trait_type: string; value: string };

// One Portal as stored in data/portals.json (drawn by scripts/gen-portals.mjs)
export type PortalMeta = {
  id: number;            // token id
  name: string;
  image: string;         // https gateway URL of the art
  traits: Trait[];       // the 12 traits
};

export type Cell = { mine: boolean; adj: number };

// The id says what the power does. On fair boards a Portal with no Core, Sigil or Frame power gets one of the same three
// from its Realm, so always show `trait` and `value` instead of assuming them from the id.
export type RuleId = "tier-size" | "core-peek" | "sigil-flag" | "frame-shield";

// A trait rule that fired for this Portal (shown on screen with `why`)
export type FiredRule = { id: RuleId; trait: string; value: string; why: string };

export type Board = {
  tokenId: number;
  date: string;          // UTC date YYYY-MM-DD
  cols: number;
  rows: number;
  mines: number;
  cells: Cell[];         // row-major, length cols*rows
  rules: FiredRule[];
  freePeek?: number;     // cell index revealed safe by the peek rule
  freeFlag?: number;     // cell index of a mine pre-flagged by the flag rule
  shields: number;       // lives from the shield rule (0 or 1)
  commit: string;        // 0x keccak of the salt used (the public fingerprint)
  start?: number;        // fair boards: the marked tile the first tap opens, wherever the player taps
  sealed?: boolean;      // a lost ranked board: the other mines stay hidden, because everyone plays it that day
};

// engine API (lib/engine.ts, owned by the ENGINE session):
//   generateBoard(meta: PortalMeta, date: string, salt: string): Board
//   saltCommit(salt: string): string
// chain API (lib/chain.ts, owned by the CHAIN session):
//   getOwnedPortals(address: string): Promise<number[]>
//   getPortalMeta(id: number): Promise<PortalMeta>      // reads data/portals.json first
