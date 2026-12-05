import { readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { z } from 'zod';

// Municipality boundaries from the swiss-maps package: TopoJSON in WGS84, generated from the
// generalised boundaries of the FSO / swisstopo. Feature id = BFS number. Research chapter 4.

const LAYERS = ['municipalities', 'cantons', 'lakes'] as const;

const topologySchema = z.looseObject({
  type: z.literal('Topology'),
  arcs: z.array(z.unknown()),
  objects: z.record(z.string(), z.unknown()),
});

export function swissMapsDirectory(): string {
  return dirname(createRequire(import.meta.url).resolve('swiss-maps/package.json'));
}

/** The boundaries of the year before match the tariffs (Research 4.2); clamped to what exists. */
export function geoYearFor(tariffYear: number, available: readonly number[]): number {
  const sorted = [...available].sort((a, b) => a - b);
  const candidates = sorted.filter((year) => year <= tariffYear - 1);
  const year = candidates.at(-1) ?? sorted[0];
  if (year === undefined) throw new Error('No boundary years available');
  return year;
}

export class GeoService {
  private readonly directory: string;
  readonly years: number[];
  private readonly topologies = new Map<number, Promise<string>>();

  constructor(directory: string = swissMapsDirectory()) {
    this.directory = directory;
    // Only plain years; the package also ships mid-year states such as "2021-04".
    this.years = readdirSync(directory)
      .filter((name) => /^\d{4}$/.test(name))
      .map(Number)
      .sort((a, b) => a - b);
    if (this.years.length === 0) throw new Error(`No boundary data found in ${directory}`);
  }

  yearFor(tariffYear: number): number {
    return geoYearFor(tariffYear, this.years);
  }

  /**
   * TopoJSON with only the layers the map draws, serialised once per year and kept in memory
   * (about 0.7 MB each; boundaries never change for a past year).
   */
  topology(geoYear: number): Promise<string> {
    if (!this.years.includes(geoYear)) throw new RangeError(`No boundaries for ${geoYear}`);
    let topology = this.topologies.get(geoYear);
    if (!topology) {
      topology = this.load(geoYear);
      topology.catch(() => this.topologies.delete(geoYear));
      this.topologies.set(geoYear, topology);
    }
    return topology;
  }

  private async load(geoYear: number): Promise<string> {
    const raw = await readFile(join(this.directory, String(geoYear), 'ch-combined.json'), 'utf8');
    const topology = topologySchema.parse(JSON.parse(raw));
    const objects = Object.fromEntries(
      LAYERS.filter((layer) => layer in topology.objects).map((layer) => [
        layer,
        topology.objects[layer],
      ]),
    );
    return JSON.stringify({ ...topology, objects });
  }
}
