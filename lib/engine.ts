// Portalsweeper board engine. Fully deterministic: keccak256 and integer maths only.
import { encodePacked, keccak256, toBytes } from "viem";
import type { Board, Cell, PortalMeta, FiredRule } from "./types";
import { isWallet } from "./walletId";

// ---------------------------------------------------------------------------
// TRAIT RULE TABLE. The one place that maps Portal trait values to rules.
// Values come from scripts/gen-portals.mjs; any unknown Tier falls back to Common.
// All sizes keep mine density between 12 and 20 percent.
// ---------------------------------------------------------------------------
export const TIER_TABLE: Record<string, { cols: number; rows: number; mines: number }> = {
  Common: { cols: 8, rows: 8, mines: 10 }, // 15.6%
  Uncommon: { cols: 9, rows: 9, mines: 13 }, // 16.0%
  Rare: { cols: 10, rows: 10, mines: 16 }, // 16.0%
  Epic: { cols: 12, rows: 12, mines: 22 }, // 15.3%
  Legendary: { cols: 14, rows: 14, mines: 30 }, // 15.3%
};
export const DEFAULT_TIER = "Common";

// Core: a blazing core (prism, starlight, solar) gives a wide peek (the safe cell and
// its neighbours are kept mine free). A soft core (glow, pulse, shimmer) gives a plain peek.
// Weak cores (dim, static, fractured, smoke) give nothing. About 26 percent of Portals get a wide
// peek and about 54 percent get some peek.
export const CORE_WIDE = /(prism|starlight|solar)/i;
export const CORE_PLAIN = /(glow|pulse|shimmer)/i;

// Frame: a solid frame (stone, iron, brass, obsidian) takes one hit. Vines, rope or no frame is too weak.
export const FRAME_SOLID = /\b(stone|iron|brass|obsidian) frame\b/i;

// Sigil: any sigil pre-flags one real mine. "None" means no sigil, no rule.

export type PeekStrength = "none" | "plain" | "wide";
export function coreStrength(value: string): PeekStrength {
  if (CORE_WIDE.test(value)) return "wide";
  if (CORE_PLAIN.test(value)) return "plain";
  return "none";
}
export function frameGivesShield(value: string): boolean {
  return FRAME_SOLID.test(value);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
export function saltCommit(salt: string): string {
  return keccak256(toBytes(salt));
}

export function neighbors(idx: number, cols: number, rows: number): number[] {
  const x = idx % cols;
  const y = Math.floor(idx / cols);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      out.push(ny * cols + nx);
    }
  }
  return out;
}

export function computeCells(mine: boolean[], cols: number, rows: number): Cell[] {
  return mine.map((m, i) => {
    let adj = 0;
    for (const n of neighbors(i, cols, rows)) if (mine[n]) adj++;
    return { mine: m, adj };
  });
}

// Deterministic random stream: keccak256(seed, counter), integers only.
export function rngStream(seed: string) {
  let counter = 0;
  return (bound: number): number => {
    const h = keccak256(encodePacked(["bytes32", "uint256"], [seed as `0x${string}`, BigInt(counter++)]));
    return Number(BigInt(h) % BigInt(bound));
  };
}

// Pick k distinct items from a list (partial Fisher-Yates).
export function pickDistinct(list: number[], k: number, rand: (bound: number) => number): number[] {
  const a = list.slice();
  const out: number[] = [];
  for (let i = 0; i < k; i++) {
    const j = i + rand(a.length - i);
    [a[i], a[j]] = [a[j], a[i]];
    out.push(a[i]);
  }
  return out;
}

function traitValue(meta: PortalMeta, name: string): string | undefined {
  const t = meta.traits.find((x) => x.trait_type.toLowerCase() === name.toLowerCase());
  const v = t?.value?.trim();
  return v ? v : undefined;
}

