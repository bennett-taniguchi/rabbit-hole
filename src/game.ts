import { MAX_INPUTS } from './engine/combine';
import type { Forge } from './engine/forge';
import type { Reason } from './engine/logic';
import type { Riddle, Theme } from './engine/types';

export type Mode =
  | { kind: 'theme'; theme: Theme }
  | { kind: 'gauntlet'; themes: Theme[] }
  | { kind: 'riddle'; riddle: Riddle }
  | { kind: 'free' };

export interface Objective {
  theme: Theme;
  need: number;
  got: number;
}

export type ForgeOutcome =
  | { kind: 'new' | 'known'; id: string; extra: string[]; newIds: string[]; reasons: Reason[]; points: number; onTheme: boolean; stageCleared: boolean; won: boolean }
  | { kind: 'fizzle'; lost: boolean }
  | { kind: 'too-few' }
  | { kind: 'over' };

export const GAUNTLET = { startSeconds: 75, bonusSeconds: 25, firstNeed: 2, maxNeed: 6 };
export const RIDDLE_START_CLUES = 3;

/** Session state for one run. Pure logic, no DOM. */
export class Game {
  deck: string[] = [];
  altar: string[] = [];
  creations = 0;
  attempts = 0;
  score = 0;
  /** objective cards the player made, in order */
  found: string[] = [];
  history: [string[], string][] = [];
  startedAt = 0;
  finishedAt = 0;
  won = false;
  /** Gauntlet */
  objective: Objective | null = null;
  stagesCleared = 0;
  private bonusMs = 0;
  private lastThemes: string[] = [];

  constructor(
    readonly forge: Forge,
    readonly mode: Mode,
    start: string[],
    private readonly pointsFor: (id: string) => number,
  ) {
    this.deck = [...start];
    if (mode.kind === 'gauntlet') this.nextObjective();
  }

  get theme() {
    return this.mode.kind === 'theme' ? this.mode.theme : this.objective?.theme ?? null;
  }

  get riddle() {
    return this.mode.kind === 'riddle' ? this.mode.riddle : null;
  }

  get over() {
    return this.finishedAt > 0;
  }

  start() {
    this.startedAt = performance.now();
  }

  private members(): Set<string> {
    const t = this.theme;
    return new Set(t ? t.members : []);
  }

  isOnTheme(id: string) {
    return this.members().has(id);
  }

  elapsed(now = performance.now()) {
    if (!this.startedAt) return 0;
    return ((this.finishedAt || now) - this.startedAt) / 1000;
  }

  /** Seconds left in a timed mode (Infinity otherwise). Ends the run at zero. */
  remaining(now = performance.now()) {
    const limit = this.mode.kind === 'theme' ? this.mode.theme.seconds : this.mode.kind === 'gauntlet' ? GAUNTLET.startSeconds : 0;
    if (!limit) return Infinity;
    const total = limit * 1000 + this.bonusMs;
    const left = (total - (this.startedAt ? (this.finishedAt || now) - this.startedAt : 0)) / 1000;
    if (left <= 0 && !this.finishedAt && this.startedAt) this.finishedAt = this.startedAt + total;
    return Math.max(0, left);
  }

  forgesLeft() {
    return this.riddle ? Math.max(0, this.riddle.budget - this.attempts) : Infinity;
  }

  cluesShown() {
    const r = this.riddle;
    return r ? Math.min(r.clues.length, RIDDLE_START_CLUES + this.attempts) : 0;
  }

  addToAltar(id: string): 'ok' | 'dup' | 'full' {
    if (this.altar.includes(id)) return 'dup';
    if (this.altar.length >= MAX_INPUTS) return 'full';
    this.altar.push(id);
    return 'ok';
  }

  removeFromAltar(id: string) {
    this.altar = this.altar.filter((a) => a !== id);
  }

  forgeAltar(): ForgeOutcome {
    if (this.over) return { kind: 'over' };
    if (this.altar.length < 2) return { kind: 'too-few' };
    this.attempts++;
    const inputs = [...this.altar];
    const r = this.forge.combine(inputs);
    const outOfForges = () => {
      if (this.riddle && this.forgesLeft() === 0 && !this.won) {
        this.finishedAt = performance.now();
        return true;
      }
      return false;
    };
    if (r.kind === 'fizzle') return { kind: 'fizzle', lost: outOfForges() };

    // The result(s) take the inputs' place so chaining stays fast.
    const outputs = [r.id, ...(r.extra ?? [])].slice(0, MAX_INPUTS);
    this.altar = [...outputs];
    const newIds = outputs.filter((id) => !this.deck.includes(id));
    let points = 0;
    let onTheme = false;
    let stageCleared = false;
    let won = false;
    for (const id of newIds) {
      this.deck.unshift(id);
      this.creations++;
      this.history.push([inputs, id]);
      if (!this.isOnTheme(id)) continue;
      onTheme = true;
      points += this.pointsFor(id);
      this.score += this.pointsFor(id);
      this.found.push(id);
      if (this.objective && !stageCleared && ++this.objective.got >= this.objective.need) {
        stageCleared = true;
        this.stagesCleared++;
        this.bonusMs += GAUNTLET.bonusSeconds * 1000;
      }
    }
    const isNew = newIds.length > 0;
    if (this.riddle && outputs.includes(this.riddle.target)) {
      won = true;
      this.won = true;
      this.finishedAt = performance.now();
    } else outOfForges();
    return { kind: isNew ? 'new' : 'known', id: r.id, extra: outputs.slice(1), newIds, reasons: r.reasons, points, onTheme, stageCleared, won };
  }

  // ───────────── Gauntlet objectives ─────────────

  /** Cards reachable from the current deck within two forges (pairs only). */
  private reachable(): Set<string> {
    const deck = [...this.deck];
    const have = new Set(deck);
    const hop1: string[] = [];
    for (let i = 0; i < deck.length; i++) {
      for (let j = i + 1; j < deck.length; j++) {
        const r = this.forge.combine([deck[i], deck[j]]);
        if (r.kind === 'result' && !have.has(r.id)) {
          have.add(r.id);
          hop1.push(r.id);
        }
      }
    }
    const out = new Set(hop1);
    for (const a of hop1) {
      for (const b of [...deck, ...hop1]) {
        if (a === b) continue;
        const r = this.forge.combine([a, b]);
        if (r.kind === 'result' && !this.deck.includes(r.id)) out.add(r.id);
      }
    }
    return out;
  }

  /** Picks the next theme + count, making sure it's achievable from here. */
  nextObjective() {
    if (this.mode.kind !== 'gauntlet') return;
    const need = Math.min(GAUNTLET.maxNeed, GAUNTLET.firstNeed + Math.floor(this.stagesCleared / 2));
    const reach = this.reachable();
    const options = this.mode.themes
      .filter((t) => !this.lastThemes.includes(t.id))
      .map((t) => ({ t, k: t.members.filter((m) => reach.has(m)).length }))
      .filter((o) => o.k >= need + 1)
      .sort((a, b) => b.k - a.k);
    // Prefer achievable themes, with some variety among the top few.
    const pool = options.slice(0, 5);
    const pick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
    const theme = pick?.t ?? this.mode.themes[Math.floor(Math.random() * this.mode.themes.length)];
    const k = pick?.k ?? need;
    this.objective = { theme, need: Math.max(1, Math.min(need, k - 1)), got: 0 };
    this.lastThemes = [theme.id, ...this.lastThemes].slice(0, 3);
  }
}
