import { FilterChips } from "../map/FilterChips.tsx";
import { statusVars, type StatusFilter } from "../model.ts";
import { headlineText, type Headline } from "../../shared/headline.ts";
import type { Status } from "../../shared/status.ts";

const CHIPS: {
  key: StatusFilter;
  label: string;
  status: Status;
  count: (h: Headline) => number;
}[] = [
  {
    key: "above-storage",
    label: "nad zásobní hladinou",
    status: "above-storage",
    count: (h) => h.statusCounts["above-storage"],
  },
  { label: "vysoká zásoba", status: "high", key: "high", count: (h) => h.statusCounts.high },
  { label: "střední zásoba", status: "medium", key: "medium", count: (h) => h.statusCounts.medium },
  { label: "nízká zásoba", status: "low", key: "low", count: (h) => h.statusCounts.low },
  { label: "mimo hodnocení", status: "planned", key: "outside", count: (h) => h.outsideRating },
];

export function Hero({
  headline,
  hasData,
  phone,
  cardOpen,
  filter,
  onFilter,
}: {
  headline: Headline;
  /** False before the first collection: then no numbers are shown. */
  hasData: boolean;
  phone: boolean;
  /** A station's card is open: its name is then the page's main heading, not the headline. */
  cardOpen: boolean;
  filter: StatusFilter | null;
  onFilter: (filter: StatusFilter | null) => void;
}) {
  const text = headlineText(headline);
  const outside = headline.statusCounts;
  const Headline = cardOpen ? "p" : "h1";
  return (
    <section class="hero" aria-labelledby="headline">
      <p class="eyebrow">Zásoby vody v nádržích ČR</p>
      <Headline id="headline" class="headline">
        {headline.rated === 0 ? (
          text.main
        ) : (
          <>
            V{" "}
            <span class="accent">
              {headline.high} z {headline.total}
            </span>{" "}
            nádrží je zásoba vody nad 70&nbsp;%
          </>
        )}
      </Headline>
      {hasData && (
        <p>
          {text.weighted ? `${text.weighted} ` : ""}
          {phone ? "Klepnutím" : "Kliknutím"} na kruh nebo na nádrž v seznamu otevřete její detail.
        </p>
      )}
      {hasData && (
        <FilterChips
          label="Počty nádrží podle stavu"
          chips={CHIPS.map(({ key, label, status, count }) => ({
            key,
            label,
            count: count(headline),
            mark: <span class="dot" style={statusVars(status)} aria-hidden="true" />,
            title:
              key === "outside"
                ? `${outside["no-data"]} bez dat, ${outside.planned} plánované snížení, ${outside["level-only"]} jen hladina`
                : undefined,
          }))}
          filter={filter}
          onFilter={onFilter}
        />
      )}
    </section>
  );
}
