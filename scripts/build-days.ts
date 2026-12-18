// Step 4b: "On this day" cache → public/data/days/<MM-DD>.json, one small file per date for
// the Daily Show: the most notable events, and the most viewed people born or died that day.
//   tsx scripts/build-days.ts   (run by npm run build-data)
import type { DayRaw } from './fetch-onthisday';
import { readJson, writeJson } from './lib';
import type { DayData } from '../src/types';

const EVENTS = 60;
const PEOPLE = 40;
const views = readJson<Record<string, number>>('.cache/onthisday-views.json', {});
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

let written = 0;
for (let i = 0; i < 366; i++) {
  const d = new Date(Date.UTC(2024, 0, 1 + i));
  const key = `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  const raw = readJson<DayRaw | null>(`.cache/onthisday/${key}.json`, null);
  if (!raw) continue;
  const people = raw.people
    .map((p) => ({ ...p, v: views[p.title] ?? 0 }))
    .filter((p) => p.v > 0)
    .sort((a, b) => b.v - a.v)
    .slice(0, PEOPLE)
    .map((p) => {
      // "Jane Smith (footballer)" reads as "Jane Smith"; the full title is still accepted
      const name = p.name.replace(/\s*\(.*\)$/, '');
      return { y: p.year, k: p.kind, name, alt: name === p.name ? [] : [p.name], desc: p.desc, ...(p.img ? { img: p.img } : {}), v: p.v };
    });
  const events = raw.events.slice(0, EVENTS).map((e) => ({ y: e.year, text: e.text[0].toUpperCase() + e.text.slice(1), ...(e.img ? { img: e.img } : {}) }));
  writeJson(`public/data/days/${key}.json`, { date: `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`, events, people } satisfies DayData);
  written++;
}
console.log(`${written} day files`);
