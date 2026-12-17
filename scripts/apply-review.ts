// Validates reviewer answers (.cache/review/out-N.json) and merges them into
// data/reviewed.json:
//   recipes: [...inputs, result]  — new combinations (bad results replaced, obvious fizzles filled, uncovered cards)
//   blocked: [a, b]               — nonsense results that should fizzle instead
// Hand-written data/overrides.ts always wins over these. Re-running merges, never duplicates.
//   npm run apply-review
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CATEGORIES } from '../data/cards';
import { slug } from '../src/engine/slug';

const DIR = '.cache/review';
const OUT = 'data/reviewed.json';

const byLower = new Map<string, string>();
for (const cat of CATEGORIES) for (const [name] of cat.cards) byLower.set(name.toLowerCase(), slug(name));
const toId = (name: unknown) => (typeof name === 'string' ? byLower.get(name.trim().toLowerCase()) : undefined);

interface Reviewed {
  recipes: string[][];
  blocked: string[][];
}
const prev: Reviewed = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { recipes: [], blocked: [] };
const recipes = new Map(prev.recipes.map((r) => [[...r.slice(0, -1)].sort().join('+'), r]));
const blocked = new Map(prev.blocked.map((b) => [[...b].sort().join('+'), b]));

const stats = { good: 0, ok: 0, bad: 0, replaced: 0, blocked: 0, fizzleFilled: 0, uncoveredRecipes: 0, rejected: 0, missing: 0 };
const rejectNote: string[] = [];

const addRecipe = (inputs: string[], result: string) => {
  const key = [...inputs].sort().join('+');
  if (inputs.includes(result) || new Set(inputs).size !== inputs.length || inputs.length < 2 || inputs.length > 4) return false;
  recipes.set(key, [...inputs, result]);
  blocked.delete(key);
  return true;
};

for (const f of readdirSync(DIR).filter((f) => /^batch-\d+\.json$/.test(f))) {
  const n = f.match(/\d+/)![0];
  const outPath = `${DIR}/out-${n}.json`;
  if (!existsSync(outPath)) {
    console.warn(`  no ${outPath} yet`);
    continue;
  }
  const items: any[] = JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8'));
  let answers: any[];
  try {
    answers = JSON.parse(readFileSync(outPath, 'utf8').replace(/^[^[]*/, '').replace(/[^\]]*$/, ''));
  } catch (e) {
    console.warn(`  ${outPath}: not valid JSON (${(e as Error).message})`);
    continue;
  }
  const answerById = new Map(answers.map((a) => [a?.id, a]));
  for (const item of items) {
    const a = answerById.get(item.id);
    if (!a) {
      stats.missing++;
      continue;
    }
    if (item.type === 'result') {
      const inputs = item.id.split('+');
      if (a.verdict === 'good') stats.good++;
      else if (a.verdict === 'ok') stats.ok++;
      else if (a.verdict === 'bad') {
        stats.bad++;
        const better = toId(a.better);
        if (better && better !== slug(item.output) && addRecipe(inputs, better)) stats.replaced++;
        else if (a.better && !better) {
          stats.rejected++;
          rejectNote.push(`unknown card "${a.better}"`);
        } else {
          blocked.set(item.id, inputs);
          stats.blocked++;
        }
      }
    } else if (item.type === 'fizzle') {
      if (a.result == null) continue;
      const r = toId(a.result);
      if (r && addRecipe(item.id.split('+'), r)) stats.fizzleFilled++;
      else {
        stats.rejected++;
        rejectNote.push(`fizzle ${item.id}: "${a.result}"`);
      }
    } else if (item.type === 'uncovered') {
      for (const rec of Array.isArray(a.recipes) ? a.recipes : []) {
        const ins = Array.isArray(rec) ? rec.map(toId) : [];
        if (ins.length && ins.every(Boolean) && addRecipe(ins as string[], item.id)) stats.uncoveredRecipes++;
        else {
          stats.rejected++;
          rejectNote.push(`recipe for ${item.id}: ${JSON.stringify(rec)}`);
        }
      }
    }
  }
}

// A concrete recipe from any reviewer beats a "this result is bad" block on the same pair.
for (const key of recipes.keys()) blocked.delete(key);
const out: Reviewed = { recipes: [...recipes.values()], blocked: [...blocked.values()] };
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log('Review:', stats);
if (rejectNote.length) console.log(`  rejected (first 10): ${rejectNote.slice(0, 10).join(' | ')}`);
console.log(`Wrote ${OUT}: ${out.recipes.length} recipes, ${out.blocked.length} blocked pairs.`);
