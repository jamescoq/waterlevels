// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { homeUrl, readEmbeddedLatest, resolveLocation, selectionUrl } from "./data.ts";

const ids = ["pvl-orlik", "pod-slezska-harta"];
const at = (url: string) => {
  const u = new URL(url, "https://stavvody.cz");
  return { pathname: u.pathname, search: u.search, hash: u.hash };
};

describe("resolveLocation", () => {
  it("opens the station of a station page without touching the address", () => {
    const replace = vi.fn();
    expect(resolveLocation(ids, at("/nadrz/orlik/"), replace)).toBe("pvl-orlik");
    expect(replace).not.toHaveBeenCalled();
  });

  it("turns an old ?stanice= link into the station page", () => {
    const replace = vi.fn();
    expect(resolveLocation(ids, at("/?stanice=pod-slezska-harta"), replace)).toBe(
      "pod-slezska-harta",
    );
    expect(replace).toHaveBeenCalledWith("/nadrz/slezska-harta/");
  });

  it("keeps other parameters and the hash", () => {
    const replace = vi.fn();
    resolveLocation(ids, at("/?ted=2026-11-22T12:00&stanice=pvl-orlik#x"), replace);
    expect(replace).toHaveBeenCalledWith("/nadrz/orlik/?ted=2026-11-22T12%3A00#x");
  });

  it("drops an unknown id and selects nothing", () => {
    const replace = vi.fn();
    expect(resolveLocation(ids, at("/?stanice=neexistuje"), replace)).toBeNull();
    expect(replace).toHaveBeenCalledWith("/");
  });

  it("selects nothing on the home page", () => {
    expect(resolveLocation(ids, at("/"), vi.fn())).toBeNull();
  });
});

describe("selectionUrl", () => {
  it("is the station page, keeping other parameters", () => {
    expect(selectionUrl("pvl-orlik", at("/nadrz/slezska-harta/"))).toBe("/nadrz/orlik/");
    expect(selectionUrl("pvl-orlik", at("/?ted=x&stanice=pod-slezska-harta"))).toBe(
      "/nadrz/orlik/?ted=x",
    );
  });
});

describe("homeUrl", () => {
  it("is the map's address again once a card is closed, keeping other parameters", () => {
    expect(homeUrl(at("/nadrz/orlik/"))).toBe("/");
    expect(homeUrl(at("/nadrz/orlik/?ted=x&stanice=pvl-orlik"))).toBe("/?ted=x");
  });
});

describe("readEmbeddedLatest", () => {
  it("reads the data a built page carries, and nothing on the dev server", () => {
    document.body.innerHTML = "";
    expect(readEmbeddedLatest()).toBeNull();
    document.body.innerHTML = `<script type="application/json" id="initial-data">{"schemaVersion":1}</script>`;
    expect(readEmbeddedLatest()).toEqual({ schemaVersion: 1 });
  });
});
