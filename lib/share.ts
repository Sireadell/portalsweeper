import { makerOf } from "./makers";
import { PORTAL_SUPPLY } from "./types";

// Pure helpers for the share card. No wallet data ever goes in these URLs.
export type ShareParams = { token: number; date: string; time: number };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_SHARE_SECONDS = 3 * 60 * 60;

export function validDate(date: string): boolean {
  if (!DATE_RE.test(date)) return false;
  const t = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === date;
}

function qs(p: ShareParams): string {
  return `token=${p.token}&date=${p.date}&time=${p.time}`;
}

export function cardPath(p: ShareParams): string {
  return `/api/share?${qs(p)}`;
}

// With the salt of an unranked board, the page can offer that very board. A ranked board has none to give.
export function pagePath(p: ShareParams, r?: Replay | null): string {
  return `/s?${qs(p)}${r && r.date === p.date ? `&salt=${encodeURIComponent(r.salt)}` : ""}`;
}

const SECOND_MS = 1000;
const HOUR = 60 * 60;
const WEEK = 7 * 24 * HOUR;

// Reads and checks query values. Returns null when anything is off. Only plain digits count as numbers.
export function parseShareParams(q: { token?: string | null; date?: string | null; time?: string | null }): ShareParams | null {
  const digits = (v: unknown) => (typeof v === "string" && /^\d{1,5}$/.test(v) ? Number(v) : NaN);
  const token = digits(q.token);
  const time = digits(q.time);
  const date = typeof q.date === "string" ? q.date : "";
  if (!Number.isInteger(token) || token < 1 || token > PORTAL_SUPPLY) return null;
  if (!validDate(date)) return null;
  if (!Number.isInteger(time) || time < 0 || time > MAX_SHARE_SECONDS) return null;
  return { token, date, time };
}

// A Portal stays covered in shared pictures until its UTC day is over, so nobody has it spoiled for them.
export function dayIsOver(date: string, now: number = Date.now()): boolean {
  return new Date(now).toISOString().slice(0, 10) > date;
}

// The address used in link previews. Discord and X keep a picture for as long as its address stays the same, so the
// uncovered one gets its own. The extra word only names the address: the card route still decides from the clock.
export function previewPath(p: ShareParams, now: number = Date.now()): string {
  return dayIsOver(p.date, now) ? `${cardPath(p)}&day=over` : cardPath(p);
}

// How long a card may be kept. A covered card must be gone by midnight UTC, when its day ends. `open` is what was drawn,
// so a covered card finished a moment after midnight is still not kept.
export function cardCache(open: boolean, date: string, now: number = Date.now()): string {
  if (open) return `public, max-age=${HOUR}, s-maxage=${WEEK}`;
  const left = Math.max(0, Math.floor((Date.parse(`${date}T24:00:00Z`) - now) / SECOND_MS));
  const keep = Math.min(left, 300);
  return `public, max-age=${keep}, s-maxage=${keep}, must-revalidate`;
}

export function formatTime(s: number): string {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export const coverQuestion = (token: number): string => `Who is under the ${makerOf(token).cover}?`;

// "The tailor" to "the tailor", for the middle of a sentence.
export const makerInText = (token: number): string => makerOf(token).name.replace(/^The /, "the ");

// The words that go out with the picture. They keep the person secret for as long as the picture does.
export function shareText(p: ShareParams, now: number = Date.now()): string {
  const did = `I cleared Portal #${p.token} in ${formatTime(p.time)} on Portalsweeper`;
  return dayIsOver(p.date, now) ? `${did} and found ${makerInText(p.token)}.` : `${did}. ${coverQuestion(p.token)}`;
}

export function xPostUrl(text: string, link: string): string {
  return `https://x.com/intent/post?${new URLSearchParams({ text, url: link })}`;
}

// A practice board can be played again exactly as it was: the Portal, the salt and the date make the same board.
export type Replay = { salt: string; date: string };

export function darePath(token: number, r: Replay, seconds: number): string {
  return `/try?${new URLSearchParams({ id: String(token), salt: r.salt, date: r.date, beat: String(Math.round(seconds)) })}`;
}

export function dareText(token: number, seconds: number): string {
  return `I cleared this Portal #${token} board in ${formatTime(Math.round(seconds))}. Can you beat that?`;
}

// From this day, points also need a cleared ranked board on an earlier day (waiverActive in lib/points.ts, which the
// browser cannot load; a test keeps the two in step).
const EARLIER_CLEAR_FROM = "2026-12-23";

// Said after a ranked clear. Midnight UTC in the player's own time, and no promise that this clear will pay.
export function pointsLine(date: string): string {
  const at = new Date(Date.parse(`${date}T24:00:00Z`)).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const need = date >= EARLIER_CLEAR_FROM ? " You also need a ranked clear from an earlier day." : "";
  return `The 30 fastest today earn points, added after midnight UTC (${at} your time).${need}`;
}

export function shortFingerprint(commit: string): string {
  return commit.length > 20 ? `${commit.slice(0, 10)}...${commit.slice(-8)}` : commit;
}
