import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cachedFetcher } from "./cache.ts";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "rivers-cache-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** A server whose list grows between two rebuilds of the registry. */
const server = () => {
  const asked: string[] = [];
  let list = '["a"]';
  return {
    asked,
    grow: () => (list = '["a","b"]'),
    get: async (url: string) => {
      asked.push(url);
      if (url.endsWith("/list.json")) return { status: 200, body: list, error: null };
      if (url.endsWith("/missing.json")) return { status: 404, body: "", error: null };
      if (url.endsWith("/broken.json")) return { status: 503, body: "", error: null };
      return { status: 200, body: `curve of ${url}`, error: null };
    },
  };
};

describe("cachedFetcher (pnpm rivers:registry)", () => {
  it("fetches a file marked fresh every time, so a rebuild sees ČHMÚ's new gauges", async () => {
    const chmi = server();
    const first = cachedFetcher({ get: chmi.get, dir });
    expect(await first.get("https://x.test/list.json", { cache: false })).toBe('["a"]');
    chmi.grow();
    const second = cachedFetcher({ get: chmi.get, dir });
    expect(await second.get("https://x.test/list.json", { cache: false })).toBe('["a","b"]');
    expect(second.requests).toBe(1);
    expect(second.fromCache).toBe(0);
  });

  it("keeps pages that differ only in the query apart", async () => {
    const files = cachedFetcher({ get: server().get, dir });
    await files.get("https://x.test/Mereni.aspx?id=1&oid=1", { cache: true });
    expect(await files.get("https://x.test/Mereni.aspx?id=2&oid=1", { cache: true })).toContain(
      "id=2",
    );
    expect(files.fromCache).toBe(0);
  });

  it("reads a cached file without a request, across runs", async () => {
    const chmi = server();
    const first = cachedFetcher({ get: chmi.get, dir });
    await first.get("https://x.test/curves/1.json", { cache: true });
    const second = cachedFetcher({ get: chmi.get, dir });
    expect(await second.get("https://x.test/curves/1.json", { cache: true })).toBe(
      "curve of https://x.test/curves/1.json",
    );
    expect(chmi.asked).toHaveLength(1);
    expect(second.requests).toBe(0);
    expect(second.fromCache).toBe(1);
  });

  it("remembers that ČHMÚ has no such file", async () => {
    const chmi = server();
    const fetcher = cachedFetcher({ get: chmi.get, dir });
    expect(await fetcher.get("https://x.test/missing.json", { cache: true })).toBeNull();
    expect(await fetcher.get("https://x.test/missing.json", { cache: true })).toBeNull();
    expect(chmi.asked).toHaveLength(1);
  });

  it("throws on any other failure and caches nothing", async () => {
    const chmi = server();
    const fetcher = cachedFetcher({ get: chmi.get, dir });
    await expect(fetcher.get("https://x.test/broken.json", { cache: true })).rejects.toThrow(
      "https://x.test/broken.json: 503",
    );
    await expect(fetcher.get("https://x.test/broken.json", { cache: true })).rejects.toThrow();
    expect(chmi.asked).toHaveLength(2);
  });
});
