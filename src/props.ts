// The Wikidata properties the game understands. This small registry is the only hand-written
// "labeling": everything else (members, values, groups, clues, fakes) is derived from the data.
//   quantity → number in `unit` (scripts convert from Wikidata's unit)
//   time     → year (negative = BCE)
//   item     → another entity (country, author, cuisine…)
//   coord    → [lat, lon]

export type PropKind = 'quantity' | 'time' | 'item' | 'coord';

export interface PropDef {
  kind: PropKind;
  /** short noun for UI: "Weight", "Founded" */
  name: string;
  unit?: string;
  /** sentence for Real-or-Fake / clues; {x} = subject, {v} = formatted value */
  say: string;
  /** for "Higher or Lower": the question asked about it */
  compare?: string;
}

export const PROPS: Record<string, PropDef> = {
  // quantities
  P2067: { kind: 'quantity', name: 'Weight', unit: 'kg', say: '{x} can weigh about {v}.', compare: 'weighs more' },
  P2048: { kind: 'quantity', name: 'Height', unit: 'm', say: '{x} is about {v} tall.', compare: 'is taller' },
  P2043: { kind: 'quantity', name: 'Length', unit: 'm', say: '{x} is about {v} long.', compare: 'is longer' },
  P2250: { kind: 'quantity', name: 'Lifespan', unit: 'years', say: '{x} lives about {v}.', compare: 'lives longer' },
  P2052: { kind: 'quantity', name: 'Top speed', unit: 'km/h', say: '{x} can reach {v}.', compare: 'is faster' },
  P1082: { kind: 'quantity', name: 'Population', unit: '', say: '{x} has a population of about {v}.', compare: 'has more people' },
  P2046: { kind: 'quantity', name: 'Area', unit: 'km²', say: '{x} covers about {v}.', compare: 'is bigger' },
  P2044: { kind: 'quantity', name: 'Elevation', unit: 'm', say: '{x} sits {v} above sea level.', compare: 'is higher up' },
  P2131: { kind: 'quantity', name: 'GDP', unit: 'USD', say: '{x} has a GDP of about {v}.', compare: 'has the bigger economy' },
  P2139: { kind: 'quantity', name: 'Revenue', unit: 'USD', say: '{x} makes about {v} a year.', compare: 'makes more money' },
  P1128: { kind: 'quantity', name: 'Employees', unit: '', say: '{x} employs about {v} people.', compare: 'has more employees' },
  P2142: { kind: 'quantity', name: 'Box office', unit: 'USD', say: '{x} grossed about {v}.', compare: 'grossed more' },
  P2047: { kind: 'quantity', name: 'Running time', unit: 'min', say: '{x} runs about {v}.', compare: 'is longer' },
  P2120: { kind: 'quantity', name: 'Radius', unit: 'km', say: '{x} has a radius of about {v}.', compare: 'is bigger' },
  P2583: { kind: 'quantity', name: 'Distance from Earth', unit: 'ly', say: '{x} is about {v} from Earth.', compare: 'is farther away' },
  P1104: { kind: 'quantity', name: 'Pages', unit: '', say: '{x} has about {v} pages.', compare: 'is longer' },
  P1113: { kind: 'quantity', name: 'Episodes', unit: '', say: '{x} has {v} episodes.', compare: 'has more episodes' },
  // times
  P569: { kind: 'time', name: 'Born', say: '{x} was born in {v}.', compare: 'was born earlier' },
  P570: { kind: 'time', name: 'Died', say: '{x} died in {v}.', compare: 'died earlier' },
  P571: { kind: 'time', name: 'Founded', say: '{x} was founded or created in {v}.', compare: 'is older' },
  P576: { kind: 'time', name: 'Ended', say: '{x} ended in {v}.' },
  P580: { kind: 'time', name: 'Started', say: '{x} began in {v}.', compare: 'started earlier' },
  P582: { kind: 'time', name: 'Ended', say: '{x} ended in {v}.' },
  P585: { kind: 'time', name: 'Date', say: '{x} happened in {v}.', compare: 'happened earlier' },
  P575: { kind: 'time', name: 'Invented', say: '{x} was invented or discovered in {v}.', compare: 'came first' },
  P577: { kind: 'time', name: 'Released', say: '{x} was released in {v}.', compare: 'came out first' },
  P619: { kind: 'time', name: 'Launched', say: '{x} launched in {v}.', compare: 'launched first' },
  P1619: { kind: 'time', name: 'Opened', say: '{x} opened in {v}.', compare: 'opened first' },
  // items
  P17: { kind: 'item', name: 'Country', say: '{x} is in {v}.' },
  P495: { kind: 'item', name: 'Origin', say: '{x} comes from {v}.' },
  P2012: { kind: 'item', name: 'Cuisine', say: '{x} is part of {v}.' },
  P27: { kind: 'item', name: 'Citizenship', say: '{x} was a citizen of {v}.' },
  P106: { kind: 'item', name: 'Occupation', say: '{x} worked as a {v}.' },
  P50: { kind: 'item', name: 'Author', say: '{x} was written by {v}.' },
  P57: { kind: 'item', name: 'Director', say: '{x} was directed by {v}.' },
  P175: { kind: 'item', name: 'Performer', say: '{x} is by {v}.' },
  P136: { kind: 'item', name: 'Genre', say: '{x} is a {v} work.' },
  P452: { kind: 'item', name: 'Industry', say: '{x} works in {v}.' },
  P159: { kind: 'item', name: 'Headquarters', say: '{x} is headquartered in {v}.' },
  P30: { kind: 'item', name: 'Continent', say: '{x} is in {v}.' },
  P36: { kind: 'item', name: 'Capital', say: 'The capital of {x} is {v}.' },
  P38: { kind: 'item', name: 'Currency', say: '{x} uses the {v}.' },
  P37: { kind: 'item', name: 'Language', say: '{v} is an official language of {x}.' },
  P84: { kind: 'item', name: 'Architect', say: '{x} was designed by {v}.' },
  P61: { kind: 'item', name: 'Inventor', say: '{x} was invented or discovered by {v}.' },
  P1441: { kind: 'item', name: 'Appears in', say: '{x} appears in {v}.' },
  P1080: { kind: 'item', name: 'Universe', say: '{x} is from the {v} universe.' },
  P179: { kind: 'item', name: 'Series', say: '{x} is part of the {v} series.' },
  P397: { kind: 'item', name: 'Orbits', say: '{x} orbits {v}.' },
  P641: { kind: 'item', name: 'Sport', say: '{x} plays {v}.' },
  P54: { kind: 'item', name: 'Team', say: '{x} played for {v}.' },
  P118: { kind: 'item', name: 'League', say: '{x} plays in {v}.' },
  P141: { kind: 'item', name: 'Conservation status', say: '{x} is listed as {v}.' },
  P523: { kind: 'item', name: 'Lived from', say: '{x} first appeared in the {v}.' },
  P31: { kind: 'item', name: 'Type', say: '{x} is a {v}.' },
  P171: { kind: 'item', name: 'Parent taxon', say: '{x} belongs to {v}.' },
  // coordinates
  P625: { kind: 'coord', name: 'Location', say: '' },
  // derived at build time
  AGE: { kind: 'quantity', name: 'Age at death', unit: 'years', say: '{x} lived to {v}.', compare: 'lived longer' },
  DURATION: { kind: 'quantity', name: 'Duration', unit: 'years', say: '{x} lasted about {v}.', compare: 'lasted longer' },
};

