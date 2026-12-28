import { describe, expect, it } from "vitest";
import { NBSP } from "./format.ts";
import {
  axisDate,
  chartPoints,
  extremesText,
  nearestIndex,
  readingText,
  segments,
  summaryText,
} from "./history.ts";
import type { History } from "../shared/history.ts";

const history = (values: [string, number][]): History => ({
  schemaVersion: 1,
  id: "pvl-orlik",
  dates: values.map(([d]) => d),
  fillPct: values.map(([, v]) => v),
});
const points = (values: [string, number][]) => chartPoints(history(values));
const plain = (text: string | null) => text?.replaceAll(NBSP, " ");

describe("chartPoints", () => {
  it("places days by date and fills on the fixed 0–100 % axis", () => {
    expect(
      points([
        ["2026-12-01", 0],
        ["2026-12-02", 25],
        ["2026-12-05", 100],
      ]).map(({ x, y }) => [x, y]),
    ).toEqual([
      [0, 100],
      [25, 75],
      [100, 0],
    ]);
  });

  it("draws a fill over 100 % at the top and keeps the published value", () => {
    const [, over] = points([
      ["2026-12-01", 90],
      ["2026-12-02", 112.4],
    ]);
    expect(over).toMatchObject({ y: 0, value: 112.4 });
  });

  it("counts days across the change to summer time", () => {
    expect(
      points([
        ["2027-03-27", 1],
        ["2027-03-28", 1],
        ["2027-03-29", 1],
      ]).map((p) => p.x),
    ).toEqual([0, 50, 100]);
  });

  it("needs two days for a chart", () => {
    expect(points([])).toEqual([]);
    expect(points([["2026-12-01", 50]])).toEqual([]);
  });
});

describe("segments", () => {
  it("joins neighbouring days with a line and bridges missing days", () => {
    const p = points([
      ["2026-12-01", 0],
      ["2026-12-02", 0],
      ["2026-12-04", 0],
      ["2026-12-05", 0],
    ]);
    expect(segments(p)).toEqual({
      measured: "M0,100L25,100M75,100L100,100",
      gaps: "M25,100L75,100",
    });
  });

  it("keeps a day between two gaps in the line, as a dot", () => {
    const p = points([
      ["2026-12-01", 0],
      ["2026-12-03", 0],
      ["2026-12-05", 0],
    ]);
    expect(segments(p)).toEqual({
      measured: "M0,100L0,100M50,100L50,100M100,100L100,100",
      gaps: "M0,100L50,100M50,100L100,100",
    });
  });
});

describe("nearestIndex", () => {
  it("finds the measured day closest to the pointer", () => {
    const p = points([
      ["2026-12-01", 0],
      ["2026-12-02", 0],
      ["2026-12-11", 0],
    ]);
    expect([-5, 4, 6, 54, 56, 140].map((x) => nearestIndex(p, x))).toEqual([0, 0, 1, 1, 2, 2]);
  });
});

describe("texts", () => {
  it("reads a day with one decimal place", () => {
    const [first] = points([
      ["2026-12-05", 23.91],
      ["2026-12-06", 1],
    ]);
    expect(plain(readingText(first!))).toBe("5. 12. 2026: 23,9 %");
  });

  it("labels the axis with the year only when the history spans more years", () => {
    expect(plain(axisDate("2026-11-23", false))).toBe("23. 11.");
    expect(plain(axisDate("2026-11-23", true))).toBe("23. 11. 2026");
  });

  it("says the change over exactly 30 days", () => {
    const over30 = (from: number, to: number) =>
      plain(
        summaryText(
          points([
            ["2026-11-20", 99],
            ["2026-11-28", from],
            ["2026-12-28", to],
          ]),
          true,
        ),
      );
    expect(over30(24.01, 28.67)).toBe("Za 30 dní: +5 procentních bodů");
    expect(over30(24, 25)).toBe("Za 30 dní: +1 procentní bod");
    expect(over30(25, 22)).toBe("Za 30 dní: −3 procentní body");
    expect(over30(25, 25.4)).toBe("Za 30 dní: beze změny");
    expect(over30(25.4, 25)).toBe("Za 30 dní: beze změny");
  });

  it("names the period when there is no day 30 days back or the data is not current", () => {
    const short = points([
      ["2026-12-15", 79.42],
      ["2026-12-28", 97.49],
    ]);
    expect(plain(summaryText(short, true))).toBe("Od 15. 12. do 28. 12.: +18 procentních bodů");
    const old = points([
      ["2026-11-10", 5],
      ["2026-11-20", 10],
      ["2026-12-20", 20],
    ]);
    expect(plain(summaryText(old, false))).toBe("Od 20. 11. do 20. 12.: +10 procentních bodů");
    const acrossYears = points([
      ["2026-12-31", 10],
      ["2027-01-02", 12],
    ]);
    expect(plain(summaryText(acrossYears, true))).toBe(
      "Od 31. 12. 2026 do 2. 1. 2027: +2 procentní body",
    );
  });

  it("has nothing to compare when only the last day falls in the 30 days", () => {
    const p = points([
      ["2026-10-01", 5],
      ["2026-12-20", 20],
    ]);
    expect(summaryText(p, true)).toBeNull();
  });

  it("describes the range for screen readers", () => {
    const p = points([
      ["2026-12-01", 24.4],
      ["2026-12-09", 22.81],
      ["2026-12-28", 28.67],
    ]);
    expect(plain(extremesText(p))).toBe(
      "Nejméně 22,8 % (9. 12. 2026), nejvíce 28,7 % (28. 12. 2026).",
    );
  });
});
