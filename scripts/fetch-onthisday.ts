// Step 3c: Wikipedia's "On this day" for all 366 dates, for the Daily Show. Events come with
// their year; births and deaths are ranked by 30-day page views so famous people come first.
// Only Commons pictures are kept (freely licensed); each links back to its file page.
// Cached in .cache/onthisday/<MM-DD>.json and .cache/onthisday-views.json.
//   npm run onthisday
import { existsSync } from 'node:fs';
import { chunk, getJson, pool, progress, readJson, writeJson } from './lib';

export interface DayEvent {
  year: number;
  text: string;
  img?: string;
}
export interface DayPerson {
  year: number;
  kind: 'born' | 'died';
  name: string;
  title: string;
  desc: string;
  img?: string;
}
export interface DayRaw {
  events: DayEvent[];
  people: DayPerson[];
}

/** 2024 is a leap year, so this covers February 29. */
export const DAYS = Array.from({ length: 366 }, (_, i) => {
  const d = new Date(Date.UTC(2024, 0, 1 + i));
  return `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
});

/** Free pictures only: Commons files, not English Wikipedia's non-free uploads. */
const commons = (src?: string) => (src && src.includes('/wikipedia/commons/') ? src : undefined);

const todo = DAYS.filter((d) => !existsSync(`.cache/onthisday/${d}.json`));
console.log(`${todo.length} days to fetch`);
const tickDays = progress('days', todo.length, 30);
await pool(todo, 4, async (day) => {
  const [m, d] = day.split('-');
  try {
    const j = await getJson(`https://en.wikipedia.org/api/rest_v1/feed/onthisday/all/${m}/${d}`);
    const seen = new Set<string>();
    const events: DayEvent[] = [];
    for (const e of [...(j.selected ?? []), ...(j.events ?? [])]) {
      if (typeof e.year !== 'number' || seen.has(e.text)) continue;
      seen.add(e.text);
      const img = commons(e.pages?.find((p: any) => p.thumbnail)?.thumbnail?.source);
      events.push({ year: e.year, text: e.text, ...(img ? { img } : {}) });
    }
    const people: DayPerson[] = [];
    for (const [kind, list] of [['born', j.births], ['died', j.deaths]] as const) {
      for (const b of list ?? []) {
        const p = b.pages?.[0];
        if (typeof b.year !== 'number' || !p) continue;
        const img = commons(p.thumbnail?.source);
        people.push({ year: b.year, kind, name: p.normalizedtitle ?? p.title, title: p.title, desc: p.description ?? '', ...(img ? { img } : {}) });
      }
    }
    writeJson(`.cache/onthisday/${day}.json`, { events, people } satisfies DayRaw);
  } catch (err) {
    console.warn(`  ! ${day}: ${(err as Error).message.slice(0, 100)}`);
  }
  tickDays();
});

// page views for people with pictures (the ones a picture round can use, and the famous ones)
const VIEWS = '.cache/onthisday-views.json';
const views = readJson<Record<string, number>>(VIEWS, {});
const titles = new Set<string>();
for (const day of DAYS) for (const p of readJson<DayRaw | null>(`.cache/onthisday/${day}.json`, null)?.people ?? []) if (p.img && !(p.title in views)) titles.add(p.title);
const batches = chunk([...titles], 50);
console.log(`${titles.size} people to rank`);
const tick = progress('view batches', batches.length, 100);
let n = 0;
await pool(batches, 6, async (batch) => {
  let cont: Record<string, string> = {};
  for (;;) {
    const params = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', prop: 'pageviews', pvipdays: '30', titles: batch.join('|'), ...cont });
    try {
      const json = await getJson(`https://en.wikipedia.org/w/api.php?${params}`);
      const back = new Map<string, string>();
      for (const x of [...(json.query?.normalized ?? []), ...(json.query?.redirects ?? [])]) back.set(x.to, back.get(x.from) ?? x.from);
      for (const p of json.query?.pages ?? []) {
        if (!p.pageviews) continue;
        const t = (back.get(p.title) ?? p.title).replace(/ /g, '_');
        views[t] = Object.values(p.pageviews as Record<string, number | null>).reduce<number>((a, b) => a + (b ?? 0), 0);
      }
      if (!json.continue) break;
      cont = json.continue;
    } catch (err) {
      console.warn(`  ! views batch: ${(err as Error).message.slice(0, 100)}`);
      break;
    }
  }
  if (++n % 100 === 0) writeJson(VIEWS, views);
  tick();
});
writeJson(VIEWS, views);
console.log(`${Object.keys(views).length} people ranked`);
