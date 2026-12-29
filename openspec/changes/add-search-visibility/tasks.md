# Tasks: search visibility

## 1. Prerendering

- [x] 1.1 Add the SSR entry and `scripts/site/prerender.ts`, run from `pnpm build`; verify the built `dist/index.html` contains the headline and every station name without running JavaScript
- [x] 1.2 Embed the day's data in each page and start `App` from it; verify in a browser test that the skeleton never appears on a built page and the content matches the prerendered HTML

## 2. Station pages

- [x] 2.1 Write `dist/nadrz/{slug}/index.html` for every shown station with the card open, and fail the build on duplicate slugs; verify a unit test for slugs and a browser test that /nadrz/orlik/ opens with VD Orlík's card
- [x] 2.2 Replace the address on selection and redirect `?stanice=` links before the first render; verify browser tests for selection, old links, unknown ids and the back button
- [x] 2.3 Copy the station page address from "Odkaz na tuto nádrž"; verify a unit test for the copied URL
- [x] 2.4 Write `404.html` with `noindex`; verify the preview server returns it for an unknown station path

## 3. Head tags, structured data and FAQ

- [x] 3.1 Add canonical, description, Open Graph and Twitter tags to every page, the methodology page included; verify a unit test of the generated head for the home and a station page
- [x] 3.2 Render and commit the 1200×630 share image with `pnpm og:build`; verify its size and that every page references it
- [ ] 3.3 Add JSON-LD (`WebSite`, `Dataset`, `FAQPage` on home; `Reservoir`, `BreadcrumbList` on station pages); verify a unit test that the JSON parses and has the required fields, and check one page in Google's Rich Results Test after deploy (unit test done; Rich Results Test after deploy)
- [x] 3.4 Add the "Časté otázky" section answered from the day's data; verify unit tests for the answers and the axe check in the browser tests

## 4. Crawler and AI files

- [x] 4.1 Add `robots.txt` and generate `sitemap.xml`; verify the sitemap lists every page with the build date
- [x] 4.2 Add `llms.txt` and generate `stav.md`; verify a unit test of `stav.md` for a fixture
- [x] 4.3 Count visits by page path; verify unit tests for the home page, a station page and an old `?stanice=` link

## 5. Launch checks

- [ ] 5.1 Check page weight and speed after the change; verify the mobile Lighthouse LCP stays at 2.5 s or less and the HTML of a page is under 30 KB gzipped (HTML 19 KB home, 17 KB station page; CLS ≤ 0.02; LCP 2.9 s home as before the change, 3.2 s station page: over budget because of the web fonts, see design.md Risks)
- [ ] 5.2 Have the owner verify the domain in Google Search Console and Bing Webmaster Tools (DNS TXT records at Active24) and submit the sitemap; verify both show the sitemap as read

## 6. Internal links, headings and titles

- [x] 6.1 Make each row of the station list a link to its station's page, a plain click still opening the card in place; verify unit tests for the addresses and for Ctrl/Cmd/Shift clicks, and a browser test that a row leads to the page without JavaScript
- [x] 6.2 Make the station's name the only `h1` while its card is open, with the headline unchanged in looks; verify unit tests of both pages' headings and a browser test that the headline's style is the same
- [x] 6.3 Use the searched words in the titles of the home, station and river pages; verify unit tests of the titles

## 7. River page markup and reports to search engines

- [x] 7.1 Describe the river data as a `Dataset` with ČHMÚ's open data as its source, and add the breadcrumbs; verify unit tests of the markup, also before the first collection
- [x] 7.2 Render and commit the river page's share image with `pnpm og:build`; verify its size, that only the river page uses it, and look at it
- [x] 7.3 Write the page versions and the key file in the build, and report changed pages after a deploy; verify unit tests for changed, new and removed pages, for the switch to Bing and for a failure, a browser test that both files are served, and that a build of the same data some hours later reports nothing while a changed level of one station reports that station only
- [ ] 7.4 After the first deploy, verify that the run's `report` job shows an accepted answer (200 or 202) and that a second deploy without a change reports nothing
