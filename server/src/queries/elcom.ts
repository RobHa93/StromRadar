// All SPARQL sent to LINDAS lives in this file. Parameters are checked here once more,
// so a template can never receive anything but a year, a category code or a BFS number.
// Data model: docs/API-RESEARCH.md, chapter 3.

const CUBE = 'https://energy.ld.admin.ch/elcom/electricityprice';
const SWISS_CUBE = `${CUBE}-swiss`;
const CANTON_CUBE = `${CUBE}-canton`;
const CATEGORY = `${CUBE}/category/`;
const STANDARD_PRODUCT = `${CUBE}/product/standard`;

const PREFIXES = `
PREFIX cube: <https://cube.link/>
PREFIX d: <${CUBE}/dimension/>
PREFIX schema: <http://schema.org/>
PREFIX skos: <http://www.w3.org/2004/02/skos/core#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
`;

export function assertYear(year: number): number {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new RangeError(`Invalid year: ${year}`);
  }
  return year;
}

export function assertCategory(category: string): string {
  if (!/^[HC]\d{1,2}$/.test(category)) throw new RangeError(`Invalid category: ${category}`);
  return category;
}

export function assertMunicipalityId(id: number): number {
  if (!Number.isInteger(id) || id < 1 || id > 99_999) {
    throw new RangeError(`Invalid municipality id: ${id}`);
  }
  return id;
}

/** Tariff fields shared by the snapshot and the history query. */
const TARIFF_FIELDS = `?municipality ?operator ?operatorName ?total ?energy ?gridusage ?charge ?aidfee ?meteringrate ?annualmeteringcost ?productName ?tariffUrl`;
const TARIFF_PATTERN = `
  ?o d:municipality ?municipality ;
     d:operator ?operator ;
     d:total ?total .
  OPTIONAL { ?o d:energy ?energy }
  OPTIONAL { ?o d:gridusage ?gridusage }
  OPTIONAL { ?o d:charge ?charge }
  OPTIONAL { ?o d:aidfee ?aidfee }
  OPTIONAL { ?o d:meteringrate ?meteringrate }
  OPTIONAL { ?o d:annualmeteringcost ?annualmeteringcost }
  OPTIONAL { ?o d:energyname ?productName }
  OPTIONAL { ?o d:urltr ?tariffUrl }
  OPTIONAL { ?operator schema:name ?operatorName }`;

export const queries = {
  /** Tariff years present in the Swiss median cube. */
  years: () => `${PREFIXES}
SELECT DISTINCT ?period WHERE {
  <${SWISS_CUBE}> cube:observationSet/cube:observation ?o .
  ?o d:period ?period .
}`,

  /** Consumption categories (H1–H8, C1–C7) with kWh/year and description. */
  categories: () => `${PREFIXES}
SELECT ?name ?size ?description WHERE {
  ?category skos:inScheme <${CATEGORY}conceptscheme> ;
            schema:name ?name .
  OPTIONAL { ?category schema:size ?size }
  OPTIONAL { ?category schema:description ?description FILTER(LANG(?description) = "de" || LANG(?description) = "") }
}`,

  /** dateModified of the tariff cube. */
  sourceModified: () => `${PREFIXES}
SELECT ?modified WHERE { <${CUBE}> schema:dateModified ?modified }`,

  /** Cantons: BFS number, abbreviation and German name. */
  cantons: () => `${PREFIXES}
SELECT ?canton ?abbreviation ?name WHERE {
  ?canton a <https://schema.ld.admin.ch/Canton> ;
          schema:alternateName ?abbreviation .
  OPTIONAL { ?canton schema:name ?name FILTER(LANG(?name) = "de") }
}`,

  /** All municipalities incl. dissolved ones, with canton and postal codes. */
  municipalities: () => `${PREFIXES}
SELECT ?id ?name ?canton (GROUP_CONCAT(DISTINCT ?postalCode; separator=" ") AS ?postalCodes) WHERE {
  ?municipality a <https://schema.ld.admin.ch/Municipality> ;
                schema:identifier ?id ;
                schema:name ?name ;
                schema:containedInPlace ?cantonIri .
  ?cantonIri a <https://schema.ld.admin.ch/Canton> ;
             schema:alternateName ?canton .
  OPTIONAL { ?municipality schema:postalCode ?postalCode }
}
GROUP BY ?id ?name ?canton`,

  /** Supply shares on network level 7 (households), all years. Research 3.7. */
  coverage: () => `${PREFIXES}
PREFIX elcom: <${CUBE}/>
SELECT ?year ?municipality ?operator ?coverageRatio
FROM <https://lindas.admin.ch/elcom/electricityprice>
WHERE {
  ?offer a schema:Offer ;
         schema:temporalCoverage ?year ;
         schema:areaServed ?municipality ;
         schema:offeredBy ?operator ;
         elcom:coverageRatio ?coverageRatio ;
         elcom:networkLevel <${CUBE}/networkLevel/NE7> .
}`,

  /** Official Swiss median total, standard product, all years and categories. */
  swissMedians: () => `${PREFIXES}
SELECT ?period ?category ?total WHERE {
  <${SWISS_CUBE}> cube:observationSet/cube:observation ?o .
  ?o d:period ?period ;
     d:category ?category ;
     d:product <${STANDARD_PRODUCT}> ;
     d:total ?total .
}`,

  /** Official canton median totals for one category, all years. */
  cantonMedians: (category: string) => `${PREFIXES}
SELECT ?period ?canton ?total WHERE {
  <${CANTON_CUBE}> cube:observationSet/cube:observation ?o .
  ?o d:period ?period ;
     d:category <${CATEGORY}${assertCategory(category)}> ;
     d:product <${STANDARD_PRODUCT}> ;
     d:canton ?canton ;
     d:total ?total .
}`,

  /** Every operator tariff of one year and category (standard product). ~2'300 rows. */
  tariffs: (year: number, category: string) => `${PREFIXES}
SELECT ${TARIFF_FIELDS} WHERE {
  <${CUBE}> cube:observationSet/cube:observation ?o .
  ?o d:period "${assertYear(year)}"^^xsd:gYear ;
     d:category <${CATEGORY}${assertCategory(category)}> ;
     d:product <${STANDARD_PRODUCT}> .
  ${TARIFF_PATTERN}
}`,

  /** All years of one municipality and category (standard product). */
  municipalityHistory: (municipalityId: number, category: string) => `${PREFIXES}
SELECT ?period ${TARIFF_FIELDS} WHERE {
  <${CUBE}> cube:observationSet/cube:observation ?o .
  ?o d:municipality <https://ld.admin.ch/municipality/${assertMunicipalityId(municipalityId)}> ;
     d:category <${CATEGORY}${assertCategory(category)}> ;
     d:product <${STANDARD_PRODUCT}> ;
     d:period ?period .
  ${TARIFF_PATTERN}
}`,
};
