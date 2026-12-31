import { describe, expect, it } from "vitest";
import { MINE, SIZE, STEPS, minesAround, neighbours } from "./lesson";

describe("the how to play lesson", () => {
  it("opens exactly what a real board would from the first dig", () => {
    const seen = new Set<number>();
    const open = (i: number) => {
      if (seen.has(i) || i === MINE) return;
      seen.add(i);
      if (minesAround(i) === 0) neighbours(i).forEach(open);
    };
    open(STEPS[0].targets[0]);
    expect([...seen].sort((a, b) => a - b)).toEqual(STEPS[0].opens);
  });

  it("shows a number that points to only one covered tile", () => {
    const covered = neighbours(STEPS[1].targets[0]).filter((n) => !STEPS[0].opens.includes(n));
    expect(minesAround(STEPS[1].targets[0])).toBe(1);
    expect(covered).toEqual([MINE]);
  });

  it("opens every safe tile by the end and never the mine", () => {
    const all = STEPS.flatMap((s) => s.opens).sort((a, b) => a - b);
    expect(all).toEqual([...Array(SIZE * SIZE).keys()].filter((i) => i !== MINE));
  });
});
