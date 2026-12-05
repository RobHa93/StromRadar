// Supply shares of operators per municipality (network level 7), following the
// official ElCom app (docs/API-RESEARCH.md, 3.7).

export interface CoverageEntry {
  year: number;
  municipalityId: number;
  operatorId: string;
  ratio: number;
}

interface YearCoverage {
  ratios: Map<string, number>;
  municipalities: Set<number>;
}

const key = (municipalityId: number, operatorId: string) => `${municipalityId}|${operatorId}`;

export class CoverageIndex {
  private readonly byYear = new Map<number, YearCoverage>();
  private readonly years: number[];

  constructor(entries: CoverageEntry[]) {
    for (const entry of entries) {
      let year = this.byYear.get(entry.year);
      if (!year) {
        year = { ratios: new Map(), municipalities: new Set() };
        this.byYear.set(entry.year, year);
      }
      year.ratios.set(key(entry.municipalityId, entry.operatorId), entry.ratio);
      year.municipalities.add(entry.municipalityId);
    }
    this.years = [...this.byYear.keys()].sort((a, b) => a - b);
  }

  /**
   * Share of `operatorId` in `municipalityId`:
   * - offers exist for the year (or the nearest year with offers) → that ratio, 0 if the operator has none there
   * - no offers for the municipality at all → 1 (the operator is assumed to supply it)
   */
  ratio(year: number, municipalityId: number, operatorId: string): number {
    const coverage = this.coverageFor(year);
    if (!coverage || !coverage.municipalities.has(municipalityId)) return 1;
    return coverage.ratios.get(key(municipalityId, operatorId)) ?? 0;
  }

  /** true when offers (supply shares) exist for the municipality in that year. */
  isPublished(year: number, municipalityId: number): boolean {
    return this.coverageFor(year)?.municipalities.has(municipalityId) ?? false;
  }

  /** Offers exist only from 2025; other years use the nearest year with offers. */
  private coverageFor(year: number): YearCoverage | undefined {
    const exact = this.byYear.get(year);
    if (exact || this.years.length === 0) return exact;
    const earlier = this.years.filter((y) => y < year);
    const nearest = earlier.length > 0 ? earlier[earlier.length - 1] : this.years[0];
    return nearest === undefined ? undefined : this.byYear.get(nearest);
  }
}
