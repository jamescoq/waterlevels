/** The station's fill over all collected days (station-detail spec, "Fill history"). */
import { useEffect, useState } from "preact/hooks";
import { loadHistory } from "../data.ts";
import {
  axisDate,
  chartPoints,
  extremesText,
  nearestIndex,
  readingText,
  segments,
  spansYears,
  summaryText,
  type ChartPoint,
} from "../history.ts";

type State = "loading" | "failed" | ChartPoint[];

/** Render with `key={id}`: a new station starts from its own loading state. */
export function FillHistory({ id, current }: { id: string; current: boolean }) {
  const [state, setState] = useState<State>("loading");

  useEffect(() => {
    let gone = false;
    loadHistory(id).then(
      (history) => !gone && setState(chartPoints(history)),
      () => !gone && setState("failed"),
    );
    return () => {
      gone = true;
    };
  }, [id]);

  if (state === "loading") return <div class="history-loading" aria-hidden="true" />;
  if (state === "failed") {
    return <p class="history-note">Vývoj naplnění se nepodařilo načíst.</p>;
  }
  return state.length > 0 ? <Chart points={state} current={current} /> : null;
}

function Chart({ points, current }: { points: ChartPoint[]; current: boolean }) {
  /** The day being read; null when nobody is pointing at the chart or has it focused. */
  const [active, setActive] = useState<number | null>(null);
  const last = points.length - 1;
  const shown = points[active ?? last]!;
  const { measured, gaps } = segments(points);
  const summary = summaryText(points, current);
  const withYear = spansYears(points);

  const onPointer = (event: PointerEvent) => {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    setActive(nearestIndex(points, ((event.clientX - box.left) / box.width) * 100));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const from = active ?? last;
    const to = {
      ArrowLeft: from - 1,
      ArrowDown: from - 1,
      ArrowRight: from + 1,
      ArrowUp: from + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    setActive(Math.min(last, Math.max(0, to)));
  };

  return (
    <section class="history" aria-labelledby="history-title">
      <div class="history-head">
        <h3 id="history-title">Vývoj naplnění</h3>
        {/* Screen readers get the same text from the slider's value. */}
        <span class="history-reading" aria-hidden="true">
          {active !== null && readingText(shown)}
        </span>
      </div>
      <div class="history-chart">
        <div class="history-y" aria-hidden="true">
          <span>100 %</span>
          <span>50 %</span>
          <span>0 %</span>
        </div>
        <div
          class="history-plot"
          role="slider"
          tabIndex={0}
          aria-label="Naplnění po dnech"
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={active ?? last}
          aria-valuetext={readingText(shown)}
          onPointerDown={onPointer}
          onPointerMove={onPointer}
          onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
          onFocus={() => setActive((a) => a ?? last)}
          onBlur={() => setActive(null)}
          onKeyDown={onKeyDown}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path class="grid" d="M0,0H100M0,50H100M0,100H100" />
            {active !== null && <path class="crosshair" d={`M${shown.x},0V100`} />}
            <path class="gaps" d={gaps} />
            <path class="measured" d={measured} />
          </svg>
          <span class="history-dot" style={{ left: `${shown.x}%`, top: `${shown.y}%` }} />
        </div>
        <div class="history-x" aria-hidden="true">
          <span>{axisDate(points[0]!.date, withYear)}</span>
          <span>{axisDate(points[last]!.date, withYear)}</span>
        </div>
      </div>
      <p class="visually-hidden">{extremesText(points)}</p>
      {summary && <p class="history-summary">{summary}</p>}
      {gaps && <p class="history-note">Čárkovaně jsou dny, ze kterých nemáme data.</p>}
    </section>
  );
}
