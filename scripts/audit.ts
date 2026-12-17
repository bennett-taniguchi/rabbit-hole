// Finds the combinations most worth a second opinion and writes compact review
// batches to .cache/review/ for cheap model reviewers (see README "Review loop"):
//  - result:    pairs inside real starting decks whose result isn't a recipe (is it sensible?)
//  - fizzle:    pairs inside starting decks that make nothing (is there an obvious result?)
//  - uncovered: cards no confident pair can make (propose recipes)
//   npm run audit [-- --batches 4]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { loadCombiner } from './load';
import type { GameData } from '../src/engine/types';

const BATCHES = Number(process.argv[process.argv.indexOf('--batches') + 1]) || 4;
const MAX = { result: 260, fizzle: 220 };

const { bundle, forge } = loadCombiner();
const game: GameData = JSON.parse(readFileSync('public/data/game.json', 'utf8'));
const name = new Map(bundle.cards.map((c) => [c.id, c.name]));
const N = bundle.cards.length;
const ids = bundle.cards.map((c) => c.id);

type Item =
  | { type: 'result'; id: string; inputs: string[]; output: string; why: string }
  | { type: 'fizzle'; id: string; inputs: string[] }
  | { type: 'uncovered'; id: string; card: string; desc: string };

// Pairs players will actually try: everything inside each starting deck.
const decks = [...game.themes.map((t) => t.start), ...game.gauntletDecks, ...game.riddles.slice(0, 40).map((r) => r.start)];
const seen = new Set<string>();
const results: Item[] = [];
const fizzles: Item[] = [];
for (const deck of decks) {
  for (let i = 0; i < deck.length; i++) {
    for (let j = i + 1; j < deck.length; j++) {
      const key = [deck[i], deck[j]].sort().join('+');
      if (seen.has(key)) continue;
      seen.add(key);
      const inputs = [name.get(deck[i])!, name.get(deck[j])!];
      const r = forge.combine([deck[i], deck[j]]);
      if (r.kind === 'fizzle') fizzles.push({ type: 'fizzle', id: key, inputs });
      else if (r.via !== 'recipe') results.push({ type: 'result', id: key, inputs, output: name.get(r.id)!, why: r.reasons.map((x) => x.text).join('; ') });
    }
  }
}

// Cards nothing confident can make (and that aren't starting cards anywhere).
console.log('Scanning all pairs for uncovered cards…');
const made = new Set<string>();
for (let a = 0; a < N; a++) {
  for (let b = a + 1; b < N; b++) {
    const r = forge.combine([ids[a], ids[b]]);
    if (r.kind === 'result' && (r.via !== 'vector' || r.score > 0.6)) made.add(r.id);
  }
}
for (const o of bundle.overrides) made.add(o[o.length - 1]);
const uncovered: Item[] = bundle.cards
  .filter((c) => c.canResult && c.kind === 'topic' && !made.has(c.id))
  .map((c) => ({ type: 'uncovered', id: c.id, card: c.name, desc: c.desc }));

// Shuffle deterministically so batches mix types, then cap.
const shuffle = <T,>(xs: T[]) => xs.map((x, i) => [((i * 2654435761) >>> 0) % 1000, x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
const items = [...shuffle(results).slice(0, MAX.result), ...shuffle(fizzles).slice(0, MAX.fizzle), ...uncovered];

mkdirSync('.cache/review', { recursive: true });
writeFileSync('.cache/review/cards.txt', bundle.cards.map((c) => `${c.name} | ${c.category}`).join('\n'));
const per = Math.ceil(items.length / BATCHES);
for (let b = 0; b < BATCHES; b++) {
  const batch = shuffle(items).filter((_, i) => i % BATCHES === b);
  writeFileSync(`.cache/review/batch-${b + 1}.json`, JSON.stringify(batch, null, 0).replace(/},{/g, '},\n{'));
}
console.log(`Review items: ${results.length} results (${Math.min(results.length, MAX.result)} kept), ${fizzles.length} fizzles (${Math.min(fizzles.length, MAX.fizzle)} kept), ${uncovered.length} uncovered → ${BATCHES} batches of ~${per}`);
