// Around the World: a connections board whose groups are countries. Each group mixes the
// country's flag with cities, landmarks, foods, people or companies from it, drawn from the
// "Country"/"Citizenship"/"Origin" subcategories of the other categories.
import { known, splitGroup } from '../data';
import type { CategoryData, Entity } from '../types';
import { board, type Group, type Tile } from './connections';
import type { Mode } from './types';

/** category → subcategory kinds that name a country */
const SOURCES: Record<string, string[]> = {
  cities: ['Country'], landmarks: ['Country'], food: ['Origin'], people: ['Citizenship'], companies: ['Country'], sports: ['Citizenship'],
};

interface Item {
  e: Entity;
  cat: CategoryData;
  /** the countries it belongs to */
  places: Set<string>;
}

export const world: Mode = {
  id: 'world',
  name: 'Around the World',
  blurb: 'Flags, places, foods and people. Group them by country.',
  async build({ rng, load }) {
    const countries = await load('countries').catch(() => null);
    const cats = (await Promise.all(Object.keys(SOURCES).map((id) => load(id).catch(() => null)))).filter((c): c is CategoryData => !!c);
    // group values use short names ("China"); country entries may use official ones
    const flagOf = new Map<string, Entity>();
    // the best-known countries only: this is meant to be an easy game
    for (const c of countries ? known(countries, 0.3, 60) : []) if (c.img) for (const n of [c.name, ...c.alt]) if (!flagOf.has(n)) flagOf.set(n, c);

    const items: Item[] = [];
    const byPlace = new Map<string, Item[]>();
    for (const cat of cats) {
      for (const e of known(cat, 0.25, 40)) {
        const places = new Set(e.groups.flatMap((g) => {
          const { prop, value } = splitGroup(g);
          return prop && SOURCES[cat.id].includes(prop) ? [value] : [];
        }));
        if (!places.size) continue;
        const item = { e, cat, places };
        items.push(item);
        for (const p of places) (byPlace.get(p) ?? byPlace.set(p, []).get(p)!).push(item);
      }
    }
    // a country needs enough items from at least two kinds of thing to make a varied group
    const need = (p: string) => (flagOf.has(p) ? 3 : 4);
    const candidates = [...byPlace].filter(([p, its]) => (flagOf.size === 0 || flagOf.has(p)) && its.length >= need(p) && new Set(its.map((i) => i.cat.id)).size >= 2).map(([p]) => p);

    for (let attempt = 0; attempt < 200; attempt++) {
      const places = rng.sample(candidates, 4);
      if (places.length < 4) return null;
      const chosen: Group[] = [];
      // a person can be listed under both people and sports
      const used = new Set<string>();
      for (const p of places) {
        // leave out anything that also belongs to another chosen country
        const pool = rng.shuffle(byPlace.get(p)!.filter((i) => !used.has(i.e.id) && places.every((q) => q === p || !i.places.has(q))));
        const picked: Item[] = [];
        // one per category first, so a group isn't four cities
        for (const i of pool) if (picked.length < need(p) && !picked.some((x) => x.cat.id === i.cat.id)) picked.push(i);
        for (const i of pool) if (picked.length < need(p) && !picked.includes(i)) picked.push(i);
        if (picked.length < need(p) || new Set(picked.map((i) => i.e.id)).size < picked.length) break;
        for (const i of picked) used.add(i.e.id);
        const tiles: Tile[] = picked.map((i) => ({ e: i.e, kind: i.e.img && i.cat.images && rng.next() < 0.4 ? 'picture' : 'name' }));
        const flag = flagOf.get(p);
        if (flag) tiles.unshift({ e: flag, kind: 'flag' });
        chosen.push({ label: p, tiles });
      }
      if (chosen.length < 4) continue;
      return {
        subtitle: 'Around the World',
        goal: 'Four countries are hiding here. Group each flag, place, food and person with its country.',
        mount: (el, done) => board(el, chosen, rng, done),
      };
    }
    return null;
  },
};
