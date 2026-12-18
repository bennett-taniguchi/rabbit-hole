// Step 2: English Wikipedia text (plain, cut before "See also"/"References") and redirects
// (alternative names players might type) for every entity with an article.
// Cached per entity in .cache/text/<qid>.json.
//   npm run text [-- animals]
import { existsSync, readdirSync } from 'node:fs';
import { CATEGORIES } from './categories';
import type { RawEntity } from './fetch-wikidata';
import { getJson, pool, progress, readJson, writeJson } from './lib';

export interface TextEntry {
  text: string;
  redirects: string[];
}

const only = process.argv.slice(2);
const cats = CATEGORIES.filter((c) => (!only.length || only.includes(c.id)) && existsSync(`data/raw/${c.id}.json`));
const done = new Set(existsSync('.cache/text') ? readdirSync('.cache/text').map((f) => f.replace('.json', '')) : []);
const STOP = /\n==+ *(See also|References|Notes|Further reading|External links|Bibliography|Sources|Citations|Footnotes|Gallery) *==+/i;
const MAX_CHARS = 20000;

const todo: RawEntity[] = [];
for (const c of cats) for (const e of readJson<RawEntity[]>(`data/raw/${c.id}.json`, [])) if (e.title && !done.has(e.id)) todo.push(e);
const unique = [...new Map(todo.map((e) => [e.id, e])).values()];
console.log(`${unique.length} articles to fetch`);

const tick = progress('articles', unique.length, 250);
await pool(unique, 16, async (e) => {
  const params = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', redirects: '1', titles: e.title!,
    prop: 'extracts|redirects', explaintext: '1', exsectionformat: 'wiki', rdlimit: 'max', rdnamespace: '0', rdprop: 'title|fragment',
  });
  try {
    const json = await getJson(`https://en.wikipedia.org/w/api.php?${params}`);
    const page = json.query?.pages?.[0] ?? {};
    let text: string = page.extract ?? '';
    const stop = STOP.exec(text);
    if (stop) text = text.slice(0, stop.index);
    const redirects = (page.redirects ?? []).filter((r: any) => !r.fragment).map((r: any) => r.title as string);
    writeJson(`.cache/text/${e.id}.json`, { text: text.slice(0, MAX_CHARS), redirects } satisfies TextEntry);
  } catch (err) {
    console.warn(`  ! ${e.label}: ${(err as Error).message.slice(0, 100)}`);
  }
  tick();
});
