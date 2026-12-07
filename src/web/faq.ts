/**
 * "Časté otázky" answered from the day's data (search-visibility spec, "Questions and answers").
 * Used by the page and by the FAQPage structured data, so both say exactly the same thing.
 */
import { formatDate, formatDateTime, NBSP } from "./format.ts";
import type { View, ViewStation } from "./model.ts";
import { headlineText } from "../shared/headline.ts";
import { RATED } from "../shared/status.ts";

export interface FaqItem {
  question: string;
  answer: string;
}

const pct = (value: number) => `${Math.round(value)}${NBSP}%`;

/** "A, B a C" */
function joinCz(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} a ${items.at(-1)}`;
}

/** "1 nádrž", "3 nádrže", "5 nádrží" */
function reservoirs(n: number): string {
  if (n === 1) return "1 nádrž";
  if (n >= 2 && n <= 4) return `${n} nádrže`;
  return `${n} nádrží`;
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

const rated = (s: ViewStation) => RATED.includes(s.status) && s.fillPctRaw !== null;

export function faqItems(view: View): FaqItem[] {
  const h = view.headline;
  const fetched = view.lastSuccessfulFetch;
  const text = headlineText(h);
  const sources = "státních podniků Povodí Vltavy, Labe, Ohře, Moravy a Odry";

  // Counts stand after a colon ("střední zásoba: 3 nádrže"), so no verb has to agree with them.
  const c = h.statusCounts;
  const howFull =
    h.rated === 0 || fetched === null
      ? "Aktuální data nejsou k dispozici. Mapa ukáže čísla po dalším úspěšném stažení dat z webů Povodí."
      : [
          `Podle dat z ${formatDate(fetched)}: ${lowerFirst(text.main)} (nad zásobní hladinou ${c["above-storage"]}, vysoká zásoba ${c.high}).`,
          text.weighted,
          `Střední zásoba (40–70${NBSP}%): ${reservoirs(c.medium)}, nízká zásoba (pod 40${NBSP}%): ${reservoirs(c.low)}, mimo hodnocení: ${reservoirs(h.outsideRating)}.`,
        ]
          .filter(Boolean)
          .join(" ");

  const lowest = view.stations
    .filter(rated)
    .sort((a, b) => a.fillPctRaw! - b.fillPctRaw!)
    .slice(0, 3);
  const lowestAnswer =
    lowest.length === 0
      ? "Dnes nemáme pro žádnou nádrž údaj o naplnění zásobního prostoru."
      : `Nejméně naplněné zásobní prostory mají ${joinCz(
          lowest.map((s) => `${s.name} (${pct(s.fillPctRaw!)})`),
        )}. Procento udává, jak plný je zásobní prostor nádrže, tedy voda pro odběry a nadlepšování průtoků.`;

  const above = view.stations
    .filter((s) => s.status === "above-storage")
    .sort((a, b) => a.name.localeCompare(b.name, "cs"));
  const aboveAnswer =
    above.length === 0
      ? "Dnes není žádná nádrž nad zásobní hladinou."
      : `Nad zásobní hladinou, tedy s vodou i v retenčním prostoru určeném pro zachycení povodně: ${reservoirs(
          above.length,
        )} – ${joinCz(above.map((s) => s.name))}.`;

  const greyAnswer = `Šedé nádrže nehodnotíme. Bez dat: ${c["no-data"]} (měření se nepodařilo načíst nebo je starší než 36 hodin). Plánované snížení: ${c.planned} (správce hladinu snížil záměrně, nejde o sucho). Jen hladina: ${c["level-only"]} (ukazujeme jen výšku hladiny, protože naplnění zásobního prostoru Povodí neuvádí nebo nemá smysl).`;

  const sourceAnswer = `Data jednou denně přebíráme z veřejných webů ${sources}${
    fetched ? `; poslední stažení proběhlo ${formatDateTime(fetched)}` : ""
  }. Každá hodnota má u sebe čas měření. Stav nádrží je neoficiální projekt, nejde o službu Povodí ani státu; pro rozhodování se řiďte daty Povodí.`;

  return [
    { question: "Jak plné jsou dnes české přehrady?", answer: howFull },
    { question: "Ve kterých nádržích je nejméně vody?", answer: lowestAnswer },
    { question: "Které nádrže jsou nad zásobní hladinou?", answer: aboveAnswer },
    { question: "Proč jsou některé nádrže na mapě šedé?", answer: greyAnswer },
    { question: "Odkud data pocházejí a jak často se aktualizují?", answer: sourceAnswer },
  ];
}
