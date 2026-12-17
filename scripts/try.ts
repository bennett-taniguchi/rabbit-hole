// Try combinations with the game's forge (recipes → knowledge graph → strict vectors).
//   npm run try -- "ketchup+yellow" "pikachu+squirtle" [--raw to skip recipes]
import { loadCombiner } from './load';
import { slug } from '../src/engine/slug';

const { combiner, forge } = loadCombiner({ noOverrides: process.argv.includes('--raw') });

for (const arg of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
  const ids = arg.split('+').map((s) => slug(s.trim()));
  const bad = ids.filter((id) => !combiner.byId.has(id));
  if (bad.length) {
    console.log(`${arg}: unknown ${bad.join(', ')}`);
    continue;
  }
  const label = ids.map((id) => combiner.card(id).name).join(' + ');
  const r = forge.combine(ids);
  if (r.kind === 'fizzle') console.log(`${label} → ✗ fizzle`);
  else console.log(`${label} → ${[r.id, ...(r.extra ?? [])].map((x) => combiner.card(x).name).join(' + ')}  [${r.via} ${r.score.toFixed(2)}]  ${r.reasons.map((x) => x.text).join(' · ')}`);
}
