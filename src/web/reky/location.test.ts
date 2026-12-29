import { describe, expect, it, vi } from "vitest";
import { gaugeUrl, resolveGauge } from "./location.ts";

const slugs = ["sazava-kacov", "vltava-vyssi-brod", "sumperk-nahon"];
const at = (search: string, hash = "") => ({ pathname: "/reky/", search, hash });

// river-map spec, "Link to a gauge"
describe("resolveGauge", () => {
  it("selects the gauge of a shared link and leaves the address alone", () => {
    const replace = vi.fn();
    expect(resolveGauge(slugs, at("?vodocet=sazava-kacov"), replace)).toBe("sazava-kacov");
    expect(replace).not.toHaveBeenCalled();
  });

  // Review focus 4: a link typed or pasted with capitals and diacritics.
  it("accepts a name with capitals and diacritics and rewrites the address", () => {
    const replace = vi.fn();
    expect(resolveGauge(slugs, at("?vodocet=S%C3%A1zava-K%C3%A1cov"), replace)).toBe(
      "sazava-kacov",
    );
    expect(replace).toHaveBeenCalledWith("/reky/?vodocet=sazava-kacov");
    expect(resolveGauge(slugs, at("?vodocet=Vltava%20Vy%C5%A1%C5%A1%C3%AD%20Brod"), vi.fn())).toBe(
      "vltava-vyssi-brod",
    );
  });

  it("drops an unknown gauge from the address and selects nothing", () => {
    const replace = vi.fn();
    expect(
      resolveGauge(slugs, at("?vodocet=neexistuje&ted=2026-11-22T12:00", "#mapa"), replace),
    ).toBe(null);
    expect(replace).toHaveBeenCalledWith("/reky/?ted=2026-11-22T12%3A00#mapa");
  });

  it("drops an empty value", () => {
    const replace = vi.fn();
    expect(resolveGauge(slugs, at("?vodocet="), replace)).toBe(null);
    expect(replace).toHaveBeenCalledWith("/reky/");
  });

  it("selects nothing without the parameter, and leaves the reservoirs' parameter alone", () => {
    const replace = vi.fn();
    expect(resolveGauge(slugs, at(""), replace)).toBe(null);
    expect(resolveGauge(slugs, at("?stanice=pvl-orlik"), replace)).toBe(null);
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("gaugeUrl", () => {
  it("is the river page with the gauge, keeping other parameters", () => {
    expect(gaugeUrl("sazava-kacov", at(""))).toBe("/reky/?vodocet=sazava-kacov");
    expect(gaugeUrl("sazava-kacov", at("?ted=x&vodocet=labe-decin", "#h"))).toBe(
      "/reky/?ted=x&vodocet=sazava-kacov#h",
    );
  });

  it("is the bare river page with nothing selected", () => {
    expect(gaugeUrl(null, at("?vodocet=sazava-kacov"))).toBe("/reky/");
  });
});
