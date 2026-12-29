/** The controls above both maps (map-controls spec, "Zoom and pan" and "Chosen basin"). */
import { MAX_ZOOM, type MapZoom } from "./useMapZoom.ts";
import { AREAS, AREA_LABEL, type Area } from "../../shared/areas.ts";

export function MapTools({
  zoom,
  area,
  onArea,
}: {
  zoom: MapZoom;
  /** The basin chosen in the menu. */
  area: Area | null;
  /** The visitor chose a basin, or the whole country; the map has to move there. */
  onArea: (area: Area | null) => void;
}) {
  return (
    <div class="map-tools">
      <div class="zoom-buttons" role="group" aria-label="Přiblížení mapy">
        <button
          type="button"
          aria-label="Přiblížit"
          title="Přiblížit"
          disabled={zoom.k >= MAX_ZOOM}
          onClick={zoom.closer}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Oddálit"
          title="Oddálit"
          disabled={zoom.k <= 1}
          onClick={zoom.away}
        >
          −
        </button>
        <button
          type="button"
          class="whole"
          disabled={zoom.k <= 1 && area === null}
          onClick={() => onArea(null)}
        >
          Celá ČR
        </button>
      </div>
      <select
        aria-label="Povodí"
        value={area ?? ""}
        onChange={(event) => onArea((event.currentTarget.value || null) as Area | null)}
      >
        <option value="">Všechna povodí</option>
        {AREAS.map((one) => (
          <option key={one} value={one}>
            Povodí {AREA_LABEL[one]}
          </option>
        ))}
      </select>
    </div>
  );
}
