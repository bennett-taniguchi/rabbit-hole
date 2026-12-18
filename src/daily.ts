// The Daily Show is "On this day": today's date file becomes two small categories (events, and
// people born or died today) that the regular games can build rounds from.
import type { CategoryData, DayData, Entity } from './types';

/** Today's local date as the file key, "12-17". */
export function todayKey(d = new Date()): string {
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function loadDay(key = todayKey()): Promise<DayData | null> {
  return fetch(`data/days/${key}.json`)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
}

/** Pictures are Commons thumbnails; credit links to the file page, which names author and license. */
function credit(img: string): [string, string, string] {
  // .../commons/thumb/a/ab/Name.jpg/320px-Name.jpg: the original file name is the second-to-last part
  const parts = img.split('/');
  const file = img.includes('/thumb/') ? parts.at(-2)! : parts.at(-1)!;
  return ['Wikimedia Commons', 'see file page', `https://commons.wikimedia.org/wiki/File:${file}`];
}

export function dayCategories(day: DayData): { events: CategoryData; people: CategoryData } {
  const base = { desc: '', alt: [] as string[], pv: 0, tier: 'easy' as const, clues: [] as string[] };
  const events: Entity[] = day.events.map((e, i) => ({
    ...base, id: `ev${i}`, name: e.text, sl: day.events.length - i, year: e.y, groups: [], facts: { P585: [e.y] },
    ...(e.img ? { img: e.img, credit: credit(e.img) } : {}),
  }));
  const born = `Born on ${day.date}`;
  const died = `Died on ${day.date}`;
  const people: Entity[] = day.people.map((p, i) => ({
    ...base, id: `pp${i}`, name: p.name, alt: p.alt, desc: p.desc, sl: p.v, pv: p.v, year: p.y,
    groups: [p.k === 'born' ? born : died], facts: { [p.k === 'born' ? 'P569' : 'P570']: [p.y] },
    ...(p.img ? { img: p.img, credit: credit(p.img) } : {}),
  }));
  const count = (g: string) => people.filter((e) => e.groups.includes(g)).length;
  const label = `On this day · ${day.date}`;
  return {
    events: { id: 'day-events', label, images: true, noun: ['event', 'events'], groups: {}, phrases: {}, entities: events },
    people: {
      id: 'day-people', label, images: true, noun: ['person', 'people'],
      groups: { [born]: count(born), [died]: count(died) }, phrases: { [born]: born, [died]: died }, entities: people,
    },
  };
}