/** Quantities where several values usually mean ranges or sexes: keep the largest. */
export const TAKE_MAX = new Set(['P2067', 'P2048', 'P2043', 'P2052', 'P2250']);

/** Wikidata unit item → [canonical unit, factor]. Values in other units are dropped. */
export const UNITS: Record<string, [string, number]> = {
  Q11570: ['kg', 1], Q41803: ['kg', 0.001], Q191118: ['kg', 1000], Q100995: ['kg', 0.453592], Q48013: ['kg', 0.0283495],
  Q11573: ['m', 1], Q174728: ['m', 0.01], Q174789: ['m', 0.001], Q828224: ['m', 1000], Q3710: ['m', 0.3048], Q218593: ['m', 0.0254], Q253276: ['m', 1609.34],
  Q577: ['years', 1], Q1092296: ['years', 1], Q5151: ['years', 1 / 12], Q573: ['years', 1 / 365.25], Q23387: ['years', 1 / 52.18],
  Q180154: ['km/h', 1], Q182429: ['km/h', 3.6], Q211256: ['km/h', 1.60934], Q128822: ['km/h', 1.852],
  Q712226: ['km²', 1], Q25343: ['km²', 1e-6], Q35852: ['km²', 0.01], Q232291: ['km²', 2.58999], Q81292: ['km²', 0.00404686],
  Q531: ['ly', 1], Q12129: ['ly', 3.26156], Q1811: ['ly', 1.58125e-5],
  Q4917: ['USD', 1],
  Q7727: ['min', 1], Q25235: ['min', 60], Q11574: ['min', 1 / 60],
  Q199: ['', 1],
};

/** Which canonical unit each quantity property must end up in (filters mismatched units). */
export const UNIT_OF: Record<string, string> = Object.fromEntries(
  Object.entries(PROPS).filter(([, p]) => p.kind === 'quantity').map(([id, p]) => [id, p.unit ?? '']),
);

export function formatQuantity(v: number, unit = ''): string {
  if (unit === 'USD') return `$${compact(v)}`;
  if (unit === 'kg' && v < 1) return `${round(v * 1000)} g`;
  if (unit === 'kg' && v >= 1000) return `${round(v / 1000)} tonnes`;
  if (unit === 'm' && v < 1) return `${round(v * 100)} cm`;
  if (unit === 'm' && v >= 10000) return `${compact(v / 1000)} km`;
  if (unit === 'years' && v < 1) return `${round(v * 12)} months`;
  if (unit === 'min' && v >= 120) return `${round(v / 60)} hours`;
  return `${compact(v)}${unit ? ` ${unit}` : ''}`;
}

export function formatYear(y: number): string {
  return y < 0 ? `${-y} BCE` : String(y);
}

function round(v: number) {
  return v >= 100 ? Math.round(v).toLocaleString('en-US') : String(Number(v.toPrecision(2)));
}

function compact(v: number) {
  const a = Math.abs(v);
  if (a >= 1e12) return `${round(v / 1e12)} trillion`;
  if (a >= 1e9) return `${round(v / 1e9)} billion`;
  if (a >= 1e6) return `${round(v / 1e6)} million`;
  return round(v);
}
