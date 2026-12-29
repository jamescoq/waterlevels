/** The selected gauge's card (river-map spec, "Gauge card"; river-status spec). */
import { useState } from "preact/hooks";
import { gaugeUrl } from "./location.ts";
import { Mark } from "./Mark.tsx";
import {
  STATE_LABEL,
  changeText,
  daysSentence,
  floodText,
  flowText,
  levelText,
  type ViewGauge,
} from "./view.ts";
import { formatDateTime } from "../format.ts";
import { ExternalIcon, InfoIcon, LinkIcon } from "../icons.tsx";
import { AREA_LABEL } from "../../shared/areas.ts";
import { HIGH_FLOW_DAYS, LOW_FLOW_DAYS } from "../../shared/river-status.ts";

export function GaugeCard({ gauge: g, onClose }: { gauge: ViewGauge; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const reading = g.reading;
  const rated = g.shown === "low" || g.shown === "usual" || g.shown === "high";

  const copyLink = async () => {
    const url = new URL(gaugeUrl(g.slug, { search: "", hash: "" }), location.origin);
    try {
      await navigator.clipboard.writeText(url.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      prompt("Odkaz na tuto stanici:", url.href);
    }
  };

  const changes =
    reading === null || (reading.flowChange3h === null && reading.levelChange3h === null)
      ? "neznámá"
      : [
          reading.flow !== null ? `průtok ${changeText(reading.flowChange3h, "flow")}` : null,
          reading.level !== null ? `hladina ${changeText(reading.levelChange3h, "level")}` : null,
        ]
          .filter((part) => part !== null)
          .join(" · ");

  return (
    <article class="card gauge-card" aria-labelledby="card-title">
      <button type="button" class="to-list" onClick={onClose}>
        ← Zpět na seznam
      </button>
      <div class="card-title">
        <div>
          <h2 id="card-title" tabIndex={-1}>
            {g.river}
          </h2>
          <span class="sub">
            {g.name} · povodí {AREA_LABEL[g.area]}
          </span>
        </div>
        <span class="state-chip">
          <Mark state={g.shown} flood={g.floodStage !== null} />
          {STATE_LABEL[g.shown]}
        </span>
      </div>

      {g.shown === "stale" && (
        <p class="main-line">
          {reading ? "Poslední měření je starší než 36 hodin." : "Stanice zatím nemá žádné měření."}
        </p>
      )}
      {rated && reading?.flow != null && g.curve && (
        <>
          <p class="main-line">{daysSentence(reading.flow, g.curve)}</p>
          <FlowScale flow={reading.flow} curve={g.curve} />
        </>
      )}
      {g.shown === "no-comparison" && (
        <p class="main-line">
          {reading?.flow == null
            ? "Stanice měří jen výšku hladiny, průtok ne."
            : "ČHMÚ pro tuto stanici nezveřejňuje běžné průtoky."}
        </p>
      )}
      {g.floodStage !== null && (
        <p class="note flood-note">
          <Mark state={g.shown} flood />
          <span>{floodText(g.floodStage)}</span>
        </p>
      )}
      {reading?.affected && (
        <p class="note">
          <InfoIcon />
          <span>Měření může být ovlivněné (led, práce v korytě)</span>
        </p>
      )}

      <dl class="values gauge-values">
        <div>
          <dt>Průtok</dt>
          <dd class="num">{reading?.flow != null ? flowText(reading.flow) : "–"}</dd>
        </div>
        <div>
          <dt>Výška hladiny</dt>
          <dd class="num">{reading?.level != null ? levelText(reading.level) : "–"}</dd>
        </div>
        <div class="wide">
          <dt>Změna za 3 hodiny před měřením</dt>
          <dd class="num">{changes}</dd>
        </div>
        <div class="wide">
          <dt>Měřeno</dt>
          <dd class="num">{reading ? formatDateTime(reading.measuredAt) : "–"}</dd>
        </div>
      </dl>

      <div class="source">
        <p>Zdroj: ČHMÚ, data bez záruky, neověřená</p>
        <p>Neříká, jestli je řeka sjízdná.</p>
        <div class="links">
          {g.url && (
            <a class="link-btn" href={g.url} target="_blank" rel="noopener noreferrer">
              <ExternalIcon />
              Aktuální stav na webu ČHMÚ
            </a>
          )}
          <button type="button" class="link-btn" onClick={copyLink}>
            <LinkIcon />
            {copied ? "Odkaz zkopírován" : "Odkaz na tuto stanici"}
          </button>
        </div>
      </div>
    </article>
  );
}

/**
 * The flow on a scale from the gauge's driest to its wettest usual days, with the two thresholds
 * written out. Logarithmic, as flows are.
 */
function FlowScale({ flow, curve }: { flow: number; curve: [number, number][] }) {
  const at = (days: number) => curve.find(([d]) => d === days)?.[1] ?? null;
  const low = at(LOW_FLOW_DAYS);
  const high = at(HIGH_FLOW_DAYS);
  const top = curve[0]?.[1];
  const bottom = curve.at(-1)?.[1];
  if (low === null || high === null || top === undefined || bottom === undefined) return null;

  const log = (value: number) => Math.log(Math.max(value, 1e-4));
  const span = log(top) - log(bottom) || 1;
  const place = (value: number) =>
    Math.min(100, Math.max(0, ((log(value) - log(bottom)) / span) * 100));
  const lowAt = place(low);
  const highAt = place(high);

  return (
    <div
      class="flow-scale"
      role="img"
      aria-label={`Průtok ${flowText(flow)} na stupnici: nízký je pod ${flowText(low)}, vysoký nad ${flowText(high)}.`}
    >
      <div class="bar">
        <span class="zone low" style={{ width: `${lowAt}%` }} />
        <span class="zone usual" style={{ width: `${highAt - lowAt}%` }} />
        <span class="zone high" style={{ width: `${100 - highAt}%` }} />
        <span class="pin" style={{ left: `${Math.min(98, Math.max(2, place(flow)))}%` }} />
      </div>
      <div class="ticks num">
        <span style={{ left: `${lowAt}%` }}>{flowText(low).replace(/\u00a0m³\/s$/, "")}</span>
        <span style={{ left: `${highAt}%` }}>{flowText(high)}</span>
      </div>
      <div class="zones">
        <span>nízký</span>
        <span>běžný</span>
        <span>vysoký</span>
      </div>
    </div>
  );
}
