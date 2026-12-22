// The real boards, mines and all. Server only. A board never changes once its day has started, so each one is built
// once and kept for a while instead of being built again on every tap.
import { Lru } from "../../lib/cache";
import { getKv } from "../../lib/broadcast";
import { randomKey, readStoredRandom, usesChainRandom, type DayRandom } from "../../lib/chainRandom";
import type { BoardFor } from "../../lib/cotd";
import type { Challenge } from "../../lib/records";
import { getDailySalt, utcToday } from "../../lib/salt";
import type { Board } from "../../lib/types";
import { generateBoard, getPortalMeta } from "./_deps";

const randoms = new Lru<{ value?: string }>(64);
const boards = new Lru<Board>(2000);

// Days from RANDOM_FROM on mix in the chain number saved for that day, when there is one.
async function randomOf(date: string): Promise<string | undefined> {
  if (!usesChainRandom(date)) return undefined;
  const known = randoms.get(date);
  if (known) return known.value;
  let value: string | undefined = (await readStoredRandom(date))?.value;
  if (!value) {
    // "Not there" and "could not ask" look the same above. This read fails out loud when the database does not
    // answer, so a player gets an error to retry instead of a tap on a different board.
    const raw = await getKv().cmd<string | null>("GET", randomKey(date));
    value = raw ? (JSON.parse(raw) as DayRandom).value : undefined;
  }
  // A number is never saved for a day that has started (see set-random), so then "none" is final too.
  if (value || date <= utcToday()) randoms.set(date, { value });
  return value;
}

async function kept(key: string, build: () => Promise<Board>): Promise<Board> {
  const known = boards.get(key);
  if (known) return known;
  const board = await build();
  boards.set(key, board);
  return board;
}

// A Portal's board for a day. With a wallet it is that wallet's ranked board.
export const boardFor: BoardFor = async (tokenId, date, wallet) => {
  const random = await randomOf(date);
  return kept(`${tokenId}:${date}:${random ?? ""}:${wallet?.toLowerCase() ?? ""}`, async () =>
    generateBoard(await getPortalMeta(tokenId), date, getDailySalt(date), random, wallet));
};

export const raceBoardFor = (c: Challenge): Promise<Board> =>
  kept(`race:${c.tokenId}:${c.date}:${c.seed}`, async () => generateBoard(await getPortalMeta(c.tokenId), c.date, c.seed));
