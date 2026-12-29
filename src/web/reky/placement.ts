/**
 * Which gauges the map shows at which zoom, so that marks never overlap (river-map spec, "Which
 * gauges are shown"). Every gauge gets a minimum zoom; the map shows the gauges whose minimum
 * zoom is at most the current one. A gauge once shown therefore stays shown when zooming in.
 */

/**
 * The minimum zoom of each point, in the order given: the most important point first.
 *
 * A point fits at zoom z when it is at least `gapPx` on screen from every more important point
 * shown at that zoom. A point that would fit only above `maxZoom` gets Infinity: it is never
 * shown and blocks nobody.
 *
 * @param pxPerUnit screen pixels per unit of the points' coordinates at zoom 1
 */
export function minimumZooms(
  points: readonly { x: number; y: number }[],
  pxPerUnit: number,
  gapPx: number,
  maxZoom: number,
): number[] {
  const zooms: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const point = points[i]!;
    let zoom = 1;
    for (let j = 0; j < i && zoom <= maxZoom; j++) {
      const other = zooms[j]!;
      if (other === Infinity) continue;
      const distance = Math.hypot(point.x - points[j]!.x, point.y - points[j]!.y) * pxPerUnit;
      // From the zoom at which the other point appears, the two must already be apart.
      if (distance * other >= gapPx) continue;
      zoom = Math.max(zoom, distance === 0 ? Infinity : gapPx / distance);
    }
    zooms.push(zoom > maxZoom ? Infinity : zoom);
  }
  return zooms;
}
