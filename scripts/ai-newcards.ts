// New-card gate: turns agreed proposals from data/ai-pairs.json into real cards.
//  1. keep proposals both votes agreed on with confidence ≥ 2 that aren't cards yet
//  2. require a Wikidata entity with that exact label/alias (filters out invented names)
//  3. a Gemini call writes the card: category, description in our style, and an icon chosen
//     from a shortlist of real game-icons names
// Appends to data/generated-cards.json (merged into data/cards.ts). The proposing pairs become
// recipes at build time. Run icons/wiki/kg/vectors/game afterwards (npm run data:new).
//   npm run ai:newcards [-- --max 150]
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { CATEGORIES, type GeneratedCard } from '../data/cards';
import { slug } from '../src/engine/slug';
import { generateJson, pool, usageLine } from './ai/gemini';

const MAX = Number(process.argv[process.argv.indexOf('--max') + 1]) || 150;
const UA = 'ConceptForge/0.1 (hobby word game; build-time data script)';
const OUT = 'data/generated-cards.json';

const norm = (s: string) => s.trim().toLowerCase().replace(/^the /, '');
const existing = new Set(CATEGORIES.flatMap((c) => c.cards.map(([n]) => norm(n))));
const ai = JSON.parse(readFileSync('data/ai-pairs.json', 'utf8')) as { proposals: Record<string, { pairs: string[][]; confidence: number }> };
const generated: GeneratedCard[] = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : [];
const nameOf = new Map(CATEGORIES.flatMap((c) => c.cards.map(([n]) => [slug(n), n] as const)));

// Merge proposals that differ only by case/"the", rank by how many pairs propose them.
const merged = new Map<string, { name: string; pairs: string[][]; confidence: number }>();
for (const [name, p] of Object.entries(ai.proposals)) {
  if (p.confidence < 2 || existing.has(norm(name))) continue;
  const m = merged.get(norm(name)) ?? { name, pairs: [], confidence: 0 };
  m.pairs.push(...p.pairs);
  m.confidence = Math.max(m.confidence, p.confidence);
  merged.set(norm(name), m);
}
const candidates = [...merged.values()].sort((a, b) => b.pairs.length - a.pairs.length || b.confidence - a.confidence).slice(0, MAX * 2);
console.log(`${merged.size} agreed proposals; checking up to ${candidates.length} against Wikidata…`);

// ── Wikidata gate ──
async function wikidata(name: string): Promise<{ id: string; description: string } | null> {
  const url = `https://www.wikidata.org/w/api.php?${new URLSearchParams({ action: 'wbsearchentities', search: name, language: 'en', limit: '5', format: 'json', type: 'item' })}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.ok) {
      const json = await res.json();
      const hit = (json.search ?? []).find((s: any) => norm(s.match?.text ?? s.label ?? '') === norm(name));
      return hit ? { id: hit.id, description: hit.description ?? '' } : null;
    }
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
  }
  return null;
}
const passed: { name: string; pairs: string[][]; wd: { id: string; description: string } }[] = [];
for (const c of candidates) {
  if (passed.length >= MAX) break;
  const wd = await wikidata(c.name);
  if (wd) passed.push({ ...c, wd });
  await new Promise((r) => setTimeout(r, 120));
}
console.log(`  ${passed.length} passed the Wikidata check`);

// ── icon shortlist ──
const require = createRequire(import.meta.url);
const iconNames = Object.keys(JSON.parse(readFileSync(require.resolve('@iconify-json/game-icons/icons.json'), 'utf8')).icons);
function iconShortlist(text: string) {
  const words = text.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2);
  const scored = iconNames.map((n) => [n, n.split('-').filter((t) => words.includes(t)).length] as const).filter(([, s]) => s > 0);
  return scored.sort((a, b) => b[1] - a[1] || a[0].length - b[0].length).slice(0, 30).map(([n]) => n);
}

// ── card writing ──
const CATS = CATEGORIES.filter((c) => c.id !== 'operator' && c.id !== 'number').map((c) => `${c.id} (${c.label})`);
const schema = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      name: { type: 'STRING' },
      category: { type: 'STRING', enum: CATEGORIES.filter((c) => c.id !== 'operator' && c.id !== 'number').map((c) => c.id) },
      emoji: { type: 'STRING' },
      desc: { type: 'STRING', description: '6–14 words, lowercase start, mentions the ideas it sits between' },
      icon: { type: 'STRING', description: 'one name from this card\'s icon list, or "" if none fit' },
    },
    required: ['name', 'category', 'emoji', 'desc', 'icon'],
  },
};
const batches: (typeof passed)[] = [];
for (let i = 0; i < passed.length; i += 15) batches.push(passed.slice(i, i + 15));
const written = await pool(batches, 6, (batch) =>
  generateJson<{ name: string; category: string; emoji: string; desc: string; icon: string }[]>(
    `Write cards for a combining game. Categories: ${CATS.join(', ')}.
Description style examples: "mustard, yellow tangy condiment like ketchup, for hot dogs"; "the Flying Dutchman, legendary ghost ship doomed to sail forever".
For each card pick the best category, a fitting emoji, a description, and the best icon from its list (exact name) or "".

${batch
  .map((p) => `${p.name} — Wikidata: ${p.wd.description || 'n/a'} — made from: ${p.pairs.map((q) => q.map((id) => nameOf.get(id)).join(' + ')).join('; ')} — icons: ${iconShortlist(`${p.name} ${p.wd.description}`).join(', ') || 'none'}`)
  .join('\n')}`,
    schema,
    { tag: 'newcards-v1' },
  ),
);

let added = 0;
const known = new Set([...existing, ...generated.map((g) => norm(g.name))]);
written.flat().forEach((w) => {
  const src = passed.find((p) => norm(p.name) === norm(w?.name ?? ''));
  if (!src || known.has(norm(src.name))) return;
  known.add(norm(src.name));
  generated.push({ name: src.name, category: w.category, emoji: w.emoji, desc: w.desc, icon: iconNames.includes(w.icon) ? w.icon : undefined, wikidata: src.wd.id });
  added++;
});
writeFileSync(OUT, JSON.stringify(generated, null, 1));
console.log(`Added ${added} cards → ${OUT} (${generated.length} total). ${usageLine()}`);
