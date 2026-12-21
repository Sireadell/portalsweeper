// The ten makers. Every Portal shows one of them, and their own material covers the board.
import type { CSSProperties } from "react";

export type MakerId = "potter" | "weaver" | "beads" | "tailor" | "smith" | "dyer" | "carver" | "barber" | "drummer" | "okada";

export type Maker = {
  id: MakerId;
  name: string; // "The tailor"
  material: string; // what the tiles are made of
  cover: string; // finishes "Who is under the ...?"
  bg: string; // page colour
  accent: string; // main button
  accentInk: string; // text on the main button
};

// This order must never change: scripts/gen-portals.mjs picks each Portal's maker by its place in the list.
const ORDER: readonly MakerId[] = ["potter", "weaver", "beads", "tailor", "smith", "dyer", "carver", "barber", "drummer", "okada"];

export const MAKERS: Record<MakerId, Maker> = {
  potter: { id: "potter", name: "The potter", material: "Wet clay", cover: "clay", bg: "#3D2414", accent: "#F0C08A", accentInk: "#2A1608" },
  weaver: { id: "weaver", name: "The weaver", material: "Handwoven cloth", cover: "cloth", bg: "#1C2440", accent: "#E8793C", accentInk: "#200D04" },
  beads: { id: "beads", name: "The bead maker", material: "Glass beads", cover: "beads", bg: "#4A0C0C", accent: "#FFD24A", accentInk: "#2A1400" },
  tailor: { id: "tailor", name: "The tailor", material: "Ankara print", cover: "cloth", bg: "#4A0D18", accent: "#FFC930", accentInk: "#2A1400" },
  smith: { id: "smith", name: "The blacksmith", material: "Hot iron", cover: "iron", bg: "#1C1412", accent: "#FF7A21", accentInk: "#240C00" },
  dyer: { id: "dyer", name: "The dyer", material: "Tie-dyed indigo cloth", cover: "cloth", bg: "#0C1A5C", accent: "#F4F1E6", accentInk: "#0C1A5C" },
  carver: { id: "carver", name: "The carver", material: "Carved wood", cover: "wood", bg: "#3A200F", accent: "#F2B15C", accentInk: "#2A1608" },
  barber: { id: "barber", name: "The barber", material: "White linen", cover: "linen", bg: "#2A211B", accent: "#F1E6D6", accentInk: "#2A211B" },
  drummer: { id: "drummer", name: "The drummer", material: "Drum skin", cover: "drum skin", bg: "#1B2238", accent: "#EBCB95", accentInk: "#20180A" },
  okada: { id: "okada", name: "The rider", material: "Red bike paint", cover: "red paint", bg: "#2B0809", accent: "#FF5A4A", accentInk: "#240404" },
};

// The same first draw scripts/gen-portals.mjs makes for the artwork, so this always matches the picture.
export function makerOf(portal: number): Maker {
  let a = (portal * 104729 + 20261102) >>> 0;
  a = (a + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return MAKERS[ORDER[Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * ORDER.length)]];
}

export const makerArt = (m: Maker) => `/makers/${m.id}.webp`; // 1080 by 1080
export const makerTile = (m: Maker) => `/makers/${m.id}-tile.webp`; // 720 by 720, repeats without a seam

// Put this on a wrapper. Everything inside can use var(--mk-bg), --mk-accent, --mk-ink, --mk-art and --mk-tile.
export function makerVars(portal: number): CSSProperties {
  const m = makerOf(portal);
  return {
    "--mk-bg": m.bg,
    "--mk-accent": m.accent,
    "--mk-ink": m.accentInk,
    "--mk-art": `url(${makerArt(m)})`,
    "--mk-tile": `url(${makerTile(m)})`,
  } as CSSProperties;
}
