import type { Rarity } from './types';

/** Free Play starting deck; also the baseline that card rarity is measured from. */
export const FREE_PLAY_START = [
  'fire', 'water', 'earth', 'wind', 'electricity', 'ice', 'light', 'darkness', 'magic',
  'red', 'yellow', 'blue', 'green', 'white', 'black', 'pink', 'circle', 'triangle', 'star', 'spiral', 'sphere',
  'human', 'ninja', 'wizard', 'robot', 'plumber', 'chef', 'dragon', 'cat', 'mouse', 'fish', 'bird',
  'ocean', 'space', 'city', 'desert', 'castle', 'sword', 'egg', 'tomato', 'giant', 'tiny', 'evil', 'fast',
  'strip', 'opposite', 'evolve', 'young', 'good',
];

export const RARITY_POINTS: Record<Rarity, number> = { common: 1, rare: 2, epic: 3, legendary: 5 };

/** Assumed pace of a typical player (drag two cards + forge). Used to calibrate Theme Rush. */
export const SECONDS_PER_ATTEMPT = 5;
export const THEME_SECONDS = 120;
