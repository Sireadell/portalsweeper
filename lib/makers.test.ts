import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAKERS, makerArt, makerOf, makerTile } from "./makers";

describe("makers", () => {
  it("match the person drawn on known Portals", () => {
    expect([7, 9, 188, 206, 404].map((id) => makerOf(id).id)).toEqual(["dyer", "drummer", "carver", "barber", "tailor"]);
  });
  it("cover all ten makers, each with a picture and a material", () => {
    expect(new Set(Array.from({ length: 500 }, (_, i) => makerOf(i + 1).id)).size).toBe(10);
    for (const m of Object.values(MAKERS)) for (const f of [makerArt(m), makerTile(m)]) expect(existsSync(`public${f}`)).toBe(true);
  });
});
