import { Combiner } from './combine';
import { LogicEngine, type Reason } from './logic';
import type { EditEngine } from './edits';

export type ForgeVia = 'recipe' | 'edit' | 'logic' | 'vector';

export type ForgeResult =
  | { kind: 'result'; id: string; /** a second card, when a forge splits something (Strip) */ extra?: string[]; via: ForgeVia; score: number; reasons: Reason[] }
  | { kind: 'fizzle' };

export const FORGE = {
  /** step 2: knowledge-graph results (off: shared loose facts produced nonsense like Red + Line → Cookie) */
  useLogic: false,
  /** step 3: word-vector fallback */
  useVectors: true,
  /** vector results are only accepted above this score, and never as "more of the same" */
  vectorFallback: 0.6,
  /** ...and the result must be close to every input, not just one (stops Pig + Cookie → Bacon) */
  vectorMinLink: 0.5,
};

/**
 * The combination rule every mode uses:
 *  1. hand-authored recipes
 *  2. the knowledge graph, when FORGE.useLogic (every input must justify the result)
 *  3. word vectors, only when confident, close to every input, a noun, and not just another card
 *     from the inputs' own set
 */
export class Forge {
  private memo = new Map<string, ForgeResult>();

  constructor(
    readonly vectors: Combiner,
    readonly logic: LogicEngine | null,
    readonly edits: EditEngine | null = null,
  ) {}

  combine(ids: string[]): ForgeResult {
    const uniq = [...new Set(ids)].sort();
    if (uniq.length < 2) return { kind: 'fizzle' };
    const key = uniq.join('+');
    let r = this.memo.get(key);
    if (!r) {
      r = this.compute(uniq);
      this.memo.set(key, r);
    }
    return r;
  }

  private compute(ids: string[]): ForgeResult {
    const recipe = this.vectors.overrideFor(ids);
    if (recipe) {
      return { kind: 'result', id: recipe, via: 'recipe', score: 1, reasons: [{ input: '', text: 'A classic combination' }] };
    }
    if (this.vectors.isBlocked(ids)) return { kind: 'fizzle' };
    // Operators and adjective edits are rules: when they apply, they decide (even if that's a fizzle).
    const e = this.edits?.combine(ids);
    if (e) {
      if (!e.ids.length) return { kind: 'fizzle' };
      return { kind: 'result', id: e.ids[0], extra: e.ids.slice(1), via: 'edit', score: 1, reasons: e.reasons };
    }
    // Combining only cards from one set (all Pokémon) can't yield another card from that set just
    // because they're all in it — that needs a direct relation to every input (Vader + Yoda → The Force),
    // or something from outside the set. This is what stops "spam combos".
    const sameSetOnly = this.sharedTopicSet(ids);
    const allowed = (id: string) => this.vectors.card(id).canResult && this.vectors.card(id).category !== sameSetOnly;
    if (this.logic && FORGE.useLogic) {
      const l = this.logic.combine(ids, (c) => c.canResult, (c) => c.category === sameSetOnly);
      if (l.kind === 'result') return { kind: 'result', id: l.id, via: 'logic', score: l.score, reasons: l.reasons };
    }
    if (!FORGE.useVectors) return { kind: 'fizzle' };
    const v = this.vectors.combine(ids, { useOverrides: false });
    // Adjective-like cards (Blue, Cold, Fire) are inputs, never a vector answer: Green + Brown → Blue.
    const noun = (id: string) => !['color', 'shape', 'element', 'trait'].includes(this.vectors.card(id).category);
    const linked = (id: string) => ids.every((i) => this.vectors.similarity(i, id) >= FORGE.vectorMinLink);
    if (v.kind === 'result' && v.score >= FORGE.vectorFallback && allowed(v.id) && noun(v.id) && linked(v.id)) {
      return { kind: 'result', id: v.id, via: 'vector', score: v.score, reasons: [{ input: '', text: 'Closely associated' }] };
    }
    return { kind: 'fizzle' };
  }

  /** The topic set (e.g. "pokemon") every input belongs to, if any. */
  private sharedTopicSet(ids: string[]): string | null {
    const first = this.vectors.card(ids[0]);
    if (first.kind !== 'topic') return null;
    return ids.every((id) => this.vectors.card(id).category === first.category) ? first.category : null;
  }
}
