import type { Card } from './types';

/** Compact knowledge graph shipped to the client (public/data/kg.json). */
export interface KgBundle {
  rels: string[];
  labels: string[];
  /** [cardIndexA, cardIndexB, relIndex, weight] — reads "A rel B" */
  edges: [number, number, number, number][];
  /** per card index: [relIndex, labelIndex, weight][] */
  features: [number, number, number][][];
}

export interface Reason {
  input: string;
  text: string;
}

export type LogicResult =
  | { kind: 'result'; id: string; score: number; reasons: Reason[] }
  | { kind: 'fizzle' };

export const LOGIC = {
  /** every input must connect to the result at least this strongly */
  minLink: 0.45,
  /** shared facts count less than direct relations */
  sharedWeight: 0.55,
  /** a fact shared by more cards than this explains nothing ("is an animal") */
  maxFactCards: 12,
  /** damps results that are related to everything (Water, Human…) */
  hubPenalty: 0.12,
  /** nudges results toward topic cards over generic modifiers */
  topicBonus: 0.08,
};

/** Facts too vague or too list-like to justify a combination. */
const VAGUE = /^(is |is a |is a kind of )?(fun|good|nice|bad|big|small|thing|object|item|concept|word|noun)$|list of|wikimedia|^related to/i;

interface Link {
  w: number;
  text: string;
}

/**
 * Combines cards by explicit relations instead of vector closeness.
 * A result must be justified by every input, and a fact all inputs already
 * share doesn't count — so piling same-franchise cards together fizzles
 * instead of spitting out more of the same.
 */
export class LogicEngine {
  private readonly n: number;
  private readonly direct: Map<number, Map<number, Link>>[];
  private readonly feats: Map<string, number>[];
  private readonly featLabel = new Map<string, string>();
  private readonly idf = new Map<string, number>();
  private readonly byId = new Map<string, number>();

  constructor(
    private readonly cards: Card[],
    kg: KgBundle,
  ) {
    this.n = cards.length;
    cards.forEach((c, i) => this.byId.set(c.id, i));
    this.direct = cards.map(() => new Map());
    const name = (i: number) => cards[i].name;
    for (const [a, b, r, w] of kg.edges) {
      const text = `${name(a)} ${kg.rels[r]} ${name(b)}`;
      for (const [x, y] of [[a, b], [b, a]] as const) {
        let m = this.direct[x].get(y);
        if (!m) this.direct[x].set(y, (m = new Map()));
        const cur = m.get(r);
        if (!cur || cur.w < w) m.set(r, { w, text });
      }
    }
    this.feats = cards.map(() => new Map());
    const counts = new Map<string, number>();
    kg.features.forEach((list, i) => {
      for (const [r, l, w] of list ?? []) {
        const key = `${r}|${l}`;
        this.feats[i].set(key, w);
        counts.set(key, (counts.get(key) ?? 0) + 1);
        if (!this.featLabel.has(key)) this.featLabel.set(key, `${kg.rels[r].replace('←', '')} ${kg.labels[l]}`);
      }
    });
    // Facts shared by many cards ("is an animal") explain little; vague ones explain nothing.
    for (const [k, c] of counts) {
      const vague = c < 2 || c > LOGIC.maxFactCards || VAGUE.test(this.featLabel.get(k)!.replace(/^(is a|is) /, ''));
      this.idf.set(k, vague ? 0 : 1 / Math.sqrt(c - 1));
    }
    this.degree = this.direct.map((m) => m.size);
  }

  private readonly degree: number[];

  /** Strongest direct relation between two cards. */
  private directLink(a: number, b: number): Link | null {
    const m = this.direct[a].get(b);
    if (!m) return null;
    let best: Link | null = null;
    for (const l of m.values()) if (!best || l.w > best.w) best = l;
    return best;
  }

  /** Strongest shared fact between two cards, ignoring facts in `exclude`. */
  private sharedLink(a: number, b: number, exclude: Set<string>): Link | null {
    const fa = this.feats[a];
    const fb = this.feats[b];
    const [small, big] = fa.size < fb.size ? [fa, fb] : [fb, fa];
    let best: Link | null = null;
    for (const [k, w1] of small) {
      if (exclude.has(k)) continue;
      const w2 = big.get(k);
      if (w2 === undefined) continue;
      const w = Math.min(w1, w2) * (this.idf.get(k) ?? 0) * LOGIC.sharedWeight * 2;
      if (w > 0 && (!best || w > best.w)) best = { w, text: `both ${this.featLabel.get(k)}` };
    }
    return best;
  }

  /** Facts every input has in common — the "more of the same" we refuse to reward. */
  private commonFacts(idx: number[]): Set<string> {
    const [first, ...rest] = idx;
    const out = new Set<string>();
    for (const k of this.feats[first].keys()) if (rest.every((i) => this.feats[i].has(k))) out.add(k);
    return out;
  }

  /**
   * `directOnlyFor(c)`: candidates for which only direct relations count (no shared facts) —
   * used to stop same-franchise inputs producing more of that franchise by membership alone.
   */
  combine(ids: string[], canResult: (c: Card) => boolean = (c) => c.canResult, directOnlyFor: (c: Card) => boolean = () => false): LogicResult {
    const idx = [...new Set(ids)].map((id) => this.byId.get(id)!);
    if (idx.length < 2) return { kind: 'fizzle' };
    const common = this.commonFacts(idx);
    let best: { c: number; score: number; reasons: Reason[] } | null = null;
    for (let c = 0; c < this.n; c++) {
      if (idx.includes(c) || !canResult(this.cards[c])) continue;
      const directOnly = directOnlyFor(this.cards[c]);
      let total = 0;
      let ok = true;
      const reasons: Reason[] = [];
      for (const i of idx) {
        const d = this.directLink(c, i);
        const s = directOnly ? null : this.sharedLink(c, i, common);
        const link = d && (!s || d.w >= s.w) ? d : s;
        if (!link || link.w < LOGIC.minLink) {
          ok = false;
          break;
        }
        total += link.w;
        reasons.push({ input: this.cards[i].id, text: link.text });
      }
      if (!ok) continue;
      const card = this.cards[c];
      const score =
        total / idx.length / (1 + LOGIC.hubPenalty * Math.log2(1 + this.degree[c])) + (card.kind === 'topic' ? LOGIC.topicBonus : 0);
      if (!best || score > best.score) best = { c, score, reasons };
    }
    if (!best) return { kind: 'fizzle' };
    return { kind: 'result', id: this.cards[best.c].id, score: best.score, reasons: best.reasons };
  }

  /** Readable facts about a card, strongest first — used for riddle clues. */
  facts(id: string, limit = 8): string[] {
    const i = this.byId.get(id)!;
    const out: { w: number; text: string }[] = [];
    for (const [k, w] of this.feats[i]) {
      const label = this.featLabel.get(k)!;
      if (/related to|from$/.test(label)) continue;
      out.push({ w: w * (0.5 + (this.idf.get(k) ?? 0)), text: label });
    }
    return out
      .sort((a, b) => b.w - a.w)
      .slice(0, limit)
      .map((x) => x.text);
  }

  /** Cards this card is directly related to, as readable phrases. */
  relations(id: string): { other: string; text: string; w: number }[] {
    const i = this.byId.get(id)!;
    const out: { other: string; text: string; w: number }[] = [];
    for (const [j, m] of this.direct[i]) {
      let best: Link | null = null;
      for (const l of m.values()) if (!best || l.w > best.w) best = l;
      if (best) out.push({ other: this.cards[j].id, text: best.text, w: best.w });
    }
    return out.sort((a, b) => b.w - a.w);
  }
}
