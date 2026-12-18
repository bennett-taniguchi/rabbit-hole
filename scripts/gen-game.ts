// Builds public/data/game.json from the forge (recipes → knowledge graph → strict vectors):
//  - rarity: how deep each card sits below the Free Play deck
//  - themes: Theme Rush configs — a generated starting deck per theme and tier
//    thresholds calibrated by simulating a sensible player
//  - gauntletDecks: several distinct broad decks that can reach many themes
//  - riddles: hidden target + clues from its facts + a short solvable chain
//   npm run game
import { writeFileSync } from 'node:fs';
import { loadCombiner } from './load';
import { slug } from '../src/engine/slug';
import { FREE_PLAY_START, RARITY_POINTS, SECONDS_PER_ATTEMPT, THEME_SECONDS } from '../src/engine/decks';
import { THEMES } from '../data/themes';
import { ALL_CATEGORIES, SHELVED } from '../data/cards';
import type { GameData, Rarity, Riddle, Theme } from '../src/engine/types';

const { bundle, combiner, forge, logic } = loadCombiner();
const N = bundle.cards.length;
const ids = bundle.cards.map((c) => c.id);
const idx = new Map(ids.map((id, i) => [id, i]));
const isModifier = (i: number) => bundle.cards[i].kind === 'modifier';

// ───────────── pair table ─────────────

