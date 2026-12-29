import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import preact from "@preact/preset-vite";
import { defineConfig, type Plugin } from "vite";
import { themeHead } from "./src/web/theme.ts";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** Changes on every build; appended to data URLs so a new deploy is picked up past the cache. */
const buildId = process.env.GITHUB_SHA?.slice(0, 12) ?? Date.now().toString(36);

/**
 * `vite preview` answers like GitHub Pages: /nadrz/orlik redirects to /nadrz/orlik/, and an
 * address without a file gets 404.html with status 404 instead of the home page.
 */
function githubPagesPreview(dist: string): Plugin {
  const isFile = (path: string) => existsSync(path) && statSync(path).isFile();
  return {
    name: "github-pages-preview",
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        const path = decodeURIComponent(url.pathname);
        const file = join(dist, path);
        if (isFile(file) || isFile(join(file, "index.html"))) {
          if (!path.endsWith("/") && !isFile(file)) {
            res.writeHead(301, { Location: `${path}/${url.search}` }).end();
            return;
          }
          next();
          return;
        }
        res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
        res.end(readFileSync(join(dist, "404.html")));
      });
    },
  };
}

/** Writes the light and dark mode's script into every page's head, so no page paints without it. */
function theme(): Plugin {
  const mark = "<!-- theme -->";
  return {
    name: "theme-head",
    transformIndexHtml: {
      order: "pre",
      handler(html, { path }) {
        if (!html.includes(mark)) throw new Error(`${path} has no ${mark} in its head`);
        return html.replace(mark, themeHead);
      },
    },
  };
}

export default defineConfig({
  root: here("src/web"),
  publicDir: here("public"),
  plugins: [preact(), theme(), githubPagesPreview(here("dist"))],
  define: {
    __BUILD_ID__: JSON.stringify(buildId),
  },
  build: {
    outDir: here("dist"),
    emptyOutDir: true,
    target: "es2022",
    // Browsers without light-dark() (before 2024) get the same colours through variables.
    cssTarget: ["chrome94", "edge94", "firefox93", "safari15.4"],
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        main: here("src/web/index.html"),
        // Methodology page (data-transparency spec), served at /metodika/.
        metodika: here("src/web/metodika/index.html"),
        // River map (river-map spec), served at /reky/. Its own entry, so the reservoir
        // pages load neither its script nor its data.
        reky: here("src/web/reky/index.html"),
      },
    },
  },
});
