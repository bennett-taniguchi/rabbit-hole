import type { Combiner } from './combine';
import type { Reason } from './logic';
import type { Card } from './types';

/** Per-card attributes (public/data/attributes.json), ids already resolved to cards. */
export interface CardAttrs {
  set: string | null;
  colors: string[];
  size: 'tiny' | 'small' | 'medium' | 'large' | 'giant';
  alignment: 'good' | 'evil' | 'neutral';
  traits: string[];
  elements: string[];
  parts: string[];
  opposite: string | null;
  evolvesTo: string | null;
  evolvesFrom: string | null;
  young: string | null;
  evilVersion: string | null;
  goodVersion: string | null;
}

export interface EditResult {
  ids: string[];
  reasons: Reason[];
}

const SIZES = ['tiny', 'small', 'medium', 'large', 'giant'];
/** Umbrella cards ("Fruit", "Pet") are never the answer to "X, but yellow" — a specific card is. */
const GENERIC = new Set(['fruit', 'pet', 'superhero', 'plate', 'jar', 'box', 'table', 'house', 'supermarket', 'fast-food-restaurant', 'park', 'refrigerator', 'video-game']);
const OPERATORS: Record<string, keyof CardAttrs | 'parts'> = { strip: 'parts', opposite: 'opposite', evolve: 'evolvesTo', young: 'young', good: 'goodVersion' };

/**
 * Rule-based transformations:
 *  - operator + card: Strip → its parts (up to two cards), Opposite, Evolve, Young, Good
 *  - adjective + topic card: the closest card of the same set (or same kind) that has
 *    that color / element / trait / size, and that the original lacks ("Mario, but green")
 * Returns null when the rule doesn't apply (other engines get a turn), or
 * `{ ids: [] }` when it applies but produces nothing (a fizzle).
 */
export class EditEngine {
  constructor(
    private readonly vectors: Combiner,
    private readonly attrs: Record<string, CardAttrs>,
  ) {}

  private card(id: string): Card {
    return this.vectors.card(id);
  }

  combine(ids: string[]): EditResult | null {
    if (ids.length !== 2) return null;
    const [a, b] = ids.map((id) => this.card(id));
    const op = [a, b].find((c) => c.category === 'operator');
    if (op) {
      const target = op === a ? b : a;
      if (target.category === 'operator') return { ids: [], reasons: [] };
      return this.operate(op.id, target);
    }
    const adj = [a, b].find((c) => this.isAdjective(c));
    const noun = adj === a ? b : a;
    if (!adj || noun.kind !== 'topic' || this.isAdjective(noun)) return null;
    return this.edit(noun, adj);
  }

  private isAdjective(c: Card) {
    return c.category === 'color' || c.category === 'trait' || c.category === 'element';
  }

  private operate(op: string, target: Card): EditResult {
    const at = this.attrs[target.id];
    const field = OPERATORS[op];
    if (!at || !field) return { ids: [], reasons: [] };
    if (op === 'strip') {
      const parts = at.parts.filter((p) => p !== target.id).slice(0, 2);
      if (!parts.length) return { ids: [], reasons: [] };
      return { ids: parts, reasons: [{ input: target.id, text: `${target.name} is made of ${parts.map((p) => this.card(p).name).join(' and ')}` }] };
    }
    const out = at[field] as string | null;
    if (!out || out === target.id) return { ids: [], reasons: [] };
    const verb = { opposite: 'is the opposite of', evolve: 'evolves from', young: 'is the young version of', good: 'is the heroic counterpart of' }[op] ?? 'comes from';
    return { ids: [out], reasons: [{ input: target.id, text: `${this.card(out).name} ${verb} ${target.name}` }] };
  }

  /** Does card attributes `at` have the quality the adjective card stands for? */
  private has(at: CardAttrs, adj: Card): boolean {
    if (adj.category === 'color') return at.colors.includes(adj.id);
    if (adj.category === 'element') return at.elements.includes(adj.id);
    if (adj.id === 'tiny') return at.size === 'tiny' || at.size === 'small';
    if (adj.id === 'giant') return at.size === 'giant' || at.size === 'large';
    if (adj.id === 'evil') return at.alignment === 'evil';
    return at.traits.includes(adj.id);
  }

  private edit(noun: Card, adj: Card): EditResult | null {
    const at = this.attrs[noun.id];
    if (!at) return null;
    // Evil: a known evil counterpart wins.
    if (adj.id === 'evil' && at.evilVersion) {
      return { ids: [at.evilVersion], reasons: [{ input: noun.id, text: `${this.card(at.evilVersion).name} is the evil counterpart of ${noun.name}` }] };
    }
    if (this.has(at, adj)) return null; // already has it — let other rules try
    const sameGroup = (c: Card, ca: CardAttrs) => (at.set ? ca.set === at.set : !ca.set && c.category === noun.category);
    let best: { id: string; score: number } | null = null;
    for (const c of this.vectors.cards) {
      if (c.id === noun.id || !c.canResult || GENERIC.has(c.id)) continue;
      const ca = this.attrs[c.id];
      if (!ca || !sameGroup(c, ca) || !this.has(ca, adj)) continue;
      // Closest in everything except the dimension being edited.
      let score = this.vectors.similarity(noun.id, c.id);
      if (adj.category !== 'color') score += 0.15 * overlap(at.colors, ca.colors);
      if (adj.category !== 'element') score += 0.15 * overlap(at.elements, ca.elements);
      if (adj.id !== 'tiny' && adj.id !== 'giant') score += 0.1 * (1 - Math.abs(SIZES.indexOf(at.size) - SIZES.indexOf(ca.size)) / 4);
      if (adj.id !== 'evil' && ca.alignment === at.alignment) score += 0.05;
      if (!best || score > best.score) best = { id: c.id, score };
    }
    if (!best) return null;
    const group = at.set ?? `${noun.category}`;
    return { ids: [best.id], reasons: [{ input: noun.id, text: `${noun.name}, but ${adj.name.toLowerCase()} — ${this.card(best.id).name} (${group})` }] };
  }
}

function overlap(a: string[], b: string[]) {
  if (!a.length || !b.length) return 0;
  return a.filter((x) => b.includes(x)).length / Math.max(a.length, b.length);
}
