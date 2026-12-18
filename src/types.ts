export type Tier = 'easy' | 'medium' | 'hard' | 'expert';

/** A fact value: a number (quantity or year), a label (item), or [lat, lon]. */
export type FactValue = number | string | [number, number];

export interface Entity {
  id: string;
  name: string;
  desc: string;
  /** accepted answers besides the name: aliases and Wikipedia redirects */
  alt: string[];
  /** popularity: number of Wikipedia language editions */
  sl: number;
  /** English Wikipedia page views over 60 days */
  pv: number;
  /** page-view quartile within the category */
  tier: Tier;
  /** the year it is placed at for the year filter (negative = BC), if it has a date */
  year?: number;
  img?: string;
  /** [artist, license, source page] */
  credit?: [string, string, string];
  groups: string[];
  /** quantities and times are single values; items are lists of labels */
  facts: Record<string, FactValue[]>;
  /** redacted sentences, vaguest first */
  clues: string[];
}

export interface CategoryData {
  id: string;
  label: string;
  images: boolean;
  /** [singular, plural]: "city", "cities" */
  noun: [string, string];
  /** group name → member count */
  groups: Record<string, number>;
  /** group name → plural phrase for prompts: "cities in Japan", "theropods" */
  phrases: Record<string, string>;
  entities: Entity[];
}

export interface CategoryIndex {
  id: string;
  label: string;
  images: boolean;
  count: number;
  /** picture for the home screen tile */
  cover?: string;
  /** range of entity years, when any have dates */
  minYear?: number;
  maxYear?: number;
}

/** One date's "On this day" file: public/data/days/<MM-DD>.json */
export interface DayData {
  /** "December 17" */
  date: string;
  /** most notable first */
  events: { y: number; text: string; img?: string }[];
  /** born or died on this date, most viewed first */
  people: { y: number; k: 'born' | 'died'; name: string; alt: string[]; desc: string; img?: string; v: number }[];
}
