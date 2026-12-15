import { describe, expect, it } from "vitest";
import { SOURCES, localSources } from "./sources.ts";

describe("SOURCES", () => {
  it("lists the five Povodí once each", () => {
    expect(SOURCES.map((s) => s.code).sort()).toEqual(["pla", "pmo", "pod", "poh", "pvl"]);
  });

  it("pauses only Povodí Ohře, with a reason", () => {
    const paused = SOURCES.filter((s) => s.paused !== undefined);
    expect(paused.map((s) => s.code)).toEqual(["poh"]);
    expect(paused[0]?.paused).toMatch(/Cloudflare/);
  });

  it("collects Povodí Ohře locally, once a day, without changing the GitHub list", () => {
    const poh = (collected: Parameters<typeof localSources>[0]) =>
      localSources(collected).find((s) => s.code === "poh")!;
    expect(poh([])).not.toHaveProperty("paused");
    expect(poh(["pod"])).not.toHaveProperty("paused");
    expect(poh(["pod", "poh"]).paused).toBe("already collected today");
    expect(localSources(["pmo"]).find((s) => s.code === "pmo")).not.toHaveProperty("paused");
    expect(SOURCES.find((s) => s.code === "poh")!.paused).toMatch(/Cloudflare/);
  });

  it("uses HTTPS portal roots ending in a slash", () => {
    for (const s of SOURCES) expect(s.baseUrl).toMatch(/^https:\/\/[^/]+\/.+\/$/);
  });
});
