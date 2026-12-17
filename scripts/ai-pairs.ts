// Fills the pair table with a cheap Gemini model, two independent votes per pair.
// Only pairs the rules don't decide are judged: ingredient + ingredient, topic + noun ingredient,
// and topic + topic from different sets (operators, adjective edits and same-set pairs are rules).
//   both votes pick the same existing card  → recipe
//   both say "none"                         → block the current (non-recipe) result
//   both propose the same new name          → proposal for the new-card gate
//   disagreement                            → leave it to the engine
// Writes data/ai-pairs.json. Every call is cached, so it's resumable and reruns are free.
//   npm run ai:pairs -- --limit 300     (trial)
//   npm run ai:pairs                    (everything)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { loadCombiner } from './load';
import { generateJson, pool, usage, usageLine, MODEL } from './ai/gemini';
import type { Card } from '../src/engine/types';

const arg = (name: string, def: number) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? Number(process.argv[i + 1]) : def;
};
const LIMIT = arg('--limit', Infinity);
const BATCH = arg('--batch', 40);
const CONCURRENCY = arg('--concurrency', 12);
const SHORTLIST = 12;

const { bundle, combiner, forge } = loadCombiner();
const cards = bundle.cards;
const role = (c: Card) =>
  c.category === 'operator' ? 'operator' : ['color', 'trait', 'element'].includes(c.category) ? 'adjective' : c.kind === 'topic' ? 'topic' : 'noun';

// ───────────── which pairs ─────────────

const pairs: [Card, Card][] = [];
for (let i = 0; i < cards.length; i++) {
  for (let j = i + 1; j < cards.length; j++) {
    const a = cards[i];
    const b = cards[j];
    const ra = role(a);
    const rb = role(b);
    if (ra === 'operator' || rb === 'operator') continue;
    if ((ra === 'adjective' && rb === 'topic') || (rb === 'adjective' && ra === 'topic')) continue;
    if (ra === 'topic' && rb === 'topic' && a.category === b.category) continue;
    if (combiner.overrideFor([a.id, b.id])) continue; // hand-written / reviewed already
    pairs.push([a, b]);
  }
}
// Deterministic shuffle so a --limit trial is a fair sample.
const order = pairs.map((p, i) => [((i * 2654435761) >>> 0) % 1_000_003, p] as const).sort((x, y) => x[0] - y[0]).map(([, p]) => p);
const todo = order.slice(0, LIMIT);
console.log(`${pairs.length} pairs need judging; running ${todo.length} × 2 votes with ${MODEL} (batches of ${BATCH})`);

// ───────────── shortlist per pair ─────────────

function shortlist(a: Card, b: Card): string[] {
  const out = new Set<string>();
  const cur = forge.combine([a.id, b.id]);
  if (cur.kind === 'result') out.add(combiner.card(cur.id).name);
  const r = combiner.rank([a.id, b.id], false);
  if (r && 'list' in r) for (const x of r.list.slice(0, SHORTLIST)) out.add(combiner.card(x.id).name);
  return [...out].slice(0, SHORTLIST + 1);
}

// ───────────── prompting ─────────────

const schema = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      i: { type: 'INTEGER' },
      result: { type: 'STRING', description: 'a candidate name, a new well-known name, or "none"' },
      confidence: { type: 'INTEGER', description: '1 = guess, 2 = sensible, 3 = obvious' },
    },
    required: ['i', 'result', 'confidence'],
  },
};

type Job = { a: Card; b: Card; cands: string[] };
const RULES = `You design recipes for a card-combining game (like Little Alchemy). Pairs below are mostly RANDOM, so most have NO good answer.
For each pair: would most players immediately see what A + B makes?
- If yes and a candidate fits, give that candidate. If yes but no candidate fits, give a short, widely known name (it may become a new card), e.g. Ghost + Ship → "Flying Dutchman", Ice + Cream → "Ice Cream".
- Otherwise answer "none". Expect "none" for most pairs (often 70–90%). A candidate being listed does NOT mean it fits — candidates are just nearby words.
- Never return A or B. Never connect things through a third idea ("Shark + Desert → Las Vegas" is a stretch → none; "Thunderbolt + The Lion King → Pikachu" → none).
- confidence: 3 = most players would guess it, 2 = clearly sensible once seen, 1 = weak (only use with "none" or new names you're unsure of).`;

