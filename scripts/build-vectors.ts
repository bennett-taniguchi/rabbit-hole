// Embeds every card two ways — the hand-written description and the Wikipedia
// intro — and blends them into public/data/vectors.bin (Float32, normalized).
// Also writes public/data/cards.json with art, credits and the link graph.
//   WIKI_MIX=0.2 npm run vectors     (0 = descriptions only)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pipeline, env } from '@huggingface/transformers';
import { CATEGORIES } from '../data/cards';
import { OVERRIDES } from '../data/overrides';
import type { Card, CardBundle } from '../src/engine/types';
import { slug } from '../src/engine/slug';
import type { WikiEntry } from './wiki';
import type { KgBundle } from '../src/engine/logic';

const MODEL = process.env.MODEL ?? 'Xenova/all-mpnet-base-v2';
const WIKI_MIX = Number(process.env.WIKI_MIX ?? 0.2);
env.cacheDir = '.cache/models';

const wiki: Record<string, WikiEntry> = existsSync('data/wiki.json') ? JSON.parse(readFileSync('data/wiki.json', 'utf8')) : {};

const cards: Card[] = [];
const seen = new Set<string>();
for (const cat of CATEGORIES) {
  for (const [name, emoji, desc] of cat.cards) {
    const id = slug(name);
    if (seen.has(id)) throw new Error(`Duplicate card id: ${id}`);
    seen.add(id);
    const w = wiki[id];
    const card: Card = { id, name, emoji, desc, category: cat.id, kind: cat.kind, canResult: cat.canResult ?? true };
    if (w) card.wiki = w.url;
    cards.push(card);
  }
}

// Reviewed recipes (data/reviewed.json, from the review loop) first, so hand-written OVERRIDES win on conflict.
const reviewed: { recipes: string[][]; blocked: string[][] } = existsSync('data/reviewed.json') ? JSON.parse(readFileSync('data/reviewed.json', 'utf8')) : { recipes: [], blocked: [] };
// Gemini pair table (data/ai-pairs.json): agreed recipes, plus recipes for proposals that became cards.
const aiPairs: { recipes: string[][]; blocked: string[][]; proposals: Record<string, { pairs: string[][] }> } = existsSync('data/ai-pairs.json')
  ? JSON.parse(readFileSync('data/ai-pairs.json', 'utf8'))
  : { recipes: [], blocked: [], proposals: {} };
const proposalRecipes = Object.entries(aiPairs.proposals).flatMap(([name, p]) => (seen.has(slug(name)) ? p.pairs.map((pair) => [...pair, slug(name)]) : []));
// Precedence (later wins): Gemini → proposal cards → Haiku-reviewed → hand-written.
const overrides: string[][] = [...aiPairs.recipes, ...proposalRecipes, ...reviewed.recipes].filter((o) => o.every((id) => seen.has(id)));
// Combinations take exactly 2 cards; longer hand-written recipes are skipped.
const longRecipes = OVERRIDES.filter((o) => o.length > 3).length;
if (longRecipes) console.warn(`  skipping ${longRecipes} recipes with more than 2 inputs`);
for (const o of OVERRIDES.filter((o) => o.length === 3)) {
  const ids = o.map(slug);
  const missing = o.filter((_, i) => !seen.has(ids[i]));
  if (missing.length) console.warn(`  skip override [${o.join(' + ')}]: unknown ${missing.join(', ')}`);
  else overrides.push(ids);
}

// Undirected link graph: a ~ b if either article links to the other.
const index = new Map(cards.map((c, i) => [c.id, i]));
const adj = cards.map(() => new Set<number>());
for (const [id, w] of Object.entries(wiki)) {
  const a = index.get(id);
  if (a === undefined) continue;
  for (const other of w.links) {
    const b = index.get(other);
    if (b === undefined || b === a) continue;
    adj[a].add(b);
    adj[b].add(a);
  }
}

/** Embeds texts, caching by model + text so tweaks only re-embed what changed. */
async function embed(texts: string[], cacheName: string) {
  const path = `.cache/emb-${cacheName}.json`;
  const cache: Record<string, number[]> = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const key = (t: string) => `${MODEL}::${t}`;
  const todo = [...new Set(texts.filter((t) => t && !cache[key(t)]))];
  if (todo.length) {
    console.log(`Embedding ${todo.length} ${cacheName} texts with ${MODEL}…`);
    const extract = await pipeline('feature-extraction', MODEL, { dtype: 'fp32' });
    for (let i = 0; i < todo.length; i += 32) {
      const batch = todo.slice(i, i + 32);
      const out = await extract(batch, { pooling: 'mean', normalize: true });
      const d = out.dims[1];
      batch.forEach((t, j) => (cache[key(t)] = Array.from((out.data as Float32Array).slice(j * d, (j + 1) * d))));
    }
    writeFileSync(path, JSON.stringify(cache));
  }
  return texts.map((t) => (t ? cache[key(t)] : null));
}

// Optionally append the strongest ConceptNet facts to what gets embedded (CN_FACTS=4). Off by default:
// it measurably hurts the vectors (eval top-1 35% → 21%), since facts like "is a dish" blur cards together.
const CN_FACTS = Number(process.env.CN_FACTS ?? 0);
const kgFacts: Record<string, [string, string, number][]> = existsSync('data/kg.json') ? JSON.parse(readFileSync('data/kg.json', 'utf8')).features : {};
const factText = (id: string) =>
  (kgFacts[id] ?? [])
    .filter(([r]) => !r.startsWith('←') && r !== 'related to')
    .slice(0, CN_FACTS)
    .map(([r, l]) => `${r} ${l}`)
    .join('; ');
