import type { Category, ComponentInfo, YearInfo } from '@stromradar/shared';
import { decimal, text, type Binding } from '../services/sparqlClient.ts';

/** Labels and explanations as used by the ElCom app (docs/API-RESEARCH.md, 3.3). */
export const COMPONENTS: ComponentInfo[] = [
  {
    key: 'energy',
    label: 'Energie',
    description: 'Preis für die gelieferte elektrische Energie.',
  },
  {
    key: 'gridusage',
    label: 'Netznutzung',
    description:
      'Preis für den Stromtransport vom Kraftwerk bis ins Haus. Bis 2025 inklusive Messkosten.',
  },
  {
    key: 'meteringrate',
    label: 'Messtarif',
    description: 'Tarif für Messdienstleistungen. Wird erst ab 2026 separat ausgewiesen.',
  },
  {
    key: 'charge',
    label: 'Abgaben an das Gemeinwesen',
    description:
      'Kommunale und kantonale Abgaben und Gebühren, z. B. Konzessionsabgaben oder lokale Energieabgaben.',
  },
  {
    key: 'aidfee',
    label: 'Netzzuschlag',
    description:
      'Zuschlag zur Förderung erneuerbarer Energien und für Gewässersanierungen. Schweizweit einheitlich vom Bundesrat festgelegt (Art. 35 EnG).',
  },
];

export const DEFAULT_CATEGORY = 'H4';

/**
 * The source writes "Kleinstbetrieb' max." where a comma belongs (Research 3.4) and
 * repeats the consumption at the start; both are cleaned up here.
 */
export function cleanCategoryDescription(raw: string): string {
  return raw
    .replace(/^[\d']+\s*kWh\/Jahr:\s*/, '')
    .replace(/\s*' /g, ', ')
    .trim();
}

export function toCategories(bindings: Binding[]): Category[] {
  const categories = new Map<string, Category>();
  for (const binding of bindings) {
    const id = text(binding, 'name');
    const kwhPerYear = decimal(binding, 'size');
    if (!id || !/^[HC]\d{1,2}$/.test(id) || kwhPerYear === null || categories.has(id)) continue;
    categories.set(id, {
      id,
      kwhPerYear,
      description: cleanCategoryDescription(text(binding, 'description') ?? ''),
      group: id.startsWith('H') ? 'household' : 'business',
    });
  }
  return [...categories.values()].sort(
    (a, b) => b.group.localeCompare(a.group) || Number(a.id.slice(1)) - Number(b.id.slice(1)),
  );
}

export function toYearInfos(years: number[], currentYear: number): YearInfo[] {
  return [...new Set(years)]
    .sort((a, b) => b - a)
    .map((year) => ({
      year,
      status: year < currentYear ? 'past' : year === currentYear ? 'current' : 'future',
    }));
}

/** The current calendar year if published, otherwise the latest year before it, otherwise the latest. */
export function defaultYear(years: number[], currentYear: number): number | undefined {
  if (years.includes(currentYear)) return currentYear;
  const past = years.filter((year) => year < currentYear);
  return past.length > 0 ? Math.max(...past) : years.length > 0 ? Math.max(...years) : undefined;
}