const prompt = (jobs: Job[], vote: number) => {
  const lines = jobs.map((j, i) => {
    // vote 2 sees candidates in reverse order, so position bias can't make the votes agree
    const cands = vote === 1 ? j.cands : [...j.cands].reverse();
    return `${i}. ${j.a.name} + ${j.b.name} | candidates: ${cands.join(', ')}`;
  });
  return [RULES, '', ...lines].join('\n');
};

type Vote = { i: number; result: string; confidence: number };

const jobs: Job[] = todo.map(([a, b]) => ({ a, b, cands: shortlist(a, b) }));
const batches: Job[][] = [];
for (let i = 0; i < jobs.length; i += BATCH) batches.push(jobs.slice(i, i + BATCH));

let done = 0;
const t0 = Date.now();
const runVote = (vote: number) =>
  pool(batches, CONCURRENCY, async (batch) => {
    const res = await generateJson<Vote[]>(prompt(batch, vote), schema, { temperature: vote === 1 ? 0.2 : 0.7, tag: `pairs2-v${vote}` }).catch((e) => {
      console.warn(`  batch failed: ${(e as Error).message.slice(0, 120)}`);
      return [] as Vote[];
    });
    done++;
    if (done % 20 === 0) console.log(`  ${done}/${batches.length * 2} calls · ${((Date.now() - t0) / 1000).toFixed(0)}s · ${usageLine()}`);
    return res;
  });

const [v1, v2] = await Promise.all([runVote(1), runVote(2)]);

// ───────────── tally ─────────────

const norm = (s: string) => s.trim().toLowerCase().replace(/^the /, '');
const byLower = new Map(cards.map((c) => [norm(c.name), c.id]));
const OUT = 'data/ai-pairs.json';
const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { recipes: [], blocked: [], proposals: {} };
const recipes = new Map<string, string[]>(prev.recipes.map((r: string[]) => [r.slice(0, 2).sort().join('+'), r]));
const blocked = new Map<string, string[]>(prev.blocked.map((b: string[]) => [[...b].sort().join('+'), b]));
const proposals: Record<string, { pairs: string[][]; confidence: number }> = prev.proposals ?? {};
const stats = { agreeCard: 0, agreeNone: 0, agreeNew: 0, disagree: 0, lowConfidence: 0, missing: 0, blockedNow: 0 };

batches.forEach((batch, bi) => {
  const m1 = new Map((v1[bi] ?? []).map((v) => [v.i, v]));
  const m2 = new Map((v2[bi] ?? []).map((v) => [v.i, v]));
  batch.forEach((job, i) => {
    const x = m1.get(i);
    const y = m2.get(i);
    const key = [job.a.id, job.b.id].sort().join('+');
    if (!x || !y) return void stats.missing++;
    if (norm(x.result) !== norm(y.result)) return void stats.disagree++;
    const name = norm(x.result);
    if (name === 'none') {
      stats.agreeNone++;
      const cur = forge.combine([job.a.id, job.b.id]);
      if (cur.kind === 'result' && cur.via !== 'recipe' && cur.via !== 'edit' && Math.min(x.confidence, y.confidence) >= 2) {
        blocked.set(key, [job.a.id, job.b.id]);
        stats.blockedNow++;
      }
      return;
    }
    const id = byLower.get(name);
    if (id) {
      if (id === job.a.id || id === job.b.id) return void stats.disagree++;
      if (Math.min(x.confidence, y.confidence) < 2) return void stats.lowConfidence++;
      stats.agreeCard++;
      recipes.set(key, [job.a.id, job.b.id, id]);
      blocked.delete(key);
      return;
    }
    if (Math.min(x.confidence, y.confidence) < 2) return void stats.lowConfidence++;
    stats.agreeNew++;
    const label = x.result.trim();
    const p = (proposals[label] ??= { pairs: [], confidence: 0 });
    if (!p.pairs.some((q) => q.join('+') === key)) p.pairs.push([job.a.id, job.b.id]);
    p.confidence = Math.max(p.confidence, Math.min(x.confidence, y.confidence));
  });
});

writeFileSync(OUT, JSON.stringify({ recipes: [...recipes.values()], blocked: [...blocked.values()], proposals }, null, 1));
console.log('Votes:', stats);
console.log(`Wrote ${OUT}: ${recipes.size} recipes, ${blocked.size} blocked, ${Object.keys(proposals).length} proposed new cards. ${usageLine()}`);
void usage;
