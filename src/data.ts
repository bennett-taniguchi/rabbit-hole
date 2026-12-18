import type { CategoryData, CategoryIndex, Entity } from './types';
import { PROPS, formatQuantity, formatYear } from './props';

let indexPromise: Promise<CategoryIndex[]> | null = null;
const cache = new Map<string, Promise<CategoryData>>();

/** Where pictures live: media/img (served at /img/) in dev, the R2 address in production builds. */
const IMG_BASE = import.meta.env.PROD && import.meta.env.VITE_IMG_BASE ? String(import.meta.env.VITE_IMG_BASE).replace(/\/?$/, '/') : '';

/** "img/Q123.jpg" → its full address when pictures are hosted elsewhere. */
export function media(path: string): string {
  return IMG_BASE && path.startsWith('img/') ? IMG_BASE + path : path;
}

export function loadIndex(): Promise<CategoryIndex[]> {
  return (indexPromise ??= fetch('data/index.json')
    .then((r) => r.json())
    .then((cats: CategoryIndex[]) => cats.map((c) => (c.cover ? { ...c, cover: media(c.cover) } : c))));
}

export function loadCategory(id: string): Promise<CategoryData> {
  let p = cache.get(id);
  if (!p) {
    p = fetch(`data/${id}.json`)
      .then((r) => r.json())
      .then((cat: CategoryData) => {
        for (const e of cat.entities) if (e.img) e.img = media(e.img);
        return cat;
      });
    cache.set(id, p);
  }
  return p;
}

export function num(e: Entity, pid: string): number | undefined {
  const v = e.facts[pid]?.[0];
  return typeof v === 'number' ? v : undefined;
}

export function items(e: Entity, pid: string): string[] {
  return (e.facts[pid] ?? []).filter((v): v is string => typeof v === 'string');
}

export function coord(e: Entity): [number, number] | undefined {
  const v = e.facts.P625?.[0];
  return Array.isArray(v) ? v : undefined;
}

export function formatFact(pid: string, v: number | string): string {
  const p = PROPS[pid];
  if (typeof v === 'string') return v;
  return p.kind === 'time' ? formatYear(v) : formatQuantity(v, p.unit);
}

export function say(pid: string, e: Entity, v: number | string): string {
  return PROPS[pid].say.replace('{x}', e.name).replace('{v}', formatFact(pid, v));
}

export function byPopularity(es: Entity[]): Entity[] {
  return [...es].sort((a, b) => b.sl - a.sl);
}

export function members(cat: CategoryData, group: string): Entity[] {
  return cat.entities.filter((e) => e.groups.includes(group));
}

/** "Country: France" → { prop: "Country", value: "France" }; plain groups have no prop. */
export function splitGroup(g: string): { prop?: string; value: string } {
  const i = g.indexOf(': ');
  return i > 0 ? { prop: g.slice(0, i), value: g.slice(i + 2) } : { value: g };
}

/** Country names that read with "the": "cities in the United States". */
const THE = /^(United |Netherlands|Philippines|Czech Republic|Democratic Republic|Republic of|Central African|Dominican Republic|Bahamas|Gambia|Maldives|Marshall Islands|Solomon Islands|Comoros|Seychelles|Soviet Union|Holy Roman)/;
const place = (v: string) => (THE.test(v) ? `the ${v}` : v);

export function groupLabel(g: string): string {
  const { prop, value: raw } = splitGroup(g);
  if (!prop) return raw;
  const value = ['Country', 'Citizenship', 'Origin'].includes(prop) ? place(raw) : raw;
  const phrase: Record<string, string> = {
    Country: `in ${value}`, Continent: `in ${value}`, Citizenship: `from ${value}`, Origin: `from ${value}`,
    Cuisine: `of ${value}`, Author: `by ${value}`, Director: `directed by ${value}`, Performer: `by ${value}`,
    Genre: `${value}`, Industry: `in ${value}`, 'Appears in': `from ${value}`, Universe: `from ${value}`,
    Series: `in the ${value} series`, League: `in ${value}`, 'Conservation status': `listed as ${value.toLowerCase()}`,
    Orbits: `orbiting ${value}`, Type: `of the type “${value}”`,
  };
  return phrase[prop] ?? `${prop}: ${value}`;
}

export function haversineKm([a, b]: [number, number], [c, d]: [number, number]): number {
  const r = Math.PI / 180;
  const x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

/** Plural phrase for a group (or the whole category): "cities in Japan". */
export function scope(cat: CategoryData, group: string | null): string {
  return group ? (cat.phrases[group] ?? `${cat.noun[1]} ${groupLabel(group)}`) : cat.noun[1];
}

export function subtitle(cat: CategoryData, group: string | null): string {
  return `${cat.label}${group ? ` · ${groupLabel(group)}` : ''}`;
}

/** Entities that are reasonably well known: the top share of the category by popularity. */
export function known(cat: CategoryData, share = 0.5, min = 40): Entity[] {
  const sorted = byPopularity(cat.entities);
  return sorted.slice(0, Math.max(min, Math.round(sorted.length * share)));
}
