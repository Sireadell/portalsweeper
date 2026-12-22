// Portalsweeper board engine. Fully deterministic: keccak256 and integer maths only.
import { encodePacked, keccak256, toBytes } from "viem";
import type { Board, Cell, PortalMeta, FiredRule } from "./types";
import { isWallet } from "./walletId";
import { neighbors } from "./grid";
import { FAIR_TIERS, fewestTaps, flipIndex, isFairDay, openingFrom, solvesWithoutGuess } from "./fairBoard";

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

// Realm: only used on fair boards, and only for a Portal whose Core, Sigil and Frame all give nothing, so every
// Portal has a power. Bright realms open a tile, dark ones sense a mine, sheltering ones take a hit.
export const REALM_POWER: Record<string, { id: "core-peek" | "sigil-flag" | "frame-shield"; why: string }> = {
  Dawn: { id: "core-peek", why: "Dawn light opens one extra safe tile with your first tap." },
  Ember: { id: "core-peek", why: "Ember light opens one extra safe tile with your first tap." },
  Desert: { id: "core-peek", why: "The Desert sun opens one extra safe tile with your first tap." },
  Dusk: { id: "sigil-flag", why: "The Dusk realm senses one mine and flags it for you." },
  Night: { id: "sigil-flag", why: "The Night realm senses one mine and flags it for you." },
  Nebula: { id: "sigil-flag", why: "The Nebula realm senses one mine and flags it for you." },
  Forest: { id: "frame-shield", why: "The Forest realm gives you cover: it protects you from one mine." },
  Glacier: { id: "frame-shield", why: "The Glacier realm is thick ice: it protects you from one mine." },
  Ocean: { id: "frame-shield", why: "The Ocean realm is deep water: it protects you from one mine." },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
export function saltCommit(salt: string): string {
  return keccak256(toBytes(salt));
}

export { neighbors };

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
  if (isFairDay(date)) return generateFairBoard(meta, date, salt, base, wallet);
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

// ---------------------------------------------------------------------------
// Fair boards (days from NEXT_PUBLIC_FAIR_FROM on, see lib/fairBoard.ts)
// ---------------------------------------------------------------------------
// Boards that are over in a few taps are skipped: at least one tap for every six tiles.
export const MIN_TAPS_PER_TILE = 1 / 6;
const MAX_LAYOUTS = 5000;

function generateFairBoard(meta: PortalMeta, date: string, salt: string, base: `0x${string}`, wallet?: string): Board {
  // The ranked board has a seed of its own. The Portal's everyday board is open to anyone, so if the two were the
  // same board it could be practised before the one ranked try.
  const seed = wallet ? keccak256(encodePacked(["string", "bytes32"], ["ranked", base])) : base;
  const rand = rngStream(seed);

  const tierRaw = traitValue(meta, "Tier");
  const known = !!tierRaw && !!FAIR_TIERS[tierRaw];
  const { cols, rows, mines } = FAIR_TIERS[known ? tierRaw : DEFAULT_TIER];
  const total = cols * rows;
  const rules: FiredRule[] = [{
    id: "tier-size",
    trait: "Tier",
    value: tierRaw ?? "none",
    why: known
      ? `${tierRaw} Portals get a ${cols} by ${rows} board with ${mines} mines.`
      : `This Portal has no known Tier, so it gets the standard ${cols} by ${rows} board with ${mines} mines.`,
  }];

  // The starting tile is never on the edge, and it always opens a patch.
  const start = (1 + rand(rows - 2)) * cols + 1 + rand(cols - 2);
  const patch = new Set([start, ...neighbors(start, cols, rows)]);
  const spots = Array.from({ length: total }, (_, i) => i).filter((i) => !patch.has(i));
  let cells: Cell[] | null = null;
  for (let n = 0; n < MAX_LAYOUTS && !cells; n++) {
    const mine = new Array<boolean>(total).fill(false);
    for (const i of pickDistinct(spots, mines, rand)) mine[i] = true;
    const c = computeCells(mine, cols, rows);
    if (fewestTaps(c, cols, rows) >= total * MIN_TAPS_PER_TILE && solvesWithoutGuess(c, start, cols, rows, mines)) cells = c;
  }
  if (!cells) throw new Error("no fair layout found");

  // Powers. They only ever help: the board above is already clearable without them.
  const opening = openingFrom(cells, start, cols, rows);
  let freePeek: number | undefined;
  const core = traitValue(meta, "Core");
  const strength = core ? coreStrength(core) : "none";
  if (core && strength !== "none") {
    const safe = cells.flatMap((c, i) => (!c.mine && !opening[i] ? [i] : []));
    const patches = safe.filter((i) => cells![i].adj === 0);
    const wide = strength === "wide" && patches.length > 0;
    const pool = wide ? patches : safe;
    freePeek = pool[rand(pool.length)];
    rules.push({
      id: "core-peek",
      trait: "Core",
      value: core,
      why: wide ? `The ${core} core lights up the board: a second patch opens with your first tap.` : `The ${core} core opens one extra safe tile with your first tap.`,
    });
  }
  let freeFlag: number | undefined;
  const sigil = traitValue(meta, "Sigil");
  if (sigil && sigil.toLowerCase() !== "none") {
    const mineIdx = cells.flatMap((c, i) => (c.mine ? [i] : []));
    freeFlag = mineIdx[rand(mineIdx.length)];
    rules.push({ id: "sigil-flag", trait: "Sigil", value: sigil, why: `The ${sigil} sigil senses one mine and flags it for you.` });
  }
  let shields = 0;
  const frame = traitValue(meta, "Frame");
  if (frame && frameGivesShield(frame)) {
    shields = 1;
    rules.push({ id: "frame-shield", trait: "Frame", value: frame, why: `The ${frame} is solid: it protects you from one mine.` });
  }

  // Nothing from the Core, Sigil or Frame: the Realm gives the power instead.
  const realm = traitValue(meta, "Realm");
  const gift = rules.length === 1 && realm ? REALM_POWER[realm] : undefined;
  if (realm && gift) {
    const pool = cells.flatMap((c, i) => ((gift.id === "core-peek" ? !c.mine && !opening[i] : c.mine) ? [i] : []));
    if (gift.id === "core-peek") freePeek = pool[rand(pool.length)];
    else if (gift.id === "sigil-flag") freeFlag = pool[rand(pool.length)];
    else shields = 1;
    rules.push({ id: gift.id, trait: "Realm", value: realm, why: gift.why });
  }

  const way = wallet ? Number(BigInt(keccak256(encodePacked(["bytes32", "string"], [seed, wallet.toLowerCase()]))) % BigInt(4)) : 0;
  const flip = (i: number) => flipIndex(i, way, cols, rows);
  const board: Board = {
    tokenId: meta.id, date, cols, rows, mines,
    cells: cells.map((_, i) => cells![flip(i)]),
    rules, shields,
    commit: saltCommit(salt),
    start: flip(start),
  };
  if (freePeek !== undefined) board.freePeek = flip(freePeek);
  if (freeFlag !== undefined) board.freeFlag = flip(freeFlag);
  return board;
}
