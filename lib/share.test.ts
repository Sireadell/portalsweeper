import { describe, expect, it } from "vitest";
import { goodSalt } from "./practice";
import { cardCache, cardPath, darePath, dayIsOver, formatTime, pagePath, parseShareParams, pointsLine, previewPath, shareText, shortFingerprint, xPostUrl } from "./share";
import { addDays } from "./salt";
import { POINTS_START, waiverActive } from "./points";

describe("share urls", () => {
  const p = { token: 7, date: "2026-10-20", time: 95 };
  it("builds card and page paths with only token, date and time", () => {
    expect(cardPath(p)).toBe("/api/share?token=7&date=2026-10-20&time=95");
    expect(pagePath(p)).toBe("/s?token=7&date=2026-10-20&time=95");
    expect(pagePath(p)).not.toMatch(/0x|address|wallet/i);
  });
  it("round-trips through the parser", () => {
    const u = new URL("http://x" + pagePath(p));
    expect(parseShareParams({ token: u.searchParams.get("token"), date: u.searchParams.get("date"), time: u.searchParams.get("time") })).toEqual(p);
  });
  it("rejects bad values", () => {
    expect(parseShareParams({ token: "0", date: "2026-10-20", time: "5" })).toBeNull();
    expect(parseShareParams({ token: "1970", date: "2026-10-20", time: "5" })).toBeNull();
    expect(parseShareParams({ token: "5", date: "2026-13-40", time: "5" })).toBeNull();
    expect(parseShareParams({ token: "5", date: "2026-10-20", time: "-1" })).toBeNull();
    expect(parseShareParams({ token: "5", date: "2026-10-20", time: "99999" })).toBeNull();
    expect(parseShareParams({ token: null, date: null, time: null })).toBeNull();
    expect(parseShareParams({ token: "5", date: "2026-10-20", time: null })).toBeNull();
    expect(parseShareParams({ token: "5", date: "2026-10-20", time: "" })).toBeNull();
    expect(parseShareParams({ token: "5", date: "2026-10-20", time: "1e2" })).toBeNull();
    expect(parseShareParams({ token: "0x5", date: "2026-10-20", time: "5" })).toBeNull();
    expect(parseShareParams({ token: ["5", "6"] as unknown as string, date: "2026-10-20", time: "5" })).toBeNull();
  });
  it("formats text", () => {
    expect(formatTime(95)).toBe("1:35");
    expect(shortFingerprint("0x" + "ab".repeat(32))).toMatch(/^0x.{8}\.\.\..{8}$/);
  });

  describe("keeps today's Portal covered", () => {
    const today = { token: 404, date: "2026-12-21", time: 41 };
    const before = Date.parse("2026-12-21T23:59:59Z");
    const after = Date.parse("2026-12-22T00:00:00Z");
    it("opens exactly at midnight UTC", () => {
      expect(dayIsOver(today.date, before)).toBe(false);
      expect(dayIsOver(today.date, after)).toBe(true);
    });
    it("does not name the person before then", () => {
      expect(shareText(today, before)).toBe("I cleared Portal #404 in 0:41 on Portalsweeper. Who is under the cloth?");
      expect(shareText(today, after)).toBe("I cleared Portal #404 in 0:41 on Portalsweeper and found the tailor.");
    });
    it("never lets a covered card outlive its day", () => {
      expect(cardCache(false, today.date, before)).toBe("public, max-age=1, s-maxage=1, must-revalidate");
      expect(cardCache(false, today.date, Date.parse("2026-12-21T10:00:00Z"))).toContain("s-maxage=300,");
      expect(cardCache(false, today.date, after)).toBe("public, max-age=0, s-maxage=0, must-revalidate");
      expect(cardCache(true, today.date, after)).toContain("s-maxage=604800");
    });
    it("gives the uncovered card its own address", () => {
      expect(previewPath(today, before)).toBe(cardPath(today));
      expect(previewPath(today, after)).not.toBe(cardPath(today));
    });
  });
  it("makes a link that opens a filled-in X post", () => {
    const u = new URL(xPostUrl("Hi #404?", "https://a.b/s?token=7&time=9"));
    expect(u.searchParams.get("text")).toBe("Hi #404?");
    expect(u.searchParams.get("url")).toBe("https://a.b/s?token=7&time=9");
  });
  it("carries everything the same board needs in a dare", () => {
    const u = new URL("http://x" + darePath(404, { salt: "practice-1-0.5&x", date: "2026-12-21" }, 41.4));
    expect(Object.fromEntries(u.searchParams)).toEqual({ id: "404", salt: "practice-1-0.5&x", date: "2026-12-21", beat: "41" });
  });
  it("says when points need an earlier clear, on the same days as the points rule", () => {
    for (let i = 0; i < 20; i++) {
      const d = addDays(POINTS_START, i);
      expect(pointsLine(d).includes("earlier day")).toBe(!waiverActive(d));
    }
  });
});

describe("a shared unranked board", () => {
  const p = { token: 7, date: "2026-10-20", time: 95 };
  it("carries its salt, so the page can open that same board", () => {
    const q = new URL("https://x.test" + pagePath(p, { salt: "abc-1", date: p.date })).searchParams;
    expect(goodSalt(q.get("salt"))).toBe("abc-1");
    expect(parseShareParams({ token: q.get("token"), date: q.get("date"), time: q.get("time") })).toEqual(p);
  });
  it("adds nothing for a ranked board or a board from another day", () => {
    expect(pagePath(p, null)).toBe(pagePath(p));
    expect(pagePath(p, { salt: "abc-1", date: "2026-10-19" })).toBe(pagePath(p));
  });
  it("turns away a salt we could not have made", () => {
    for (const bad of [undefined, null, "", "a b", "a/b", ["a"], "x".repeat(81)]) expect(goodSalt(bad)).toBeNull();
  });
});
