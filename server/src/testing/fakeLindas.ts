import type { Binding, SparqlClient } from '../services/sparqlClient.ts';

// Small LINDAS stand-in for integration tests. Values follow the real 2027 data of
// Münchwilen AG (Research 3.2); "Zweigemeinde" has two operators with offer shares.

const lit = (value: string | number) => ({ type: 'literal', value: String(value) });
const iri = (value: string) => ({ type: 'uri', value });
const CUBE = 'https://energy.ld.admin.ch/elcom/electricityprice';

interface Tariff {
  year: number;
  municipality: number;
  operator: string;
  name: string;
  total: number;
  energy: number;
  gridusage: number;
  charge: number;
  aidfee: number;
  meteringrate: number | null;
}

export const TARIFFS: Tariff[] = [
  {
    year: 2027,
    municipality: 4172,
    operator: '5',
    name: 'AEW Energie AG',
    total: 29.855,
    energy: 10.37,
    gridusage: 14.95,
    charge: 0.942,
    aidfee: 2.3,
    meteringrate: 1.293,
  },
  {
    year: 2026,
    municipality: 4172,
    operator: '5',
    name: 'AEW Energie AG',
    total: 27.9,
    energy: 10,
    gridusage: 13.6,
    charge: 0.9,
    aidfee: 2.3,
    meteringrate: 1.1,
  },
  {
    year: 2025,
    municipality: 4172,
    operator: '5',
    name: 'AEW Energie AG',
    total: 30,
    energy: 13,
    gridusage: 13.7,
    charge: 1,
    aidfee: 2.3,
    meteringrate: null,
  },
  {
    year: 2027,
    municipality: 4163,
    operator: '5',
    name: 'AEW Energie AG',
    total: 29.513,
    energy: 10.37,
    gridusage: 14.95,
    charge: 0.6,
    aidfee: 2.3,
    meteringrate: 1.293,
  },
  {
    year: 2027,
    municipality: 9999,
    operator: 'a',
    name: 'Werk A',
    total: 30,
    energy: 12,
    gridusage: 13,
    charge: 1,
    aidfee: 2.3,
    meteringrate: 1.7,
  },
  {
    year: 2027,
    municipality: 9999,
    operator: 'b',
    name: 'Werk B',
    total: 20,
    energy: 8,
    gridusage: 8,
    charge: 0.5,
    aidfee: 2.3,
    meteringrate: 1.2,
  },
];

function tariffBinding(t: Tariff, withPeriod: boolean): Binding {
  return {
    ...(withPeriod ? { period: lit(t.year) } : {}),
    municipality: iri(`https://ld.admin.ch/municipality/${t.municipality}`),
    operator: iri(`${CUBE}/operator/${t.operator}`),
    operatorName: lit(t.name),
    total: lit(t.total),
    energy: lit(t.energy),
    gridusage: lit(t.gridusage),
    charge: lit(t.charge),
    aidfee: lit(t.aidfee),
    meteringrate: lit(t.meteringrate ?? ''),
    tariffUrl: lit('https://www.aew.ch/json-2027'),
  };
}

function respond(query: string): Binding[] {
  if (query.includes('SELECT DISTINCT ?period'))
    return [2025, 2026, 2027].map((y) => ({ period: lit(y) }));
  if (query.includes('conceptscheme')) {
    return [
      {
        name: lit('H4'),
        size: lit(4500),
        description: lit(
          "4'500 kWh/Jahr: 5-Zimmerwohnung mit Elektroherd und Tumbler (ohne Elektroboiler)",
        ),
      },
      {
        name: lit('H1'),
        size: lit(1600),
        description: lit("1'600 kWh/Jahr: 2-Zimmerwohnung mit Elektroherd"),
      },
    ];
  }
  if (query.includes('?abbreviation')) {
    return [
      {
        canton: iri('https://ld.admin.ch/canton/19'),
        abbreviation: lit('AG'),
        name: lit('Aargau'),
      },
      { canton: iri('https://ld.admin.ch/canton/2'), abbreviation: lit('BE'), name: lit('Bern') },
    ];
  }
  if (query.includes('schema:dateModified')) return [{ modified: lit('2026-12-05') }];
  if (query.includes('GROUP_CONCAT')) {
    return [
      { id: lit(4163), name: lit('Frick'), canton: lit('AG'), postalCodes: lit('5070') },
      { id: lit(4172), name: lit('Münchwilen (AG)'), canton: lit('AG'), postalCodes: lit('4333') },
      {
        id: lit(9999),
        name: lit('Zweigemeinde'),
        canton: lit('BE'),
        postalCodes: lit('3000 3001'),
      },
    ];
  }
  if (query.includes('schema:Offer')) {
    return [
      {
        year: lit(2027),
        municipality: iri('https://ld.admin.ch/municipality/9999'),
        operator: iri(`${CUBE}/operator/a`),
        coverageRatio: lit(0.75),
      },
      {
        year: lit(2027),
        municipality: iri('https://ld.admin.ch/municipality/9999'),
        operator: iri(`${CUBE}/operator/b`),
        coverageRatio: lit(0.25),
      },
    ];
  }
  if (query.includes('electricityprice-swiss>')) {
    return [
      { period: lit(2025), category: iri(`${CUBE}/category/H4`), total: lit(29) },
      { period: lit(2026), category: iri(`${CUBE}/category/H4`), total: lit(27.696) },
      { period: lit(2027), category: iri(`${CUBE}/category/H4`), total: lit(26.557) },
    ];
  }
  if (query.includes('electricityprice-canton>')) {
    return [
      { period: lit(2027), canton: iri('https://ld.admin.ch/canton/19'), total: lit(26.883) },
    ];
  }
  const history = query.match(/d:municipality <https:\/\/ld\.admin\.ch\/municipality\/(\d+)>/);
  if (history) {
    return TARIFFS.filter((t) => t.municipality === Number(history[1])).map((t) =>
      tariffBinding(t, true),
    );
  }
  const year = query.match(/"(\d{4})"\^\^xsd:gYear/);
  if (year)
    return TARIFFS.filter((t) => t.year === Number(year[1])).map((t) => tariffBinding(t, false));
  throw new Error(`fakeLindas: unexpected query\n${query}`);
}

export function fakeLindas(): SparqlClient & { queries: string[] } {
  const queries: string[] = [];
  return {
    queries,
    async select(query) {
      queries.push(query);
      return respond(query);
    },
  };
}
