import { formatDateTime } from "../format.ts";
import { Logo } from "../icons.tsx";
import { RIVERS_PATH } from "../../shared/pages.ts";

/** The site's two maps; each has its own wordmark. */
export type SitePage = "nadrze" | "reky";

/** Wordmark; the final display name is still an open question (design.md). */
export const SITE_NAME = "Stav nádrží";
export const WORDMARK: Record<SitePage, string> = { nadrze: SITE_NAME, reky: "Stav řek" };

const SWITCH: { page: SitePage; href: string; label: string }[] = [
  { page: "nadrze", href: "/", label: "Nádrže" },
  { page: "reky", href: RIVERS_PATH, label: "Řeky" },
];

export function Header({
  lastSuccessfulFetch,
  page = "nadrze",
}: {
  lastSuccessfulFetch: string | null;
  page?: SitePage;
}) {
  return (
    <header class="site-header">
      <div class="brand">
        <Logo />
        <span>{WORDMARK[page]}</span>
      </div>
      {/* Two plain links: each map is its own page (river-map spec, "Switch between the maps"). */}
      <nav class="map-switch" aria-label="Mapy">
        {SWITCH.map((link) => (
          <a
            key={link.page}
            href={link.href}
            aria-current={link.page === page ? "page" : undefined}
          >
            {link.label}
          </a>
        ))}
      </nav>
      {lastSuccessfulFetch && (
        <p class="header-meta" style={{ margin: 0 }}>
          Aktualizováno {formatDateTime(lastSuccessfulFetch)}
        </p>
      )}
    </header>
  );
}
