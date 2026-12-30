/**
 * Checks of registry/povodi-gauges.json against ČHMÚ's registry (river-data-collection spec,
 * "Registry of Povodí gauges"). The list is kept by hand, so its mistakes are ones of pairing.
 */
import { povodiKey, type PovodiRegistry } from "../shared/povodi.ts";
import type { RiverRegistry } from "../shared/rivers.ts";

/** Mean flows of one place may differ by less than this share. */
export const MAX_MEAN_FLOW_DIFFERENCE = 0.3;

/** The registry as it is, or an error that stops the build and names every problem. */
export function requirePovodiRegistry(
  povodi: PovodiRegistry,
  rivers: RiverRegistry,
): PovodiRegistry {
  const problems = checkPovodiRegistry(povodi, rivers);
  if (problems.length > 0) {
    throw new Error(`registry/povodi-gauges.json is wrong:\n${problems.join("\n")}`);
  }
  return povodi;
}

/** What is wrong with the registry, one sentence per problem; empty when nothing is. */
export function checkPovodiRegistry(povodi: PovodiRegistry, rivers: RiverRegistry): string[] {
  const problems: string[] = [];
  const label = (s: { source: string; id: string }) => `${s.source} ${s.id}`;
  const bySlug = new Map(rivers.gauges.map((g) => [g.slug, g]));

  const claimed = new Map<string, string>();
  for (const pair of povodi.pairs) {
    const gauge = bySlug.get(pair.gauge);
    if (!gauge) {
      problems.push(`${label(pair)} is paired with "${pair.gauge}", which ČHMÚ does not have.`);
      continue;
    }
    const earlier = claimed.get(pair.gauge);
    if (earlier) {
      problems.push(`"${pair.gauge}" is claimed by both ${earlier} and ${label(pair)}.`);
      continue;
    }
    claimed.set(pair.gauge, label(pair));
    if (pair.meanFlow === null || gauge.meanFlow === null || pair.reason) continue;
    const ratio = pair.meanFlow / gauge.meanFlow;
    if (Math.abs(ratio - 1) >= MAX_MEAN_FLOW_DIFFERENCE) {
      problems.push(
        `${label(pair)} is paired with "${pair.gauge}", but its mean flow is ${ratio.toFixed(2)} times ČHMÚ's. Correct the pair or write the reason.`,
      );
    }
  }

  const addresses = new Set(bySlug.keys());
  for (const gauge of povodi.gauges) {
    if (addresses.has(gauge.slug)) {
      problems.push(`${label(gauge)} has the address "${gauge.slug}", which another gauge has.`);
    }
    addresses.add(gauge.slug);
  }

  const listed = new Set<string>();
  for (const station of [...povodi.pairs, ...povodi.gauges, ...povodi.ignored]) {
    if (listed.has(povodiKey(station))) problems.push(`${label(station)} is listed twice.`);
    listed.add(povodiKey(station));
  }
  return problems;
}
