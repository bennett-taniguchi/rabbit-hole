// Lists ConceptNet concepts that aren't cards but connect many cards — the best
// candidates for new cards (they open up combinations between existing ones).
//   npx tsx scripts/bridges.ts [limit]
import { readFileSync, writeFileSync } from 'node:fs';
import { CATEGORIES } from '../data/cards';
import { slug } from '../src/engine/slug';

const LIMIT = Number(process.argv[2]) || 60;
const cn: [string, string, string, number][] = JSON.parse(readFileSync('.cache/kg/conceptnet-filtered.json', 'utf8'));
const cardTerms = new Set(CATEGORIES.flatMap((c) => c.cards.map(([n]) => n.toLowerCase().replace(/[^a-z0-9]+/g, '_'))));
const cardName = new Map(CATEGORIES.flatMap((c) => c.cards.map(([n]) => [n.toLowerCase().replace(/[^a-z0-9]+/g, '_'), n] as const)));
const STRONG = new Set(['IsA', 'PartOf', 'HasA', 'MadeOf', 'UsedFor', 'AtLocation', 'CapableOf', 'HasProperty', 'CreatedBy']);
const links = new Map<string, Set<string>>();
for (const [s, rel, e] of cn) {
  if (!STRONG.has(rel)) continue;
  for (const [term, other] of [[s, e], [e, s]]) {
    if (cardTerms.has(term) || !cardTerms.has(other) || term.length < 3 || /\d/.test(term)) continue;
    if (!links.has(term)) links.set(term, new Set());
    links.get(term)!.add(cardName.get(other)!);
  }
}
const ranked = [...links].filter(([t]) => !cardTerms.has(t.replace(/s$/, ''))).sort((a, b) => b[1].size - a[1].size).slice(0, LIMIT);
const lines = ranked.map(([t, s]) => `${t.replace(/_/g, ' ')} (${s.size}): ${[...s].slice(0, 12).join(', ')}`);
writeFileSync('.cache/review/bridges.txt', lines.join('\n'));
console.log(lines.slice(0, 40).join('\n'));
void slug;
