import { formatDateTime } from "../format.ts";
import { Logo } from "../icons.tsx";

/** The site's two maps; each has its own wordmark. */
export type SitePage = "nadrze" | "reky";

/** Wordmark; the final display name is still an open question (design.md). */
export const SITE_NAME = "Stav nádrží";
export const WORDMARK: Record<SitePage, string> = { nadrze: SITE_NAME, reky: "Stav řek" };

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
      {lastSuccessfulFetch && (
        <p class="header-meta" style={{ margin: 0 }}>
          Aktualizováno {formatDateTime(lastSuccessfulFetch)}
        </p>
      )}
    </header>
  );
}
