import { describe, expect, it, vi } from "vitest";
import {
  changedPaths,
  INDEXNOW_KEY,
  pageVersion,
  parseVersions,
  reportChanges,
  submission,
} from "./indexnow.ts";

describe("page versions (search-visibility spec, Changes reported to search engines)", () => {
  it("changes with the text of a page, not with its markup", () => {
    const page = pageVersion("Titulek", "Popis", '<p class="a">Hladina 334,89 m</p>');
    expect(pageVersion("Titulek", "Popis", '<p class="b">Hladina  334,89 m</p>')).toBe(page);
    expect(pageVersion("Titulek", "Popis", '<p class="a">Hladina 334,90 m</p>')).not.toBe(page);
    expect(pageVersion("Titulek", "Jiný popis", '<p class="a">Hladina 334,89 m</p>')).not.toBe(
      page,
    );
    expect(pageVersion("Jiný titulek", "Popis", '<p class="a">Hladina 334,89 m</p>')).not.toBe(
      page,
    );
  });

  it("reports pages that are new, changed or gone", () => {
    const live = { "/": "a", "/reky/": "b", "/nadrz/zrusena/": "c" };
    const built = { "/": "a", "/reky/": "B", "/nadrz/nova/": "d" };
    expect(changedPaths(built, live)).toEqual(["/reky/", "/nadrz/nova/", "/nadrz/zrusena/"]);
    expect(changedPaths(live, live)).toEqual([]);
  });

  it("reports every page when the live site has no versions yet", () => {
    expect(changedPaths({ "/": "a", "/reky/": "b" }, null)).toEqual(["/", "/reky/"]);
  });

  it("takes a file that is not a list of versions for none", () => {
    expect(parseVersions('{"/":"a"}')).toEqual({ "/": "a" });
    expect(parseVersions("<!doctype html>")).toBeNull();
    expect(parseVersions("[1]")).toBeNull();
    expect(parseVersions('{"/":1}')).toBeNull();
    expect(parseVersions("null")).toBeNull();
  });
});

describe("report to the search engines", () => {
  const ok = () => new Response(null, { status: 202 });
  const body = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string) as unknown;

  it("names the host, the key and the full addresses", () => {
    expect(INDEXNOW_KEY).toMatch(/^[a-f0-9]{32}$/);
    expect(submission(["/", "/nadrz/orlik/"])).toEqual({
      host: "stavvody.cz",
      key: INDEXNOW_KEY,
      keyLocation: `https://stavvody.cz/${INDEXNOW_KEY}.txt`,
      urlList: ["https://stavvody.cz/", "https://stavvody.cz/nadrz/orlik/"],
    });
  });

  it("tells Seznam only, because the engines pass a report on to each other", async () => {
    const send = vi.fn<typeof fetch>(() => Promise.resolve(ok()));
    expect(await reportChanges(["/reky/"], send)).toEqual({ ok: true, lines: ["Seznam: 202"] });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toBe("https://search.seznam.cz/indexnow");
    expect(send.mock.calls[0]![1]).toMatchObject({
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
    expect(body(send.mock.calls[0]!)).toEqual(submission(["/reky/"]));
  });

  it("tells Bing when Seznam refuses or cannot be reached", async () => {
    const refused = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockResolvedValueOnce(ok());
    expect(await reportChanges(["/"], refused)).toEqual({
      ok: true,
      lines: ["Seznam: 429", "Bing: 202"],
    });
    expect(refused.mock.calls[1]![0]).toBe("https://www.bing.com/indexnow");

    const down = vi.fn<typeof fetch>().mockRejectedValue(new Error("timeout"));
    expect(await reportChanges(["/"], down)).toEqual({
      ok: false,
      lines: ["Seznam: Error: timeout", "Bing: Error: timeout"],
    });
  });

  it("sends nothing when nothing changed", async () => {
    const send = vi.fn<typeof fetch>();
    expect(await reportChanges([], send)).toEqual({ ok: true, lines: ["No page changed."] });
    expect(send).not.toHaveBeenCalled();
  });
});
