import { beforeAll, describe, expect, it } from "vitest";
import { faqItems } from "./faq.ts";
import { NBSP } from "./format.ts";
import { buildView, type View } from "./model.ts";
import { FIXTURE_NOW, fixtureLatest } from "../../test/fixture-latest.ts";
import type { Latest } from "../shared/latest.ts";

let latest: Latest;
let view: View;
beforeAll(async () => {
  latest = await fixtureLatest();
  view = buildView(latest, FIXTURE_NOW);
});
const answers = (v: View) => faqItems(v).map((item) => item.answer.replaceAll(NBSP, " "));

describe("Časté otázky (search-visibility spec, Questions and answers)", () => {
  it("answers how full the reservoirs are from the day's headline", () => {
    expect(answers(view)[0]).toBe(
      "Podle dat z 22. 11. 2026: v 41 z 117 nádrží je zásoba vody nad 70 % (nad zásobní hladinou 12, vysoká zásoba 29). Souhrnná naplněnost zásobních prostorů je 56 %. Střední zásoba (40–70 %): 34 nádrží, nízká zásoba (pod 40 %): 11 nádrží, mimo hodnocení: 31 nádrží.",
    );
  });

  it("names the three least filled reservoirs, lowest first", () => {
    expect(answers(view)[1]).toMatch(
      /^Nejméně naplněné zásobní prostory mají VD Nové Mlýny - Střední nádrž \(0 %\), VD Soběnov \(5 %\) a VD Mohelno \(6 %\)\./,
    );
  });

  it("lists the reservoirs above the storage level by name", () => {
    expect(answers(view)[2]).toContain(": 12 nádrží – Bedřichov, Fojtka,");
    expect(answers(view)[2]).toMatch(/ a VD Záskalská\.$/);
  });

  it("counts the grey statuses and names the last fetch", () => {
    expect(answers(view)[3]).toContain("Bez dat: 28 ");
    expect(answers(view)[3]).toContain("Jen hladina: 3 ");
    expect(answers(view)[4]).toContain("poslední stažení proběhlo 22. 11. 2026, 11:00");
  });

  it("says there are no figures before the first collection", () => {
    const empty = buildView({ ...latest, lastSuccessfulFetch: null }, FIXTURE_NOW);
    expect(answers(empty)[0]).toMatch(/^Aktuální data nejsou k dispozici\./);
    expect(answers(empty)[4]).not.toContain("poslední stažení");
  });
});
