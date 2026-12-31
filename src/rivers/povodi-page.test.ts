import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { measuredAt, parseFloodStages, parseRiverOverview } from "./povodi-page.ts";
import { LayoutError } from "../scraper/portals/mge.ts";

const page = (code: string) =>
  readFileSync(join(import.meta.dirname, "../../test/fixtures", code, "rivers.html"), "utf8");
const row = (code: string, id: string) => parseRiverOverview(page(code)).find((r) => r.id === id)!;

describe("parseRiverOverview (river-data-collection spec, Daily collection from the Povodí)", () => {
  it("reads the page of every Povodí", () => {
    const counts = ["pla", "pvl", "pmo", "pod", "poh"].map(
      (code) => parseRiverOverview(page(code)).length,
    );
    expect(counts).toEqual([8, 8, 6, 4, 5]);
  });

  it("reads flow, level, time, mean flow and the drought limit", () => {
    expect(row("pvl", "REAL")).toEqual({
      id: "REAL",
      oid: "3",
      name: "LG Alžbětín",
      river: "Řezná",
      level: 42,
      flow: 1.76,
      measuredAt: "2026-12-30T11:00:00+01:00",
      meanFlow: 0.786,
      q355: 0.237,
      note: "",
      unreadable: null,
    });
  });

  it("keeps an outflow of zero, and takes a dash or a zero mean flow as missing", () => {
    expect(row("pvl", "VLOL")).toMatchObject({ flow: 0, meanFlow: null, q355: null });
    expect(row("pvl", "LUKA")).toMatchObject({ flow: null, level: null, measuredAt: null });
  });

  it("drops a level marked with an asterisk, which is metres above sea level", () => {
    expect(row("pla", "74")).toMatchObject({ level: null, flow: 269 });
    expect(row("poh", "3477")).toMatchObject({ level: null, flow: null, measuredAt: null });
  });

  it("keeps a level read up to an hour from the flow, under the flow's time", () => {
    // Povodí Ohře gives the level at 11:10 and the flow at 11:00.
    const benesov = { flow: 9.007, measuredAt: "2026-12-30T11:00:00+01:00" };
    expect(row("poh", "3410")).toMatchObject({ ...benesov, level: 93 });
    const withLevelAt = (hour: string) =>
      parseRiverOverview(page("poh").replace(/(>93<[\s\S]*?\( )11:10/, `$1${hour}`)).find(
        (r) => r.id === "3410",
      );
    expect(withLevelAt("10:00")).toMatchObject({ ...benesov, level: 93 });
    expect(withLevelAt("09:50")).toMatchObject({ ...benesov, level: null });
  });

  it("takes an hour that does not exist as no reading of that gauge only", () => {
    const html = page("pvl").replace(/(>1,760<[\s\S]*?\( )11:00/, "$124:00");
    const rows = parseRiverOverview(html);
    expect(rows).toHaveLength(8);
    // The level still has its own time.
    expect(rows.find((r) => r.id === "REAL")).toMatchObject({
      flow: null,
      level: 42,
      measuredAt: "2026-12-30T11:00:00+01:00",
    });
  });

  it("fails on a table it does not know", () => {
    const html = page("pla");
    expect(() => parseRiverOverview(html.replace(">průtok<", ">odtok<"))).toThrow(LayoutError);
    expect(() => parseRiverOverview(html.replace("<sub>355</sub>", "<sub>330</sub>"))).toThrow(
      /unknown column heading "Q330"/,
    );
    expect(() => parseRiverOverview(html.replace("SkryteDatumLbl", "x"))).toThrow(/clock/);
    expect(() => parseRiverOverview("<html></html>")).toThrow(LayoutError);
  });

  it("reads the date the page adds to a value that is not from its own day", () => {
    // Smikovský rybník, 2026-12-31.
    const html = page("pvl").replace(/(>42<[\s\S]*?\( )11:00 \)/, "$114:30 )<br/>28.12.2026");
    const only = html.replace(/>1,760<([\s\S]*?)\( 11:00 \)/, ">&mdash;<$1");
    expect(parseRiverOverview(only).find((r) => r.id === "REAL")).toMatchObject({
      level: 42,
      flow: null,
      measuredAt: "2026-12-28T14:30:00+01:00",
      unreadable: null,
    });
    // Beside today's flow, the old level is not one reading with it.
    expect(parseRiverOverview(html).find((r) => r.id === "REAL")).toMatchObject({
      level: null,
      flow: 1.76,
      measuredAt: "2026-12-30T11:00:00+01:00",
    });
  });

  it("gives no reading of a gauge with a cell it does not understand, and names the cell", () => {
    const rows = parseRiverOverview(page("pvl").replace(">1,760<", ">porucha<"));
    expect(rows).toHaveLength(8);
    expect(rows.find((r) => r.id === "REAL")).toMatchObject({
      level: null,
      flow: null,
      measuredAt: null,
      unreadable: expect.stringMatching(/^LG Alžbětín, flow: .*porucha/),
    });
    expect(rows.filter((r) => r.unreadable !== null)).toHaveLength(1);
  });
});

describe("measuredAt", () => {
  const clock = "2026-12-30T00:05:00+01:00";
  it("takes the hour as the page's day", () => {
    expect(measuredAt("00:00", clock)).toBe("2026-12-30T00:00:00+01:00");
  });
  it("takes an hour later than the page's clock as the day before", () => {
    expect(measuredAt("23:50", clock)).toBe("2026-12-29T23:50:00+01:00");
  });
  it("allows the station's clock to run a few minutes ahead", () => {
    expect(measuredAt("00:10", clock)).toBe("2026-12-30T00:10:00+01:00");
  });
  it("crosses the start of a month", () => {
    expect(measuredAt("23:00", "2027-01-01T01:00:00+01:00")).toBe("2026-12-31T23:00:00+01:00");
  });
});

describe("parseFloodStages", () => {
  const detail = readFileSync("test/fixtures/pmo/river-gauge.html", "utf8");

  it("reads the levels of the three stages, not the extreme flood", () => {
    expect(parseFloodStages(detail)).toEqual([210, 240, 260]);
  });

  it("gives null when the Povodí sets none", () => {
    const none = detail.replace(/>(210|240|260|345)</g, ">&mdash;<");
    expect(parseFloodStages(none)).toBeNull();
  });

  it("keeps the stages that are set", () => {
    expect(parseFloodStages(detail.replace(">210<", ">&mdash;<"))).toEqual([null, 240, 260]);
  });

  it("takes a gauge in metres above sea level without stages as one that has none", () => {
    // Orlice – Hradec Králové, 2026-12-30.
    const none = detail.replace(/>(210|240|260|345)</g, ">&mdash;<");
    expect(parseFloodStages(none.replaceAll("[cm]", "[m n.m.]"))).toBeNull();
    expect(() => parseFloodStages(detail.replaceAll("[cm]", "[m n.m.]"))).toThrow(/m n\.m\./);
  });

  it("rejects another unit and a page without the stages", () => {
    expect(() => parseFloodStages(detail.replaceAll("[cm]", "[m]"))).toThrow(/\[m\]/);
    expect(() => parseFloodStages("<html></html>")).toThrow(LayoutError);
  });
});
