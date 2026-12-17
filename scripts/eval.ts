// Uses the hand-authored overrides as a labeled test set: how often does raw
// scoring (no overrides) rank the intended result #1 / top 5? Sweeps the
// description↔wiki blend and the scoring weights.
//   npm run eval
import { readFileSync } from 'node:fs';
import { Combiner, SCORING } from '../src/engine/combine';
import type { CardBundle } from '../src/engine/types';

const bundle: CardBundle = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const read = (p: string) => {
  const b = readFileSync(p);
  return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
};
const desc = read('.cache/vec-desc.bin');
const wiki = read('.cache/vec-wiki.bin');

function mixVectors(m: number) {
  const out = new Float32Array(desc.length);
  const d = bundle.dim;
  for (let i = 0; i < bundle.cards.length; i++) {
    let norm = 0;
    for (let k = 0; k < d; k++) {
      const v = (1 - m) * desc[i * d + k] + m * wiki[i * d + k];
      out[i * d + k] = v;
      norm += v * v;
    }
    norm = Math.sqrt(norm);
    for (let k = 0; k < d; k++) out[i * d + k] /= norm;
  }
  return out;
}

const tests = bundle.overrides.filter((o) => bundle.cards.find((c) => c.id === o[o.length - 1])?.canResult);

function evaluate(c: Combiner) {
  let top1 = 0;
  let top5 = 0;
  let rr = 0;
  for (const o of tests) {
    const r = c.rank(o.slice(0, -1), false);
    if (!r || 'override' in r) continue;
    const pos = r.list.findIndex((x) => x.id === o[o.length - 1]);
    if (pos === 0) top1++;
    if (pos >= 0 && pos < 5) top5++;
    if (pos >= 0) rr += 1 / (pos + 1);
  }
  return { top1: top1 / tests.length, top5: top5 / tests.length, mrr: rr / tests.length };
}

const fmt = (x: { top1: number; top5: number; mrr: number }) =>
  `top1 ${(x.top1 * 100).toFixed(1)}%  top5 ${(x.top5 * 100).toFixed(1)}%  mrr ${x.mrr.toFixed(3)}`;

const noLinks = { ...bundle, links: [] };
console.log(`${tests.length} labeled recipes\n`);
const results: { cfg: string; r: ReturnType<typeof evaluate>; apply: () => void }[] = [];
for (const mix of [0, 0.2, 0.3, 0.45]) {
  const vecs = mixVectors(mix);
  const base = { ...SCORING };
  for (const linkBonus of [0, 0.04, 0.08, 0.12]) {
    for (const centroidWeight of [0.45, 0.55, 0.7]) {
      Object.assign(SCORING, base, { linkBonus, centroidWeight });
      const c = new Combiner(linkBonus ? bundle : noLinks, vecs);
      const r = evaluate(c);
      const cfg = `mix ${mix.toFixed(2)}  link ${linkBonus.toFixed(2)}  centroid ${centroidWeight}`;
      results.push({ cfg, r, apply: () => {} });
      console.log(`${cfg}   ${fmt(r)}`);
    }
    Object.assign(SCORING, base);
  }
}
results.sort((a, b) => b.r.mrr - a.r.mrr);
console.log(`\nbest: ${results[0].cfg}   ${fmt(results[0].r)}`);