// ---------------------------------------------------------------------------
// generateBoard
// ---------------------------------------------------------------------------
// chainRandom is optional: a 32 byte number the chain made after the day's fingerprint was posted. Without it the
// seed is exactly what it always was, so every earlier day still rebuilds the same board.
// wallet is optional too: a ranked try mixes the player's own wallet into the seed, so every wallet gets its own
// layout of the same Portal and scouting the board on one wallet tells you nothing about another. Without it the
// seed is unchanged (shared daily games, practice, past days).
export function generateBoard(meta: PortalMeta, date: string, salt: string, chainRandom?: string, wallet?: string): Board {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("date must be YYYY-MM-DD");
  const base = chainRandom
    ? keccak256(encodePacked(["uint256", "string", "string", "bytes32"], [BigInt(meta.id), date, salt, chainRandom as `0x${string}`]))
    : keccak256(encodePacked(["uint256", "string", "string"], [BigInt(meta.id), date, salt]));
  if (wallet !== undefined && !isWallet(wallet)) throw new Error("wallet must be a 0x address or a Portaldot account key");
  const seed = wallet ? keccak256(encodePacked(["bytes32", wallet.length === 66 ? "bytes32" : "address"], [base, wallet.toLowerCase() as `0x${string}`])) : base;
  const rand = rngStream(seed);

  // Tier sets size and mine count.
  const tierRaw = traitValue(meta, "Tier");
  const tierKey = tierRaw && TIER_TABLE[tierRaw] ? tierRaw : DEFAULT_TIER;
  const { cols, rows, mines } = TIER_TABLE[tierKey];
  const total = cols * rows;
  const rules: FiredRule[] = [
    {
      id: "tier-size",
      trait: "Tier",
      value: tierRaw ?? "none",
      why: tierRaw && TIER_TABLE[tierRaw]
        ? `${tierRaw} Portals get a ${cols} by ${rows} board with ${mines} mines.`
        : `This Portal has no known Tier, so it gets the standard ${cols} by ${rows} board with ${mines} mines.`,
    },
  ];

  // Place mines. The nonce retry makes sure at least one open (zero) area exists.
  const all = Array.from({ length: total }, (_, i) => i);
  let mine: boolean[] = [];
  let cells: Cell[] = [];
  for (let nonce = 0; nonce < 50; nonce++) {
    mine = new Array(total).fill(false);
    for (const i of pickDistinct(all, mines, rand)) mine[i] = true;
    cells = computeCells(mine, cols, rows);
    if (cells.some((c) => !c.mine && c.adj === 0)) break;
  }

  const safeIdx = all.filter((i) => !mine[i]);
  const mineIdx = all.filter((i) => mine[i]);

  // Core: one free safe peek.
  let freePeek: number | undefined;
  const core = traitValue(meta, "Core");
  if (core) {
    const s = coreStrength(core);
    if (s !== "none") {
      const zeros = safeIdx.filter((i) => cells[i].adj === 0);
      const pool = s === "wide" && zeros.length > 0 ? zeros : safeIdx;
      freePeek = pool[rand(pool.length)];
      rules.push({
        id: "core-peek",
        trait: "Core",
        value: core,
        why:
          s === "wide"
            ? `The ${core} core lights up the board: one safe cell is marked for you, and the cells around it are kept clear.`
            : `The ${core} core lights one safe cell before you start.`,
      });
    }
  }

  // Sigil: pre-flag one real mine.
  let freeFlag: number | undefined;
  const sigil = traitValue(meta, "Sigil");
  if (sigil && sigil.toLowerCase() !== "none") {
    freeFlag = mineIdx[rand(mineIdx.length)];
    rules.push({
      id: "sigil-flag",
      trait: "Sigil",
      value: sigil,
      why: `The ${sigil} sigil senses one mine and flags it for you.`,
    });
  }

  // Frame: one shield.
  let shields = 0;
  const frame = traitValue(meta, "Frame");
  if (frame && frameGivesShield(frame)) {
    shields = 1;
    rules.push({
      id: "frame-shield",
      trait: "Frame",
      value: frame,
      why: `The ${frame} is solid: it protects you from one mine.`,
    });
  }

  const board: Board = {
    tokenId: meta.id,
    date,
    cols,
    rows,
    mines,
    cells,
    rules,
    shields,
    commit: saltCommit(salt),
  };
  if (freePeek !== undefined) board.freePeek = freePeek;
  if (freeFlag !== undefined) board.freeFlag = freeFlag;
  return board;
}
