import { formatDateTime } from "../format.ts";
import { DamIcon, Logo, MoonIcon, RiverIcon, SunIcon } from "../icons.tsx";
import { MAP_COUNTS, RIVERS_PATH } from "../../shared/pages.ts";

/** The site's two maps; each has its own wordmark. */
export type SitePage = "nadrze" | "reky";

/** Wordmark; the final display name is still an open question (design.md). */
export const SITE_NAME = "Stav nádrží";
export const WORDMARK: Record<SitePage, string> = { nadrze: SITE_NAME, reky: "Stav řek" };

const SWITCH = [
  {
    page: "nadrze",
    href: "/",
    label: "Nádrže",
    about: `naplnění ${MAP_COUNTS.nadrze} přehrad`,
    icon: <DamIcon />,
  },
  {
    page: "reky",
    href: RIVERS_PATH,
    label: "Řeky",
    about: `průtoky na ${MAP_COUNTS.reky} stanicích`,
    icon: <RiverIcon />,
  },
];

export function Header({
  lastSuccessfulFetch,
  page = "nadrze",
}: {
  lastSuccessfulFetch: string | null;
  /** The map being shown; null on a page that is neither. */
  page?: SitePage | null;
}) {
  return (
    <header class="site-header">
      <div class="brand">
        <Logo />
        <span>{WORDMARK[page ?? "nadrze"]}</span>
      </div>
      {lastSuccessfulFetch && (
        <p class="header-meta">Aktualizováno {formatDateTime(lastSuccessfulFetch)}</p>
      )}
      {/* Works through theme.ts, which runs on every page; the stylesheet shows one of the names. */}
      <button type="button" class="theme-toggle">
        <span class="to-light">
          <SunIcon />
          <span class="name">Světlý režim</span>
        </span>
        <span class="to-dark">
          <MoonIcon />
          <span class="name">Tmavý režim</span>
        </span>
      </button>
      {/* Two plain links: each map is its own page (river-map spec, "Switch between the maps"). */}
      <nav class="map-switch" aria-label="Mapy">
        {SWITCH.map((link) => (
          <a
            key={link.page}
            href={link.href}
            aria-current={link.page === page ? "page" : undefined}
          >
            {link.icon}
            <span class="label">{link.label}</span> <span class="about">{link.about}</span>
            <span class="go" aria-hidden="true">
              Zobrazit →
            </span>
          </a>
        ))}
      </nav>
    </header>
  );
}
