import { describe, expect, it } from "vitest";
import {
  buildRiverView,
  changeText,
  daysSentence,
  flowText,
  gaugeAria,
  levelText,
  stationsText,
} from "./view.ts";
import type { Rivers } from "../../shared/rivers.ts";

type Gauge = Rivers["gauges"][number];
/** The texts use non-breaking spaces between a number and its unit. */
const plain = (text: string) => text.replace(/\u00a0/g, " ");
const now = new Date("2026-12-29T12:00:00Z");
const curve: [number, number][] = [
  [30, 5.43],
  [90, 2.63],
  [240, 0.964],
  [270, 0.848],
  [364, 0.259],
];

let n = 0;
const gauge = (state: Gauge["state"], over: Partial<Gauge> = {}): Gauge => {
  n += 1;
  return {
    id: String(n).padStart(6, "0"),
    slug: `reka-${n}`,
    river: "Řeka",
    name: `Stanice ${n}`,
    area: "labe",
    x: 100,
    y: 100,
    source: "chmi",
    url: null,
    meanFlow: 2,
    curve: state === "no-comparison" ? null : curve,
    flood: null,
    reading: {
      measuredAt: "2026-12-29T08:00:00.000Z",
      flow: state === "low" ? 0.5 : state === "usual" ? 1.5 : 4,
      level: 100,
      flowChange3h: null,
      levelChange3h: null,
      affected: false,
    },
    state,
    floodStage: null,
    ...over,
  };
};
const rivers = (gauges: Gauge[]): Rivers => ({
  schemaVersion: 1,
  builtAt: "2026-12-29T09:00:00.000Z",
  collectedAt: "2026-12-29T08:30:00.000Z",
  gauges,
});
const many = (low: number, usual: number, high: number) => [
  ...Array.from({ length: low }, () => gauge("low")),
  ...Array.from({ length: usual }, () => gauge("usual")),
  ...Array.from({ length: high }, () => gauge("high")),
];

describe("buildRiverView (river-map spec, Headline and notes)", () => {
  it("names the most common state among the compared gauges", () => {
    const view = buildRiverView(rivers([...many(80, 159, 211), gauge("no-comparison")]), now);
    expect(view.headline).toBe("Na 211 z 450 stanic je vysoký průtok");
    // The page sets these numbers in the accent colour, as the reservoir page does.
    expect(view.headlineCount).toBe("211 z 450");
    expect(view.counts).toEqual({
      low: 80,
      usual: 159,
      high: 211,
      "no-comparison": 1,
      stale: 0,
      flood: 0,
    });
  });

  it("words each state", () => {
    expect(buildRiverView(rivers(many(5, 3, 1)), now).headline).toBe(
      "Na 5 z 9 stanic je nízký průtok",
    );
    expect(buildRiverView(rivers(many(1, 3, 1)), now).headline).toBe(
      "Na 3 z 5 stanic je běžný průtok",
    );
  });

  it("breaks a tie in the order high, usual, low", () => {
    expect(buildRiverView(rivers(many(4, 4, 4)), now).headline).toMatch(
      /^Na 4 z 12 stanic je vysoký průtok$/,
    );
    expect(buildRiverView(rivers(many(4, 4, 1)), now).headline).toMatch(
      /^Na 4 z 9 stanic je běžný průtok$/,
    );
  });

  it("says so when no gauge is rated", () => {
    const later = new Date("2027-01-05T12:00:00Z");
    const view = buildRiverView(rivers(many(2, 2, 2)), later);
    expect(view.headline).toBe("Aktuální data o řekách nejsou k dispozici");
    expect(view.headlineCount).toBeNull();
    expect(view.counts.stale).toBe(6);
    expect(buildRiverView(rivers([]), now).headline).toBe(
      "Aktuální data o řekách nejsou k dispozici",
    );
  });
});

