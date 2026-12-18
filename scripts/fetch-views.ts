// Step 3b: English Wikipedia page views over the last 60 days, the difficulty signal.
// Asked 50 titles at a time through the PageViewInfo API; cached in .cache/views.json.
//   npm run views [-- --refresh]
import { existsSync } from 'node:fs';
import { CATEGORIES } from './categories';
import type { RawEntity } from './fetch-wikidata';
import { chunk, getJson, pool, progress, readJson, writeJson } from './lib';

const CACHE = '.cache/views.json';
const refresh = process.argv.includes('--refresh');
const views = refresh ? {} : readJson<Record<string, number>>(CACHE, {});

const byTitle = new Map<string, string>();
for (const c of CATEGORIES) {
  if (!existsSync(`data/raw/${c.id}.json`)) continue;
  for (const e of readJson<RawEntity[]>(`data/raw/${c.id}.json`, [])) if (e.title && !(e.id in views)) byTitle.set(e.title, e.id);
}
const batches = chunk([...byTitle.keys()], 50);
console.log(`${byTitle.size} articles to look up`);

const tick = progress('batches', batches.length, 20);
await pool(batches, 4, async (titles) => {
  let cont: Record<string, string> = {};
  // results for a batch can arrive over several continued responses
  for (;;) {
    const params = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', prop: 'pageviews', pvipdays: '60', titles: titles.join('|'), ...cont });
    try {
      const json = await getJson(`https://en.wikipedia.org/w/api.php?${params}`);
      // map normalized and redirected titles back to the ones we asked for
      const back = new Map<string, string>();
      for (const n of [...(json.query?.normalized ?? []), ...(json.query?.redirects ?? [])]) back.set(n.to, back.get(n.from) ?? n.from);
      for (const p of json.query?.pages ?? []) {
        if (!p.pageviews) continue;
        const id = byTitle.get(back.get(p.title) ?? p.title);
        if (id) views[id] = Object.values(p.pageviews as Record<string, number | null>).reduce<number>((a, b) => a + (b ?? 0), 0);
      }
      if (!json.continue) break;
      cont = json.continue;
    } catch (err) {
      console.warn(`  ! batch starting ${titles[0]}: ${(err as Error).message.slice(0, 100)}`);
      break;
    }
  }
  tick();
});
writeJson(CACHE, views);
console.log(`${Object.keys(views).length} articles with views`);
