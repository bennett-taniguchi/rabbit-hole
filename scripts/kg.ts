// Builds a typed knowledge graph over our cards from two open sources:
//  - ConceptNet 5.7 (CC BY-SA 4.0): commonsense edges like ketchup —MadeOf→ tomato,
//    banana —HasProperty→ yellow. Streamed from the bulk dump (no API).
//  - Wikidata (CC0): facts like Pikachu —media franchise→ Pokémon, Bowser —enemy of→ Mario.
//    A handful of batched SPARQL queries.
// Output data/kg.json:
//   edges:    card ↔ card relations  [a, b, rel, weight]
//   features: card → non-card facts  { cardId: [rel, label, weight][] }
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { CATEGORIES } from '../data/cards';
import { WIKI_TITLES } from '../data/wiki-titles';
import { slug } from '../src/engine/slug';

const UA = 'ConceptForge/0.1 (hobby word game; build-time data script)';
const CN_DUMP = '.cache/kg/conceptnet.csv.gz';
const CN_CACHE = '.cache/kg/conceptnet-filtered.json';
const WD_CACHE = '.cache/kg/wikidata.json';

const cards = CATEGORIES.flatMap((cat) => cat.cards.map(([name]) => ({ id: slug(name), name, cat: cat.id })));

// ───────────── ConceptNet ─────────────

/** Categories whose cards are proper nouns — never singularize those ("Tails" is not "tail"). */
const PROPER = new Set(['landmark', 'naruto', 'pokemon', 'mario', 'games', 'starwars', 'marvel', 'potter', 'movie']);