describe("buildRiverView (river-status spec, State from the usual flows)", () => {
  it("shows a gauge without current data when its value is over 36 hours old", () => {
    const old = (hours: number) =>
      gauge("high", {
        floodStage: 2,
        reading: {
          measuredAt: new Date(now.getTime() - hours * 3600_000).toISOString(),
          flow: 4,
          level: 300,
          flowChange3h: null,
          levelChange3h: null,
          affected: false,
        },
      });
    const view = buildRiverView(rivers([old(37), old(36), gauge("usual", { reading: null })]), now);
    expect(view.gauges.map((g) => g.shown)).toEqual(["stale", "high", "stale"]);
    // A gauge without current data carries no flood stage.
    expect(view.gauges.map((g) => g.floodStage)).toEqual([null, 2, null]);
    expect(view.counts).toMatchObject({ stale: 2, high: 1, flood: 1 });
    // The last value stays, for the card.
    expect(view.gauges[0]!.reading?.flow).toBe(4);
  });

  it("keeps the data's order and the collection time", () => {
    const data = rivers([gauge("low"), gauge("high"), gauge("usual")]);
    const view = buildRiverView(data, now);
    expect(view.gauges.map((g) => g.slug)).toEqual(data.gauges.map((g) => g.slug));
    expect(view.collectedAt).toBe("2026-12-29T08:30:00.000Z");
  });
});

describe("river texts", () => {
  it("names a mark for assistive technology", () => {
    const view = buildRiverView(
      rivers([gauge("usual", { river: "Sázava", name: "Kácov", floodStage: 1 })]),
      now,
    );
    expect(gaugeAria(view.gauges[0]!)).toBe("Sázava – Kácov: Běžný průtok, 1. povodňový stupeň");
  });

  it("counts gauges in Czech", () => {
    expect([0, 1, 2, 3, 4, 5, 9, 21, 548].map(stationsText).map(plain)).toEqual([
      "0 stanic",
      "1 stanice",
      "2 stanice",
      "3 stanice",
      "4 stanice",
      "5 stanic",
      "9 stanic",
      "21 stanic",
      "548 stanic",
    ]);
  });

  it("writes flows with three significant digits and a decimal comma", () => {
    expect([0.0042, 0.84, 0.848, 2.65995, 12.74, 134.2, 1500].map(flowText).map(plain)).toEqual([
      "0,004 m³/s",
      "0,840 m³/s",
      "0,848 m³/s",
      "2,66 m³/s",
      "12,7 m³/s",
      "134 m³/s",
      "1500 m³/s",
    ]);
  });

  it("writes levels in whole centimetres unless the gauge gives a fraction", () => {
    expect([103, 20.8, -4].map(levelText).map(plain)).toEqual(["103 cm", "20,8 cm", "−4 cm"]);
  });

  // river-status spec, "Change before the measurement"
  it("words the change before the measurement", () => {
    expect(plain(changeText(4, "level"))).toBe("↗ +4 cm");
    expect(plain(changeText(-3, "level"))).toBe("↘ −3 cm");
    expect(plain(changeText(0.4, "level"))).toBe("beze změny");
    expect(plain(changeText(-0.12, "flow"))).toBe("↘ −0,12 m³/s");
    expect(plain(changeText(0.004, "flow"))).toBe("beze změny");
    expect(plain(changeText(1.5, "flow"))).toBe("↗ +1,50 m³/s");
    expect(plain(changeText(null, "flow"))).toBe("neznámá");
  });

  // river-status spec, "Place in the year"
  it("says on how many days the gauge carries at least that flow", () => {
    expect(daysSentence(0.906, curve)).toBe("Aspoň tolik vody tu teče asi 255 dní v roce.");
    expect(daysSentence(5.43, curve)).toBe("Aspoň tolik vody tu teče méně než 30 dní v roce.");
    expect(daysSentence(0.2, curve)).toBe("Aspoň tolik vody tu teče skoro celý rok.");
  });
});
