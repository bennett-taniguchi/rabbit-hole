// Generates structured attributes for every card with a cheap Gemini model.
// These drive the rule mechanics:
//   attribute edits  — noun + adjective keeps the noun's set and changes one trait (Mario + Green → Luigi)
//   operators        — Strip (parts), Opposite, Evolve, Young, Evil/Good versions
// Writes data/attributes.json and data/proposals.json (referenced names that aren't cards yet,
// counted, for the new-card gate). Responses are cached, so rerunning is free.
//   npm run ai:attributes
import { writeFileSync } from 'node:fs';
import { CATEGORIES } from '../data/cards';
import { slug } from '../src/engine/slug';
import { generateJson, pool, usageLine, MODEL } from './ai/gemini';

const BATCH = 25;
const cards = CATEGORIES.flatMap((cat) => cat.cards.map(([name, , desc]) => ({ id: slug(name), name, desc, cat: cat.label })));
const names = cards.map((c) => c.name);
const byLower = new Map(cards.map((c) => [c.name.toLowerCase(), c.id]));
const COLORS = CATEGORIES.find((c) => c.id === 'color')!.cards.map(([n]) => n);
const TRAITS = CATEGORIES.find((c) => c.id === 'trait')!.cards.map(([n]) => n);
const ELEMENTS = CATEGORIES.find((c) => c.id === 'element')!.cards.map(([n]) => n);
const SIZES = ['tiny', 'small', 'medium', 'large', 'giant'];

const ref = { type: 'STRING', nullable: true };
const schema = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      name: { type: 'STRING' },
      set: { ...ref, description: 'franchise / universe it belongs to, e.g. "Pokémon", "Mario", "Star Wars"; null for generic things' },
      colors: { type: 'ARRAY', items: { type: 'STRING', enum: COLORS } },
      size: { type: 'STRING', enum: SIZES },
      alignment: { type: 'STRING', enum: ['good', 'evil', 'neutral'] },
      traits: { type: 'ARRAY', items: { type: 'STRING', enum: TRAITS } },
      elements: { type: 'ARRAY', items: { type: 'STRING', enum: ELEMENTS } },
      parts: { type: 'ARRAY', items: { type: 'STRING' }, description: '1-3 things it is made of or splits into, simplest first' },
      opposite: ref,
      evolvesTo: ref,
      evolvesFrom: ref,
      young: { ...ref, description: 'baby / young / smaller version' },
      evilVersion: ref,
      goodVersion: ref,
    },
    required: ['name', 'set', 'colors', 'size', 'alignment', 'traits', 'elements', 'parts', 'opposite', 'evolvesTo', 'evolvesFrom', 'young', 'evilVersion', 'goodVersion'],
  },
};

const prompt = (batch: typeof cards) => `You label cards for a combining game. For each card, give well-known, uncontroversial facts.
For parts/opposite/evolvesTo/evolvesFrom/young/evilVersion/goodVersion: use an EXACT name from the card list when one fits;
otherwise a short, widely known name (it may become a new card); null when nothing clearly fits. Don't stretch.
Examples: Iron Man parts ["Human","Metal"]; Hamburger parts ["Bread","Steak"]; Fire opposite "Ice"; Charmander evolvesTo "Charmeleon";
Mario evilVersion "Wario"; Yoda young "Grogu". Use null unless there is a clear, well-known counterpart.

Card list: ${names.join(', ')}

Cards to label (name — category — description):
${batch.map((c) => `${c.name} — ${c.cat} — ${c.desc}`).join('\n')}`;

type Attr = {
  name: string; set: string | null; colors: string[]; size: string; alignment: string; traits: string[]; elements: string[];
  parts: string[]; opposite: string | null; evolvesTo: string | null; evolvesFrom: string | null; young: string | null;
  evilVersion: string | null; goodVersion: string | null;
};

const batches: (typeof cards)[] = [];
for (let i = 0; i < cards.length; i += BATCH) batches.push(cards.slice(i, i + BATCH));
console.log(`Labeling ${cards.length} cards in ${batches.length} calls with ${MODEL}…`);
const results = await pool(batches, 4, (b) => generateJson<Attr[]>(prompt(b), schema));

const out: Record<string, Omit<Attr, 'name'>> = {};
const proposals = new Map<string, { count: number; from: string[] }>();
const REF_FIELDS = ['opposite', 'evolvesTo', 'evolvesFrom', 'young', 'evilVersion', 'goodVersion'] as const;
const resolve = (name: string | null, from: string) => {
  if (!name) return null;
  const id = byLower.get(name.trim().toLowerCase());
  if (id) return id;
  const key = name.trim();
  const p = proposals.get(key) ?? { count: 0, from: [] };
  p.count++;
  p.from.push(from);
  proposals.set(key, p);
  return `new:${key}`;
};
results.forEach((list, bi) => {
  for (const a of list ?? []) {
    const card = batches[bi].find((c) => c.name.toLowerCase() === a.name?.toLowerCase());
    if (!card) continue;
    const { name: _n, ...rest } = a;
    const fixed: any = { ...rest, parts: (a.parts ?? []).slice(0, 3).map((p) => resolve(p, card.id)).filter(Boolean) };
    for (const f of REF_FIELDS) fixed[f] = resolve(a[f], card.id);
    out[card.id] = fixed;
  }
});

writeFileSync('data/attributes.json', JSON.stringify(out, null, 1));
writeFileSync('data/proposals.json', JSON.stringify(Object.fromEntries([...proposals].sort((a, b) => b[1].count - a[1].count)), null, 1));
const missing = cards.filter((c) => !out[c.id]).map((c) => c.name);
console.log(`Wrote data/attributes.json (${Object.keys(out).length}/${cards.length} cards), ${proposals.size} proposed new names. ${usageLine()}`);
if (missing.length) console.log(`  missing: ${missing.join(', ')}`);