console.log('Computing all pair results…');
const t0 = Date.now();
const pair = new Int16Array(N * N).fill(-1);
const pairScore = new Float32Array(N * N);
for (let a = 0; a < N; a++) {
  for (let b = a + 1; b < N; b++) {
    const r = forge.combine([ids[a], ids[b]]);
    if (r.kind === 'result') {
      pair[a * N + b] = pair[b * N + a] = idx.get(r.id)!;
      // recipes and graph-backed results are "confident"; vector fallbacks a bit less
      const conf = r.via === 'recipe' ? 1 : r.via === 'logic' ? Math.min(1, 0.55 + r.score * 0.3) : r.score;
      pairScore[a * N + b] = pairScore[b * N + a] = conf;
    }
  }
}
const pairCount = pair.reduce((n, x) => n + (x >= 0 ? 1 : 0), 0) / 2;
console.log(`  ${pairCount} of ${(N * (N - 1)) / 2} pairs make something (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
const bigRecipes = bundle.overrides
  .filter((o) => o.length > 3)
  .map((o) => ({ inputs: o.slice(0, -1).map((id) => idx.get(id)!), result: idx.get(o[o.length - 1])! }));

/** Recipe-chain search (pairs + bigger recipes). Per reached card: its cheapest step set. */
type Derivation = Map<number, number[]>;
function explore(start: number[], maxRounds = 10) {
  const startSet = new Set(start);
  const deriv = new Map<number, Derivation>(start.map((i) => [i, new Map()]));
  const offer = (inputs: number[], result: number) => {
    if (startSet.has(result)) return false;
    const steps: Derivation = new Map();
    for (const i of inputs) for (const [k, v] of deriv.get(i)!) steps.set(k, v);
    if (steps.has(result)) return false;
    steps.set(result, inputs);
    const cur = deriv.get(result);
    if (cur && cur.size <= steps.size) return false;
    deriv.set(result, steps);
    return true;
  };
  for (let round = 0; round < maxRounds; round++) {
    let changed = false;
    const known = [...deriv.keys()];
    for (let i = 0; i < known.length; i++) {
      for (let j = i + 1; j < known.length; j++) {
        const r = pair[known[i] * N + known[j]];
        if (r >= 0 && offer([known[i], known[j]], r)) changed = true;
      }
    }
    for (const o of bigRecipes) if (o.inputs.every((i) => deriv.has(i)) && offer(o.inputs, o.result)) changed = true;
    if (!changed) break;
  }
  return deriv;
}

const stepConfidence = (inputs: number[]) => (inputs.length > 2 ? 1 : pairScore[inputs[0] * N + inputs[1]] || 1);
function chainQuality(steps: Derivation) {
  let min = 1;
  let sum = 0;
  for (const inputs of steps.values()) {
    const s = stepConfidence(inputs);
    min = Math.min(min, s);
    sum += s;
  }
  return 0.6 * min + 0.4 * (sum / Math.max(1, steps.size));
}

/** Deterministic PRNG so output is reproducible. */
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

// ───────────── rarity ─────────────

const freeStart = FREE_PLAY_START.map((id) => idx.get(id)!);
const freeDeriv = explore(freeStart);
const rarity: Record<string, Rarity> = {};
const freeSet = new Set(freeStart);
const others = ids.map((_, i) => i).filter((i) => !freeSet.has(i));
others.sort((a, b) => {
  const da = freeDeriv.get(a);
  const db = freeDeriv.get(b);
  return (da ? da.size : 99) - (db ? db.size : 99) || (db ? chainQuality(db) : 0) - (da ? chainQuality(da) : 0);
});
for (const i of freeStart) rarity[ids[i]] = 'common';
others.forEach((i, rank) => {
  const q = rank / others.length;
  rarity[ids[i]] = q < 0.4 ? 'common' : q < 0.72 ? 'rare' : q < 0.91 ? 'epic' : 'legendary';
});
console.log('Rarity:', Object.values(rarity).reduce<Record<string, number>>((m, r) => ((m[r] = (m[r] ?? 0) + 1), m), {}));
const points = (i: number) => RARITY_POINTS[rarity[ids[i]]];

// ───────────── reachability helpers ─────────────

const CONFIDENT = 0.6;

/** Cards first reachable at each hop (only confident pair steps when minScore > 0). */
function reachHops(deck: number[], hops: number, minScore = 0) {
  const have = new Set(deck);
  const firstHop = new Map<number, number>();
  let frontier = new Set(deck);
  for (let h = 1; h <= hops; h++) {
    const known = [...have];
    const fresh: number[] = [];
    for (let i = 0; i < known.length; i++) {
      for (let j = i + 1; j < known.length; j++) {
        if (h > 1 && !frontier.has(known[i]) && !frontier.has(known[j])) continue;
        const k = known[i] * N + known[j];
        const r = pair[k];
        if (r >= 0 && pairScore[k] >= minScore && !have.has(r) && !firstHop.has(r)) {
          firstHop.set(r, h);
          fresh.push(r);
        }
      }
    }
    for (const o of bigRecipes) {
      if (!have.has(o.result) && !firstHop.has(o.result) && o.inputs.every((i) => have.has(i))) {
        firstHop.set(o.result, h);
        fresh.push(o.result);
      }
    }
    for (const f of fresh) have.add(f);
    frontier = new Set(fresh);
  }
  return firstHop;
}

const modifiers = ids.map((_, i) => i).filter(isModifier);

/** Greedy deck: best opening pair, then add the card (from `pool`) that most increases `value`. */
function greedyDeck(size: number, value: (deck: number[]) => number, pool: number[] = modifiers) {
  const modifiers = pool;
  let best: number[] = [];
  let bestV = -1;
  for (let a = 0; a < modifiers.length; a++) {
    for (let b = a + 1; b < modifiers.length; b++) {
      const v = value([modifiers[a], modifiers[b]]);
      if (v > bestV) {
        bestV = v;
        best = [modifiers[a], modifiers[b]];
      }
    }
  }
  const deck = [...best];
  while (deck.length < size) {
    let pick = -1;
    let pickV = -1;
    for (const c of modifiers) {
      if (deck.includes(c)) continue;
      const v = value([...deck, c]);
      if (v > pickV) {
        pickV = v;
        pick = c;
      }
    }
    deck.push(pick);
  }
  return deck;
}

// ───────────── themes ─────────────

function simulate(start: number[], members: Set<number>, relevance: Float32Array, seed: number) {
  const rand = rng(seed);
  const deck = [...start];
  const have = new Set(start);
  const tried = new Set<number>();
  let score = 0;
  const attempts = Math.floor(THEME_SECONDS / SECONDS_PER_ATTEMPT);
  const pickCard = () => {
    let total = 0;
    for (const c of deck) total += relevance[c];
    let x = rand() * total;
    for (const c of deck) if ((x -= relevance[c]) <= 0) return c;
    return deck[deck.length - 1];
  };
  for (let t = 0; t < attempts; t++) {
    let a = -1;
    let b = -1;
    for (let tries = 0; tries < 40; tries++) {
      a = pickCard();
      b = pickCard();
      if (a !== b && !tried.has(a * N + b)) break;
    }
    if (a === b) continue;
    tried.add(a * N + b);
    tried.add(b * N + a);
    const r = pair[a * N + b];
    if (r >= 0 && !have.has(r)) {
      have.add(r);
      deck.push(r);
      if (members.has(r)) score += points(r);
    }
  }
  return score;
}

const percentile = (xs: number[], p: number) => xs[Math.min(xs.length - 1, Math.floor(p * xs.length))];
const DECK_SIZE = 12;
const themes: Theme[] = [];
const memberSets: Set<number>[] = [];
const shelvedIds = new Set(ALL_CATEGORIES.filter((c) => SHELVED.has(c.id)).flatMap((c) => c.cards.map(([n]) => slug(n))));
const MIN_THEME_MEMBERS = 6;
for (const def of THEMES) {
  const members = new Set(
    def.members.map(slug).flatMap((id) => {
      if (idx.has(id)) return [idx.get(id)!];
      if (!shelvedIds.has(id)) console.warn(`  theme ${def.id}: unknown member "${id}"`);
      return [];
    }),
  );
  if (members.size < MIN_THEME_MEMBERS) {
    console.log(`  theme ${def.id}: shelved (${members.size} members left)`);
    continue;
  }
  const deck = greedyDeck(DECK_SIZE, (d) => {
    let v = 0;
    for (const [card, hop] of reachHops(d, d.length > 2 ? 2 : 1, CONFIDENT)) if (members.has(card)) v += points(card) * (hop === 1 ? 1 : 0.6);
    return v;
  });

  const relevance = new Float32Array(N);
  for (let c = 0; c < N; c++) {
    let s = 0;
    for (const m of members) s += combiner.similarity(ids[c], ids[m]);
    relevance[c] = Math.exp(6 * (s / members.size));
  }
  const scores = Array.from({ length: 400 }, (_, i) => simulate(deck, members, relevance, i + 1)).sort((a, b) => a - b);
  const reach2 = reachHops(deck, 2);
  const reach3 = reachHops(deck, 3);
  const reachable = [...members].filter((m) => reach3.has(m)).length;
  if (reachable < MIN_THEME_MEMBERS) {
    console.log(`  theme ${def.id}: shelved (only ${reachable} members reachable)`);
    continue;
  }
  memberSets.push(members);
  const raw = [1, percentile(scores, 0.2), percentile(scores, 0.4), percentile(scores, 0.6), percentile(scores, 0.8), percentile(scores, 0.95), Math.ceil(scores[scores.length - 1] * 1.15)];
  const thresholds: number[] = [];
  for (const t of raw) thresholds.push(Math.max(t, (thresholds.at(-1) ?? 0) + 1));
  themes.push({
    id: def.id,
    name: def.name,
    icon: def.icon,
    prompt: def.prompt,
    start: deck.map((i) => ids[i]),
    members: [...members].filter((m) => reach3.has(m)).map((m) => ids[m]),
    seconds: THEME_SECONDS,
    thresholds,
    reachablePoints: [...reach2].filter(([c]) => members.has(c)).reduce((s, [c]) => s + points(c), 0),
  });
  const m1 = [...reachHops(deck, 1)].filter(([c]) => members.has(c)).length;
  console.log(
    `${def.id.padEnd(10)} 1-hop ${String(m1).padStart(2)}  ≤3-hop ${String(themes.at(-1)!.members.length).padStart(2)}/${members.size}  ` +
      `median ${percentile(scores, 0.5)}  tiers ${thresholds.join('/')}  deck: ${deck.map((i) => bundle.cards[i].name).join(', ')}`,
  );
}

// ───────────── gauntlet ─────────────

// Several broad decks that can each reach members of many different themes. Each deck draws
// from a random half of the modifiers and may reuse at most a few cards from earlier decks,
// so runs start differently.
const GAUNTLET_DECKS = 8;
const MAX_SHARED = 4;
const gauntletDecks: number[][] = [];
const deckRand = rng(99);
const breadth = (d: number[]) => {
  const reach = reachHops(d, 1, CONFIDENT);
  let v = 0;
  for (const set of memberSets) {
    let k = 0;
    for (const c of reach.keys()) if (set.has(c)) k++;
    v += Math.min(k, 3); // reward breadth across themes over depth in one
  }
  return v;
};
for (let d = 0; d < GAUNTLET_DECKS; d++) {
  const used = new Map<number, number>();
  for (const deck of gauntletDecks) for (const c of deck) used.set(c, (used.get(c) ?? 0) + 1);
  const pool = modifiers.filter(() => deckRand() < 0.55);
  const deck = greedyDeck(16, (cand) => {
    const shared = cand.filter((c) => used.has(c)).length;
    if (gauntletDecks.some((prev) => cand.filter((c) => prev.includes(c)).length > MAX_SHARED)) return -1;
    return breadth(cand) - shared * 0.5;
  }, pool);
  gauntletDecks.push(deck);
  console.log(`gauntlet deck ${d + 1}: ${deck.map((i) => bundle.cards[i].name).join(', ')}`);
}

// ───────────── riddles ─────────────

/** For each card: confident pairs that make it. */
const makers = new Map<number, [number, number, number][]>();
for (let a = 0; a < N; a++) {
  for (let b = a + 1; b < N; b++) {
    const k = a * N + b;
    if (pair[k] >= 0 && pairScore[k] >= CONFIDENT) makers.set(pair[k], [...(makers.get(pair[k]) ?? []), [a, b, pairScore[k]]]);
  }
}

/** Hide the target's name inside a clue. */
const mask = (text: string, name: string) => text.split(name).join('???');

function cluesFor(t: number): string[] {
  if (!logic) return [];
  const name = bundle.cards[t].name;
  const facts = logic.facts(ids[t], 6);
  const rels = logic
    .relations(ids[t])
    .slice(0, 4)
    .map((r) => mask(r.text, name));
  const out: string[] = [];
  // interleave so early clues mix facts and relations
  for (let i = 0; out.length < 7 && (i < facts.length || i < rels.length); i++) {
    if (facts[i]) out.push(facts[i]);
    if (rels[i]) out.push(rels[i]);
  }
  return [...new Set(out)].filter((c) => !c.toLowerCase().includes(name.toLowerCase()));
}

const riddles: Riddle[] = [];
const rand = rng(1234);
for (let t = 0; t < N; t++) {
  const card = bundle.cards[t];
  if (card.kind !== 'topic') continue;
  const clues = cluesFor(t);
  if (clues.length < 4) continue;
  // Best chain of ≤2 steps where every leaf is a modifier.
  let best: { steps: [number[], number][]; q: number } | null = null;
  for (const [a, b, s1] of makers.get(t) ?? []) {
    if (isModifier(a) && isModifier(b)) {
      if (!best || best.steps.length > 1 || s1 > best.q) best = { steps: [[[a, b], t]], q: s1 };
      continue;
    }
    for (const [x, y] of [[a, b], [b, a]]) {
      if (!isModifier(x)) continue;
      for (const [c, d, s2] of makers.get(y) ?? []) {
        if (!isModifier(c) || !isModifier(d) || c === x || d === x) continue;
        const q = Math.min(s1, s2);
        if (!best || (best.steps.length === 2 && q > best.q)) best = { steps: [[[c, d], y], [[x, y], t]], q };
      }
    }
  }
  if (!best) continue;
  const leaves = new Set(best.steps.flatMap(([ins]) => ins).filter(isModifier));
  // Distractors: other modifiers, so the answer isn't just "combine everything".
  const deck = new Set(leaves);
  while (deck.size < 9) deck.add(modifiers[Math.floor(rand() * modifiers.length)]);
  const par = best.steps.length;
  riddles.push({
    id: `riddle-${ids[t]}`,
    target: ids[t],
    start: [...deck].sort(() => rand() - 0.5).map((i) => ids[i]),
    par,
    budget: par + 4,
    clues,
    solution: best.steps.map(([ins, out]) => [ins.map((i) => ids[i]), ids[out]]),
  });
}
riddles.sort(() => rand() - 0.5);
console.log(`riddles: ${riddles.length} (${riddles.filter((r) => r.par === 1).length} one-step, ${riddles.filter((r) => r.par === 2).length} two-step)`);
for (const r of riddles.slice(0, 4)) console.log(`  ${r.target}: ${r.clues.slice(0, 4).join(' | ')}  ⇒ ${r.solution.map(([i, o]) => i.join('+') + '→' + o).join(', ')}`);

const data: GameData = { rarity, themes, riddles, gauntletDecks: gauntletDecks.map((d) => d.map((i) => ids[i])) };
writeFileSync('public/data/game.json', JSON.stringify(data));
console.log(`Wrote game.json: ${themes.length} themes, ${riddles.length} riddles.`);
