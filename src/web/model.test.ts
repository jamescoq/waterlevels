import { beforeAll, describe, expect, it } from "vitest";
import { buildView, noteFor, shownFill, stationAria, type View } from "./model.ts";
import { FIXTURE_NOW, fixtureLatest } from "../../test/fixture-latest.ts";

let view: View;
beforeAll(async () => {
  view = buildView(await fixtureLatest(), FIXTURE_NOW);
});

describe("a zero-height storage zone (station-status spec, Level only)", () => {
  it("shows Nové Mlýny - Střední nádrž as Jen hladina with its note and no fill", () => {
    const s = view.byId.get("pmo-nove-mlyny-stredni-nadrz")!;
    expect(s.status).toBe("level-only");
    expect(s.levelOnlyReason).toBe("zero-height-zone");
    expect(shownFill(s)).toBeNull();
    expect(s.storageFilled).toBeNull();
    expect(noteFor(s)).toBe(
      "Zásobní hladina je u této nádrže stejná jako hladina stálého nadržení. Povodí proto uvádí naplnění jen jako 0, nebo 100 %, a my ho neukazujeme.",
    );
    expect(stationAria(s)).toBe("VD Nové Mlýny - Střední nádrž: jen hladina");
  });

  it("keeps the other level-only notes", () => {
    const notes = view.stations
      .filter((s) => s.status === "level-only" && s.levelOnlyReason !== "zero-height-zone")
      .map(noteFor);
    expect(notes.length).toBeGreaterThan(0);
    for (const note of notes) expect(note).not.toContain("stálého nadržení");
  });
});

describe("a paused source collected locally before (station-detail spec)", () => {
  it("dates the last known values instead of saying the data is not collected", () => {
    const flaje = view.byId.get("poh-flaje")!;
    expect(noteFor(flaje)).toMatch(/^Data z Povodí Ohře zatím nestahujeme\./);
    expect(noteFor({ ...flaje, isLastKnown: true, measuredAt: "2026-11-15T10:00:00+01:00" })).toBe(
      "Data z Povodí Ohře nestahujeme každý den. Poslední známé hodnoty jsou z 15. 11. 2026, aktuální stav najdete na webu Povodí.",
    );
  });
});
