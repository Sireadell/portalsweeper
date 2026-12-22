import { readFile } from "node:fs/promises";
import path from "node:path";
import { makerOf } from "@/lib/makers";
import { coverQuestion, formatTime, makerInText, type ShareParams } from "@/lib/share";
import { LETTERS } from "./letters";

export const CARD_W = 1200;
export const CARD_H = 630;
const ART_X = 500; // the picture fills the card from here to the right edge
const LEFT = 60;
const TEXT_W = 400;
const SITE = "portalsweeper.sireadell.tech";

type Weight = 600 | 800;
type Line = { text: string; size: number; weight?: Weight; tight?: number };

function widthOf({ text, size, weight = 800, tight = 0 }: Line): number {
  const { glyphs, kern } = LETTERS[weight];
  let x = 0;
  for (let i = 0; i < text.length; i++) x += (glyphs[text[i]]?.[0] ?? 0) + (kern[text.slice(i, i + 2)] ?? 0) + tight * 1000;
  return (x * size) / 1000;
}

// One line of text as an outline. `y` is the baseline.
function draw(line: Line, x: number, y: number, fill: string, opacity = 1): string {
  const { glyphs, kern } = LETTERS[line.weight ?? 800];
  const k = line.size / 1000;
  let at = 0;
  let out = "";
  for (let i = 0; i < line.text.length; i++) {
    const g = glyphs[line.text[i]];
    if (!g) continue;
    if (g[1]) out += `<path transform="translate(${at} 0)" d="${g[1]}"/>`;
    at += g[0] + (kern[line.text.slice(i, i + 2)] ?? 0) + (line.tight ?? 0) * 1000;
  }
  return `<g transform="translate(${x} ${y}) scale(${k})" fill="${fill}" fill-opacity="${opacity}">${out}</g>`;
}

function wrap(text: string, line: Omit<Line, "text">, width: number): string[] {
  const rows: string[] = [];
  for (const word of text.split(" ")) {
    const last = rows.at(-1);
    if (last !== undefined && widthOf({ ...line, text: `${last} ${word}` }) <= width) rows[rows.length - 1] = `${last} ${word}`;
    else rows.push(word);
  }
  return rows;
}

const file = (...parts: string[]) => readFile(path.join(process.cwd(), "public", ...parts));

// The closed board: the maker's material cut into tiles, the same way the game draws it.
async function coveredBoard(maker: string, w: number, h: number): Promise<Buffer> {
  const { default: sharp } = await import("sharp");
  const size = 90;
  const cloth = await sharp(await file("makers", `${maker}-tile.webp`)).resize(size * 4, size * 4).png().toBuffer();
  let holes = "";
  let light = "";
  for (let y = 0; y * size < h; y++) {
    for (let x = 0; x * size < w; x++) {
      const box = `x="${x * size + 1.5}" y="${y * size + 1.5}" width="${size - 3}" height="${size - 3}" rx="12"`;
      holes += `<rect ${box} fill="#fff"/>`;
      light += `<rect ${box} fill="url(#g)"/><rect x="${x * size + 8}" y="${y * size + 2}" width="${size - 16}" height="2" rx="1" fill="#fff" fill-opacity=".5"/><rect x="${x * size + 6}" y="${y * size + size - 8.5}" width="${size - 12}" height="7" rx="3.5" fill="#000" fill-opacity=".36"/>`;
    }
  }
  const svg = (inner: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${inner}</svg>`);
  const shine = `<defs><linearGradient id="g" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".38" stop-color="#fff" stop-opacity="0"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient></defs>`;
  const tiles = await sharp({ create: { width: w, height: h, channels: 4, background: "#00000000" } })
    .composite([{ input: cloth, tile: true, gravity: "northwest" }, { input: svg(holes), blend: "dest-in" }])
    .png()
    .toBuffer();
  return sharp({ create: { width: w, height: h, channels: 4, background: "#0A0706" } })
    .composite([{ input: tiles }, { input: svg(shine + light) }])
    .png()
    .toBuffer();
}

// The 1200 by 630 share picture. While `open` is false it never touches the person's picture or the Portal's own art.
export async function drawCard(p: ShareParams, open: boolean): Promise<Buffer> {
  const { default: sharp } = await import("sharp");
  const maker = makerOf(p.token);
  const artW = CARD_W - ART_X;
  const layers: { input: Buffer; left: number; top: number }[] = [];
  let ink = "";

  if (open) {
    layers.push({ input: await sharp(await file("makers", `${maker.id}.webp`)).resize(artW, CARD_H, { fit: "cover", position: "top" }).toBuffer(), left: ART_X, top: 0 });
    ink += `<rect x="${ART_X - 1}" width="240" height="${CARD_H}" fill="url(#side)"/>`;
  } else {
    layers.push({ input: await coveredBoard(maker.id, artW, CARD_H), left: ART_X, top: 0 });
  }

  ink += draw({ text: "Portalsweeper", size: 32, tight: -0.02 }, LEFT, 84, "#fff");

  const time: Line = { text: formatTime(p.time), size: 100, tight: -0.045 };
  time.size = Math.min(172, (100 * TEXT_W) / widthOf(time));
  const said = { size: 52, weight: 800 as Weight, tight: -0.025 };
  const rows = wrap(open ? `Found ${makerInText(p.token)}` : coverQuestion(p.token), said, TEXT_W);
  const timeAt = 306;
  ink += draw({ text: "Board cleared in", size: 26, weight: 600 }, LEFT, timeAt - time.size * 0.7 - 24, "#fff", 0.8);
  ink += draw(time, LEFT - 5, timeAt, maker.accent);
  rows.forEach((text, i) => { ink += draw({ ...said, text }, LEFT, timeAt + 70 + i * 54, "#fff"); });

  // Bottom left: which Portal it was. Its gate has the person in it, so it only shows on the open card.
  let x = LEFT;
  if (open) {
    const gate = 88;
    const round = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${gate}" height="${gate}"><rect width="${gate}" height="${gate}" rx="16"/></svg>`);
    const art = await file("portals", `${p.token}.webp`).catch(() => null);
    if (art) {
      layers.push({ input: await sharp(art).resize(gate, gate).composite([{ input: round, blend: "dest-in" }]).png().toBuffer(), left: LEFT, top: 492 });
      x += gate + 18;
    }
  }
  ink += draw({ text: `Portal #${p.token}`, size: 34, tight: -0.02 }, x, 532, "#fff");
  ink += draw({ text: SITE, size: 21, weight: 600 }, x, 566, "#fff", 0.8);

  const over = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}"><defs><linearGradient id="side"><stop offset="0" stop-color="${maker.bg}"/><stop offset="1" stop-color="${maker.bg}" stop-opacity="0"/></linearGradient></defs>${ink}</svg>`,
  );
  return sharp({ create: { width: CARD_W, height: CARD_H, channels: 3, background: maker.bg } })
    .composite([...layers, { input: over, left: 0, top: 0 }])
    .jpeg({ quality: 86, chromaSubsampling: "4:4:4" })
    .toBuffer();
}
