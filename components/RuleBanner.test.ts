import { describe, expect, it } from "vitest";
import { headlineRule, powerSource } from "./RuleBanner";
import type { FiredRule } from "@/lib/types";

const rule = (id: FiredRule["id"]): FiredRule => ({ id, trait: "T", value: "V", why: "because" });

describe("headlineRule", () => {
  it("returns null when no rule fired", () => {
    expect(headlineRule([])).toBeNull();
  });
  it("announces a helpful rule before the board size", () => {
    expect(headlineRule([rule("tier-size"), rule("core-peek")])?.id).toBe("core-peek");
  });
  it("puts the Frame shield first", () => {
    expect(headlineRule([rule("tier-size"), rule("sigil-flag"), rule("frame-shield")])?.id).toBe("frame-shield");
  });
  it("falls back to the board size when it is the only rule", () => {
    expect(headlineRule([rule("tier-size")])?.id).toBe("tier-size");
  });
  it("does not change the list it is given", () => {
    const list = [rule("tier-size"), rule("frame-shield")];
    headlineRule(list);
    expect(list[0].id).toBe("tier-size");
  });
});

describe("powerSource", () => {
  const from = (id: FiredRule["id"], trait: string, value: string) => powerSource({ id, trait, value, why: "" });
  it("names the frame, core, sigil or realm the power really comes from", () => {
    expect(from("frame-shield", "Frame", "Iron Frame")).toBe("The Iron Frame");
    expect(from("core-peek", "Core", "Solar")).toBe("The Solar core");
    expect(from("sigil-flag", "Sigil", "Star")).toBe("The Star sigil");
  });
  it("names the realm for the same powers when the realm gives them", () => {
    expect(from("frame-shield", "Realm", "Forest")).toBe("The Forest realm");
    expect(from("core-peek", "Realm", "Dawn")).toBe("The Dawn realm");
    expect(from("sigil-flag", "Realm", "Night")).toBe("The Night realm");
  });
});
