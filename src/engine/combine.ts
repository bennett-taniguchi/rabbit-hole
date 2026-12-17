import type { Card, CardBundle, CombineResult } from './types';

export const MAX_INPUTS = 2;

/** Tunables for vector scoring; scripts/eval.ts sweeps these against the overrides. */
export const SCORING = {
  /** weight on similarity to the blended centroid vs. the weakest input link */
  centroidWeight: 0.55,
  /** bonus when the candidate shares a category with a topic input */
  categoryBonus: 0.04,
  /** penalty when the candidate is a sibling of a modifier input (Red + Fire → Blue) */
  siblingPenalty: 0.08,
  /** bonus scaled by the fraction of inputs whose Wikipedia article links with the candidate */
  linkBonus: 0.06,
  /** below this score the combination fizzles */
  threshold: 0.4,
};

export const comboKey = (ids: string[]) => [...new Set(ids)].sort().join('+');

/**
 * Deterministic, order-invariant combination over a closed card set.
 * Overrides win; otherwise we pick the card closest to the inputs' centroid
 * that also relates to *every* input (so one input can't dominate), nudged by
 * the Wikipedia link graph.
 */
export class Combiner {
  readonly cards: Card[];
  readonly byId = new Map<string, number>();
  private readonly sim: Float32Array;
  private readonly overrides = new Map<string, string>();
  private readonly blocked = new Set<string>();
  private readonly n: number;
  private readonly adj: Set<number>[];
  /** down-weights hub articles (Water, Human…) that link to everything */
  private readonly hubDamp: Float32Array;

  constructor(bundle: CardBundle, vectors: Float32Array) {
    this.cards = bundle.cards;
    this.n = bundle.cards.length;
    bundle.cards.forEach((c, i) => this.byId.set(c.id, i));
    // Later entries win, so hand-written recipes (appended last) override reviewed ones.
    for (const o of bundle.overrides) this.overrides.set(comboKey(o.slice(0, -1)), o[o.length - 1]);
    for (const b of bundle.blocked ?? []) this.blocked.add(comboKey(b));

    const links = bundle.links ?? [];
    this.adj = bundle.cards.map((_, i) => new Set(links[i] ?? []));
    const degs = this.adj.map((s) => s.size);
    const avg = degs.reduce((a, b) => a + b, 0) / Math.max(1, degs.filter(Boolean).length);
    this.hubDamp = Float32Array.from(degs, (d) => (d ? Math.min(1, Math.sqrt(avg / d)) : 0));

    // Vectors are L2-normalized, so the dot product is cosine similarity.
    const { n } = this;
    const d = bundle.dim;
    this.sim = new Float32Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let j = i; j < n; j++) {
        let s = 0;
        for (let k = 0; k < d; k++) s += vectors[i * d + k] * vectors[j * d + k];
        this.sim[i * n + j] = this.sim[j * n + i] = s;
      }
    }
  }

  card(id: string): Card {
    return this.cards[this.byId.get(id)!];
  }

  similarity(a: string, b: string): number {
    return this.sim[this.byId.get(a)! * this.n + this.byId.get(b)!];
  }

  isBlocked(ids: string[]): boolean {
    return this.blocked.has(comboKey(ids));
  }

  overrideFor(ids: string[]): string | undefined {
    return this.overrides.get(comboKey(ids));
  }

  linked(a: string, b: string): boolean {
    return this.adj[this.byId.get(a)!].has(this.byId.get(b)!);
  }

  combine(ids: string[], { useOverrides = true } = {}): CombineResult {
    const ranked = this.rank(ids, useOverrides, false);
    if (!ranked) return { kind: 'fizzle', score: 0 };
    if ('override' in ranked) return { kind: 'result', id: ranked.override, via: 'override', score: 1 };
    const [best] = ranked.list;
    if (!best || best.score < SCORING.threshold) {
      return { kind: 'fizzle', nearest: best?.id, score: best?.score ?? 0 };
    }
    return { kind: 'result', id: best.id, via: 'vector', score: best.score };
  }

  /** Candidate ranking, best first. With `full = false` only the best candidate is returned. */
  rank(ids: string[], useOverrides = true, full = true): { override: string } | { list: { id: string; score: number }[] } | null {
    const uniq = [...new Set(ids)];
    if (uniq.length < 2 || uniq.length > MAX_INPUTS) return null;

    const override = useOverrides && this.overrides.get(comboKey(uniq));
    if (override) return { override };

    const { n, sim } = this;
    const idx = uniq.map((id) => this.byId.get(id)!);
    const inputCards = idx.map((i) => this.cards[i]);
    const topicCats = new Set(inputCards.filter((c) => c.kind === 'topic').map((c) => c.category));
    const modifierCats = new Set(inputCards.filter((c) => c.kind === 'modifier').map((c) => c.category));

    // |sum of input vectors| from pairwise similarities, to get cos(candidate, centroid).
    let norm2 = 0;
    for (const a of idx) for (const b of idx) norm2 += sim[a * n + b];
    const norm = Math.sqrt(norm2);

    const w = SCORING.centroidWeight;
    const list: { id: string; score: number }[] = [];
    for (let c = 0; c < n; c++) {
      const card = this.cards[c];
      if (!card.canResult || idx.includes(c)) continue;
      let sum = 0;
      let min = Infinity;
      let linkedCount = 0;
      for (const i of idx) {
        const s = sim[c * n + i];
        sum += s;
        if (s < min) min = s;
        if (this.adj[c].has(i)) linkedCount++;
      }
      let score = w * (sum / norm) + (1 - w) * min;
      if (topicCats.has(card.category)) score += SCORING.categoryBonus;
      if (modifierCats.has(card.category)) score -= SCORING.siblingPenalty;
      score += SCORING.linkBonus * this.hubDamp[c] * (linkedCount / idx.length);
      list.push({ id: card.id, score });
    }
    if (full) return { list: list.sort((a, b) => b.score - a.score) };
    let best = list[0];
    for (const x of list) if (x.score > best.score) best = x;
    return { list: best ? [best] : [] };
  }
}