const descVecs = await embed(cards.map((c) => (CN_FACTS && factText(c.id) ? `${c.name}: ${c.desc}. ${factText(c.id)}` : `${c.name}: ${c.desc}`)), 'desc');
const wikiVecs = await embed(cards.map((c) => (wiki[c.id]?.extract ? `${c.name}: ${wiki[c.id].extract}` : '')), 'wiki');
const dim = descVecs[0]!.length;

/** Blend description + wiki vectors; exported raw too so scripts/eval.ts can sweep the mix. */
function blend(mix: number) {
  const out = new Float32Array(cards.length * dim);
  cards.forEach((_, i) => {
    const a = descVecs[i]!;
    const b = wikiVecs[i];
    const m = b ? mix : 0;
    let norm = 0;
    for (let k = 0; k < dim; k++) {
      const v = (1 - m) * a[k] + m * (b ? b[k] : 0);
      out[i * dim + k] = v;
      norm += v * v;
    }
    norm = Math.sqrt(norm);
    for (let k = 0; k < dim; k++) out[i * dim + k] /= norm;
  });
  return out;
}

mkdirSync('public/data', { recursive: true });
const bundle: CardBundle = {
  dim,
  categories: CATEGORIES.map(({ id, label, kind, color }) => ({ id, label, kind, color })),
  cards,
  overrides,
  blocked: [...reviewed.blocked, ...aiPairs.blocked].filter((p) => p.every((id) => seen.has(id)) && !overrides.some((o) => o.length === 3 && [o[0], o[1]].sort().join('+') === [...p].sort().join('+'))),
  links: adj.map((s) => [...s].sort((a, b) => a - b)),
};
writeFileSync('public/data/cards.json', JSON.stringify(bundle));
writeFileSync('public/data/vectors.bin', Buffer.from(blend(WIKI_MIX).buffer));
writeFileSync('.cache/vec-desc.bin', Buffer.from(blend(0).buffer));
writeFileSync('.cache/vec-wiki.bin', Buffer.from(blend(1).buffer));

// Card attributes (from npm run ai:attributes) with references resolved to existing cards only.
if (existsSync('data/attributes.json')) {
  const raw: Record<string, Record<string, unknown>> = JSON.parse(readFileSync('data/attributes.json', 'utf8'));
  const ok = (v: unknown) => (typeof v === 'string' && index.has(v) ? v : null);
  const toId = (n: unknown) => (typeof n === 'string' ? (index.has(slug(n)) ? slug(n) : null) : null);
  const out: Record<string, unknown> = {};
  for (const [id, a] of Object.entries(raw)) {
    if (!index.has(id)) continue;
    out[id] = {
      set: a.set ?? null,
      colors: ((a.colors as string[]) ?? []).map(toId).filter(Boolean),
      size: a.size,
      alignment: a.alignment,
      traits: ((a.traits as string[]) ?? []).map(toId).filter(Boolean),
      elements: ((a.elements as string[]) ?? []).map(toId).filter(Boolean),
      parts: ((a.parts as string[]) ?? []).map(ok).filter(Boolean),
      opposite: ok(a.opposite), evolvesTo: ok(a.evolvesTo), evolvesFrom: ok(a.evolvesFrom),
      young: ok(a.young), evilVersion: ok(a.evilVersion), goodVersion: ok(a.goodVersion),
    };
  }
  writeFileSync('public/data/attributes.json', JSON.stringify(out));
  console.log(`Attributes: ${Object.keys(out).length} cards → public/data/attributes.json`);
}

// Compact knowledge graph for the browser (string tables + card indices).
if (existsSync('data/kg.json')) {
  const kg: { edges: [string, string, string, number][]; features: Record<string, [string, string, number][]> } = JSON.parse(readFileSync('data/kg.json', 'utf8'));
  const rels: string[] = [];
  const labels: string[] = [];
  const intern = (table: string[], map: Map<string, number>, s: string) => {
    let i = map.get(s);
    if (i === undefined) map.set(s, (i = table.push(s) - 1));
    return i;
  };
  const relIdx = new Map<string, number>();
  const labelIdx = new Map<string, number>();
  const out: KgBundle = {
    rels,
    labels,
    edges: kg.edges
      .filter(([a, b]) => index.has(a) && index.has(b))
      .map(([a, b, r, w]) => [index.get(a)!, index.get(b)!, intern(rels, relIdx, r), w]),
    features: cards.map((c) => (kg.features[c.id] ?? []).map(([r, l, w]) => [intern(rels, relIdx, r), intern(labels, labelIdx, l), w])),
  };
  writeFileSync('public/data/kg.json', JSON.stringify(out));
  console.log(`KG: ${out.edges.length} edges, ${labels.length} fact labels → public/data/kg.json`);
}

const edges = adj.reduce((n, s) => n + s.size, 0) / 2;
console.log(`Wrote ${cards.length} cards × ${dim}d (wiki mix ${WIKI_MIX}), ${overrides.length} recipes (${reviewed.recipes.length} reviewed, ${aiPairs.recipes.length + proposalRecipes.length} AI), ${bundle.blocked!.length} blocked, ${edges} link edges, ${cards.filter((c) => c.img).length} with art.`);
