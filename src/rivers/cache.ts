/**
 * Files of ČHMÚ kept on disk between rebuilds of the gauge registry (`pnpm rivers:registry`).
 * The flow-duration curves change once in years and are cached; the gauge lists are asked for
 * every time, or a rebuild would never see a gauge ČHMÚ added. The gauge pages of the Povodí are
 * kept the same way (`pnpm rivers:povodi`), each Povodí in a folder of its own.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

/** Cached in place of a file ČHMÚ does not have. */
const MISSING = "404";

export interface CachedFetcher {
  /** The file's text, or null when ČHMÚ has none (404). Throws on any other failure. */
  get(url: string, options: { cache: boolean }): Promise<string | null>;
  /** Requests sent so far. */
  readonly requests: number;
  /** Files answered from the cache so far. */
  readonly fromCache: number;
}

export function cachedFetcher(options: {
  get: (url: string) => Promise<{ status: number | null; body: string; error: string | null }>;
  dir: string;
}): CachedFetcher {
  let requests = 0;
  let fromCache = 0;
  return {
    get requests() {
      return requests;
    },
    get fromCache() {
      return fromCache;
    },
    async get(url, { cache }) {
      const { pathname, search } = new URL(url);
      const cached = join(options.dir, `${pathname}${search}`.replaceAll("/", "_"));
      if (cache) {
        const text = await readFile(cached, "utf8").catch(() => null);
        if (text !== null) {
          fromCache += 1;
          return text === MISSING ? null : text;
        }
      }
      requests += 1;
      const result = await options.get(url);
      if (result.status !== 200 && result.status !== 404) {
        throw new Error(`${url}: ${result.status ?? result.error}`);
      }
      const text = result.status === 404 ? null : result.body;
      await mkdir(dirname(cached), { recursive: true });
      await writeFile(cached, text ?? MISSING);
      return text;
    },
  };
}