/** ConceptNet term(s) for a card: "French Fries" → french_fries, french_fry. */
function cnTerms(name: string, cat: string) {
  const base = name.toLowerCase().replace(/[é]/g, 'e').replace(/['.]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const out = new Set([base]);
  if (PROPER.has(cat)) return [...out];
  if (base.endsWith('ies')) out.add(base.slice(0, -3) + 'y');
  else if (base.endsWith('es')) out.add(base.slice(0, -2));
  else if (base.endsWith('s')) out.add(base.slice(0, -1));
  return [...out];
}

const termToCard = new Map<string, string>();
for (const c of cards) for (const t of cnTerms(c.name, c.cat)) if (!termToCard.has(t)) termToCard.set(t, c.id);
// a few helpful aliases
const CN_ALIASES: Record<string, string> = { corn: 'corn', maize: 'corn', doughnut: 'donut', soil: 'earth', cattle: 'cow', infant: 'baby', outer_space: 'space', lightning: 'electricity', thunder: 'electricity', tear: 'tears' };
for (const [t, id] of Object.entries(CN_ALIASES)) termToCard.set(t, id);

const KEEP = new Set(['IsA', 'PartOf', 'HasA', 'MadeOf', 'HasProperty', 'UsedFor', 'CapableOf', 'AtLocation', 'Causes', 'CreatedBy', 'Desires', 'ReceivesAction', 'LocatedNear', 'SymbolOf', 'RelatedTo', 'HasContext', 'Antonym', 'SimilarTo', 'HasPrerequisite', 'MotivatedByGoal']);

type CnEdge = [string, string, string, number]; // start, rel, end, weight (terms)

async function readConceptNet(): Promise<CnEdge[]> {
  if (existsSync(CN_CACHE)) return JSON.parse(readFileSync(CN_CACHE, 'utf8'));
  if (!existsSync(CN_DUMP)) throw new Error(`Missing ${CN_DUMP}. Download https://s3.amazonaws.com/conceptnet/downloads/2019/edges/conceptnet-assertions-5.7.0.csv.gz there.`);
  console.log('Streaming ConceptNet dump (one-time, a few minutes)…');
  const out: CnEdge[] = [];
  const rl = createInterface({ input: createReadStream(CN_DUMP).pipe(createGunzip()), crlfDelay: Infinity });
  let n = 0;
  for await (const line of rl) {
    if (++n % 5_000_000 === 0) process.stdout.write(`  ${n / 1e6}M lines, kept ${out.length}\n`);
    const t1 = line.indexOf('\t');
    const t2 = line.indexOf('\t', t1 + 1);
    const t3 = line.indexOf('\t', t2 + 1);
    const t4 = line.indexOf('\t', t3 + 1);
    const start = line.slice(t2 + 1, t3);
    const end = line.slice(t3 + 1, t4);
    if (!start.startsWith('/c/en/') || !end.startsWith('/c/en/')) continue;
    const rel = line.slice(t1 + 4, t2); // strip "/r/"
    if (!KEEP.has(rel)) continue;
    const s = start.slice(6).split('/')[0];
    const e = end.slice(6).split('/')[0];
    if (!termToCard.has(s) && !termToCard.has(e)) continue;
    const w = Number(/"weight": ([\d.]+)/.exec(line.slice(t4))?.[1] ?? 1);
    out.push([s, rel, e, w]);
  }
  writeFileSync(CN_CACHE, JSON.stringify(out));
  console.log(`  kept ${out.length} edges`);
  return out;
}

// ───────────── Wikidata ─────────────

async function sparql(query: string): Promise<any[]> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch('https://query.wikidata.org/sparql', {
      method: 'POST',
      headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ query }),
    });
    if (res.ok) return (await res.json()).results.bindings;
    if (attempt >= 4) throw new Error(`SPARQL HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
  }
}

/** Wikidata properties worth turning into relations, with how they read in clues. */
const WD_PROPS: Record<string, string> = {
  P31: 'is a', P279: 'is a kind of', P361: 'part of', P527: 'has part', P186: 'made from', P462: 'color',
  P8345: 'franchise', P1441: 'appears in', P1080: 'from universe', P7047: 'enemy of', P3373: 'sibling of',
  P1038: 'relative of', P22: 'father', P25: 'mother', P40: 'child', P144: 'based on', P155: 'follows', P156: 'followed by',
  P1056: 'produces', P4330: 'contains', P366: 'used for', P2283: 'uses', P1535: 'used by', P180: 'depicts',
  P921: 'about', P840: 'set in', P674: 'features', P136: 'genre', P495: 'from', P17: 'in country', P131: 'located in',
  P1552: 'has quality', P2079: 'made by', P1269: 'facet of', P3095: 'practiced by', P2670: 'has parts of class',
  P461: 'opposite of', P138: 'named after', P941: 'inspired by', P1074: 'fictional analog of',
};

async function readWikidata() {
  if (existsSync(WD_CACHE)) return JSON.parse(readFileSync(WD_CACHE, 'utf8')) as { qids: Record<string, string>; rows: [string, string, string, string][] };
  // Card → enwiki title (from the wiki step's resolve cache) → QID.
  const resolve: Record<string, string | null> = existsSync('.cache/wiki/resolve.json') ? JSON.parse(readFileSync('.cache/wiki/resolve.json', 'utf8')) : {};
  const titleOf = new Map<string, string>();
  for (const c of cards) {
    if (WIKI_TITLES[c.name] === null) continue;
    const t = resolve[`${c.id}|${WIKI_TITLES[c.name] ?? c.name}`];
    if (t) titleOf.set(c.id, t);
  }
  const titleToIds = new Map<string, string[]>();
  for (const [id, t] of titleOf) titleToIds.set(t, [...(titleToIds.get(t) ?? []), id]);
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

  console.log(`Wikidata: resolving ${titleToIds.size} articles to items…`);
  const qids: Record<string, string> = {};
  const titles = [...titleToIds.keys()];
  for (let i = 0; i < titles.length; i += 150) {
    const chunk = titles.slice(i, i + 150);
    const rows = await sparql(`SELECT ?item ?title WHERE {
      VALUES ?title { ${chunk.map((t) => `"${esc(t)}"@en`).join(' ')} }
      ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?title. }`);
    for (const r of rows) for (const id of titleToIds.get(r.title.value) ?? []) qids[id] = r.item.value.split('/').pop()!;
  }
  console.log(`  ${Object.keys(qids).length} cards have Wikidata items`);

  console.log('Wikidata: fetching facts…');
  const rows: [string, string, string, string][] = []; // qid, prop, valueQid, valueLabel
  const items = [...new Set(Object.values(qids))];
  const props = Object.keys(WD_PROPS).map((p) => `wdt:${p}`).join(' ');
  for (let i = 0; i < items.length; i += 60) {
    const chunk = items.slice(i, i + 60);
    const res = await sparql(`SELECT ?item ?p ?v ?vl WHERE {
      VALUES ?item { ${chunk.map((q) => `wd:${q}`).join(' ')} }
      VALUES ?p { ${props} }
      ?item ?p ?v . FILTER(isIRI(?v))
      OPTIONAL { ?v rdfs:label ?vl FILTER(lang(?vl) = "en") } }`);
    for (const r of res) {
      rows.push([r.item.value.split('/').pop(), r.p.value.split('/').pop(), r.v.value.split('/').pop(), r.vl?.value ?? '']);
    }
    process.stdout.write('.');
  }
  process.stdout.write('\n');
  const out = { qids, rows };
  writeFileSync(WD_CACHE, JSON.stringify(out));
  return out;
}

// ───────────── assemble ─────────────

const REL_LABEL: Record<string, string> = {
  IsA: 'is a', PartOf: 'part of', HasA: 'has', MadeOf: 'made of', HasProperty: 'is', UsedFor: 'used for',
  CapableOf: 'can', AtLocation: 'found at', Causes: 'causes', CreatedBy: 'created by', Desires: 'wants',
  ReceivesAction: 'can be', LocatedNear: 'near', SymbolOf: 'symbol of', RelatedTo: 'related to', HasContext: 'from',
  Antonym: 'opposite of', SimilarTo: 'like', HasPrerequisite: 'needs', MotivatedByGoal: 'for',
};
/** How much each relation type "explains" a combination. RelatedTo is vague, so it counts little. */
const REL_WEIGHT: Record<string, number> = {
  MadeOf: 1.4, HasProperty: 1.3, PartOf: 1.2, HasA: 1.2, IsA: 1.1, UsedFor: 1.0, CapableOf: 1.0, AtLocation: 0.9,
  CreatedBy: 1.1, SymbolOf: 1.0, Causes: 0.9, Desires: 0.8, ReceivesAction: 0.7, LocatedNear: 0.8, HasContext: 1.0,
  SimilarTo: 0.6, Antonym: 0.5, HasPrerequisite: 0.7, MotivatedByGoal: 0.6, RelatedTo: 0.35,
};

const cn = await readConceptNet();
const wd = await readWikidata();

const edgeMap = new Map<string, [string, string, string, number]>();
const addEdge = (a: string, b: string, rel: string, w: number) => {
  if (a === b) return;
  const key = `${a}|${b}|${rel}`;
  const cur = edgeMap.get(key);
  if (!cur || cur[3] < w) edgeMap.set(key, [a, b, rel, w]);
};
const features: Record<string, Map<string, [string, string, number]>> = {};
const addFeature = (card: string, rel: string, label: string, w: number) => {
  const m = (features[card] ??= new Map());
  const key = `${rel}|${label}`;
  const cur = m.get(key);
  if (!cur || cur[2] < w) m.set(key, [rel, label, w]);
};

for (const [s, rel, e, w] of cn) {
  const a = termToCard.get(s);
  const b = termToCard.get(e);
  const strength = (REL_WEIGHT[rel] ?? 0.5) * Math.min(2, Math.log2(1 + w));
  if (a && b) addEdge(a, b, REL_LABEL[rel], strength);
  else if (a) addFeature(a, REL_LABEL[rel], e.replace(/_/g, ' '), strength);
  else if (b && rel !== 'RelatedTo') addFeature(b, `←${REL_LABEL[rel]}`, s.replace(/_/g, ' '), strength * 0.6);
}

const qidToCards = new Map<string, string[]>();
for (const [id, q] of Object.entries(wd.qids)) qidToCards.set(q, [...(qidToCards.get(q) ?? []), id]);
for (const [q, p, v, label] of wd.rows) {
  if (!WD_PROPS[p]) continue;
  const from = qidToCards.get(q) ?? [];
  const to = qidToCards.get(v);
  for (const a of from) {
    if (to) for (const b of to) addEdge(a, b, WD_PROPS[p], 1.5);
    else if (label) addFeature(a, WD_PROPS[p], label, 1.2);
  }
}

const MAX_FEATURES = 60;
const featureOut: Record<string, [string, string, number][]> = {};
for (const [card, m] of Object.entries(features)) {
  featureOut[card] = [...m.values()].sort((x, y) => y[2] - x[2]).slice(0, MAX_FEATURES).map(([r, l, w]) => [r, l, +w.toFixed(2)]);
}
const edges = [...edgeMap.values()].map(([a, b, r, w]) => [a, b, r, +w.toFixed(2)]);
writeFileSync('data/kg.json', JSON.stringify({ edges, features: featureOut }));

const covered = new Set(edges.flatMap(([a, b]) => [a, b]));
const noFacts = cards.filter((c) => !covered.has(c.id) && !(featureOut[c.id]?.length));
console.log(`KG: ${edges.length} card↔card edges touching ${covered.size} cards; features for ${Object.keys(featureOut).length} cards; ${noFacts.length} cards with no facts${noFacts.length ? ': ' + noFacts.map((c) => c.name).join(', ') : ''}`);
