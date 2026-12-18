import type { Rng } from '../rng';
import type { CategoryData, Entity } from '../types';

export interface RoundResult {
  /** 0–1000 */
  score: number;
  summary: string;
}

export interface Round {
  /** the subcategory line, e.g. "Cities in Japan" */
  subtitle: string;
  /** what to do this round */
  goal: string;
  /** renders the round; calls done exactly once */
  mount(el: HTMLElement, done: (r: RoundResult) => void): void;
}

export interface BuildCtx {
  /** the category with the player's filters applied */
  cat: CategoryData;
  /** the whole category, for modes whose answers must come from the full list (rankings) */
  full: CategoryData;
  /** whether an entity passes the player's filters */
  allow(e: Entity): boolean;
  rng: Rng;
  load(id: string): Promise<CategoryData>;
}

export interface Mode {
  id: string;
  name: string;
  blurb: string;
  /** a round for this category, or null when the data can't support this mode */
  build(ctx: BuildCtx): Promise<Round | null> | Round | null;
}
