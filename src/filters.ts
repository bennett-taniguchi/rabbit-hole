// Player filters: a year range, difficulty tiers (page-view quartiles) and categories.
// Rounds are built from a filtered copy of each category, so every game respects them.
import type { CategoryData, CategoryIndex, Entity, Tier } from './types';

export const TIERS: { id: Tier; label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
  { id: 'expert', label: 'Expert' },
];

export interface Filters {
  /** null = from the earliest record / up to the present */
  from: number | null;
  to: number | null;
  /** keep entries with no date (most animals, foods, characters) */
  undated: boolean;
  tiers: Tier[];
  /** category ids; empty means none selected */
  cats: string[];
}

const KEY = 'rh-filters-v1';
const MIN_GROUP = 5;

export function defaultFilters(index: CategoryIndex[]): Filters {
  return { from: null, to: null, undated: true, tiers: TIERS.map((t) => t.id), cats: index.map((c) => c.id) };
}

export function loadFilters(index: CategoryIndex[]): Filters {
  const base = defaultFilters(index);
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Filters> | null;
    if (!saved) return base;
    const ids = new Set(index.map((c) => c.id));
    return { ...base, ...saved, cats: (saved.cats ?? base.cats).filter((id) => ids.has(id)) };
  } catch {
    return base;
  }
}

export function saveFilters(f: Filters) {
  try {
    localStorage.setItem(KEY, JSON.stringify(f));
  } catch {
    /* storage unavailable */
  }
}

/** Range of dated entries across all categories. */
export function yearBounds(index: CategoryIndex[]): [number, number] {
  const lo = Math.min(...index.flatMap((c) => (c.minYear === undefined ? [] : [c.minYear])));
  return [lo, new Date().getFullYear()];
}

/** "500 BC", "500 BCE", "-500", "AD 800", "800 AD", "800 CE", "800" → year (negative = BC). */
export function parseYear(text: string): number | null | 'invalid' {
  const t = text.trim().replace(/\./g, '');
  if (!t) return null;
  const m = /^(?:(AD|CE)\s*)?(-?\d{1,6})\s*(AD|CE|BC|BCE)?$/i.exec(t);
  if (!m) return 'invalid';
  const n = Number(m[2]);
  const bc = m[3] && /^B/i.test(m[3]);
  if ((bc || m[1] || m[3]) && n < 0) return 'invalid';
  return bc ? -n : n;
}

export function showYear(y: number): string {
  return y < 0 ? `${-y} BC` : String(y);
}

export function rangeSet(f: Filters): boolean {
  return f.from !== null || f.to !== null;
}

export function allows(f: Filters, e: Entity): boolean {
  if (!f.tiers.includes(e.tier)) return false;
  if (e.year === undefined) return f.undated || !rangeSet(f);
  return (f.from === null || e.year >= f.from) && (f.to === null || e.year <= f.to);
}

const memo = new WeakMap<CategoryData, { key: string; data: CategoryData }>();

/** The category with only allowed entries, and groups recounted to match. */
export function applyFilters(f: Filters, cat: CategoryData): CategoryData {
  const key = JSON.stringify([f.from, f.to, f.undated, f.tiers]);
  const hit = memo.get(cat);
  if (hit?.key === key) return hit.data;
  const entities = cat.entities.filter((e) => allows(f, e));
  const counts = new Map<string, number>();
  for (const e of entities) for (const g of e.groups) counts.set(g, (counts.get(g) ?? 0) + 1);
  const groups = Object.fromEntries(Object.keys(cat.groups).flatMap((g) => ((counts.get(g) ?? 0) >= MIN_GROUP ? [[g, counts.get(g)!]] : [])));
  const data: CategoryData = { ...cat, groups, entities: entities.map((e) => ({ ...e, groups: e.groups.filter((g) => g in groups) })) };
  memo.set(cat, { key, data });
  return data;
}
