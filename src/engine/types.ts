export type CardKind = 'modifier' | 'topic';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface Credit {
  artist: string;
  license: string;
  licenseUrl?: string;
  /** file description page (Commons / Wikipedia) */
  source: string;
}

export interface Card {
  id: string;
  name: string;
  emoji: string;
  desc: string;
  category: string;
  kind: CardKind;
  canResult: boolean;
  /** relative path to card art, when a free image exists */
  img?: string;
  credit?: Credit;
  wiki?: string;
}

export interface Category {
  id: string;
  label: string;
  kind: CardKind;
  color: string;
}

/** Shape of public/data/cards.json (vectors live in vectors.bin, same order as cards). */
export interface CardBundle {
  dim: number;
  categories: Category[];
  cards: Card[];
  /** [...inputIds, resultId] */
  overrides: string[][];
  /** pairs reviewed as nonsense — they fizzle */
  blocked?: string[][];
  /** undirected Wikipedia link graph between cards, as card indices */
  links: number[][];
}

export type Tier = 'cardboard' | 'wood' | 'bronze' | 'silver' | 'gold' | 'diamond' | 'expert';

export interface Theme {
  id: string;
  name: string;
  icon: string;
  prompt: string;
  start: string[];
  /** members reachable from the start deck (only these are listed at the end) */
  members: string[];
  seconds: number;
  /** minimum score for each tier, in TIERS order */
  thresholds: number[];
  /** max points a pair-only search can reach, for context */
  reachablePoints: number;
}

/** Guess-the-card puzzle: hidden target, clues, limited forges. */
export interface Riddle {
  id: string;
  target: string;
  start: string[];
  par: number;
  /** forges allowed (fizzles count) */
  budget: number;
  clues: string[];
  solution: [string[], string][];
}

/** Shape of public/data/game.json */
export interface GameData {
  rarity: Record<string, Rarity>;
  themes: Theme[];
  riddles: Riddle[];
  /** alternative Gauntlet starting decks */
  gauntletDecks: string[][];
}

export type CombineResult =
  | { kind: 'result'; id: string; via: 'override' | 'vector'; score: number }
  | { kind: 'fizzle'; nearest?: string; score: number };
