import type { SitePage } from "./Header.tsx";
import { CONTACT_EMAIL } from "../../scraper/config.ts";

export function Footer({ page = "nadrze" }: { page?: SitePage }) {
  return (
    <footer class="site-footer">
      {page === "reky" ? (
        <p>
          Data: Český hydrometeorologický ústav, otevřená data (CC BY 4.0), u části stanic státní
          podniky Povodí · aktualizace jednou denně · data bez záruky, neověřená.{" "}
          <a href="/metodika/#reky">Jak data vznikají a co znamenají stavy</a>
        </p>
      ) : (
        <p>
          Data: státní podniky Povodí Vltavy, Labe, Ohře, Moravy a Odry · aktualizace jednou denně ·
          provozní data bez záruky. <a href="/metodika/">Jak data vznikají a co znamenají barvy</a>
        </p>
      )}
      <p>
        {page === "reky"
          ? "Neoficiální projekt, nejde o službu ČHMÚ, státních podniků Povodí ani státu."
          : "Neoficiální projekt, nejde o službu státních podniků Povodí ani státu."}{" "}
        Kontakt: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
    </footer>
  );
}
