// Pulls Wikipedia data for every card: resolved article, intro extract,
// categories and (with --links) links between our cards' articles.
// Writes data/wiki.json. Everything is cached per card / per title in
// .cache/wiki, so editing data/wiki-titles.ts or adding cards only fetches what changed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CATEGORIES } from '../data/cards';
import { WIKI_TITLES } from '../data/wiki-titles';
import { slug } from '../src/engine/slug';

const API = 'https://en.wikipedia.org/w/api.php';
const UA = 'ConceptForge/0.1 (hobby word game; one-off build-time data script)';
const CACHE = '.cache/wiki';
mkdirSync(CACHE, { recursive: true });

export interface WikiEntry {
  title: string;
  url: string;
  extract: string;
  categories: string[];
  links: string[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function api(params: Record<string, string>): Promise<any> {
  const url = `${API}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', maxlag: '5', ...params })}`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA } });
    if (res.ok) {
      const json = await res.json();
      if (json.error?.code === 'maxlag' && attempt < 6) {
        await sleep(2000 * (attempt + 1));
        continue;
      }
      if (json.error) throw new Error(`${json.error.code}: ${json.error.info}`);
      await sleep(80);
      return json;
    }
    if (attempt >= 7) throw new Error(`HTTP ${res.status} for ${url}`);
    await sleep(1500 * 2 ** attempt);
  }
}

/** Runs a (possibly continued) batch query, merging page props by title. */
async function queryPages(titles: string[], params: Record<string, string>, batch = 50) {
  const pages = new Map<string, any>();
  for (let i = 0; i < titles.length; i += batch) {
    let cont: Record<string, string> | null = {};
    while (cont) {
      const r = await api({ ...params, titles: titles.slice(i, i + batch).join('|'), ...cont });
      for (const p of r.query?.pages ?? []) {
        const cur = pages.get(p.title) ?? {};
        for (const [k, v] of Object.entries(p)) {
          cur[k] = Array.isArray(v) && Array.isArray(cur[k]) ? [...cur[k], ...v] : (cur[k] ?? v);
        }
        pages.set(p.title, cur);
      }
      cont = r.continue ?? null;
    }
    process.stdout.write('.');
  }
  if (titles.length) process.stdout.write('\n');
  return pages;
}

/** A JSON map cache: only keys not yet present are computed. */
async function cachedMap<T>(name: string, keys: string[], fetchMissing: (missing: string[]) => Promise<Record<string, T>>) {
  const path = `${CACHE}/${name}.json`;
  const cache: Record<string, T> = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const missing = keys.filter((k) => !(k in cache));
  if (missing.length) {
    console.log(`${name}: fetching ${missing.length}`);
    const got = await fetchMissing(missing);
    for (const k of missing) cache[k] = got[k] ?? (null as T);
    writeFileSync(path, JSON.stringify(cache));
  }
  return cache;
}

const cards = CATEGORIES.flatMap((cat) => cat.cards.map(([name]) => ({ id: slug(name), name, cat })));
const candidate = (c: (typeof cards)[number]) => WIKI_TITLES[c.name] ?? c.name;

// ── 1. resolve article titles (keyed by "id|candidate" so mapping edits re-resolve) ──
const wanted = cards.filter((c) => WIKI_TITLES[c.name] !== null);
const resolveKey = (c: (typeof cards)[number]) => `${c.id}|${candidate(c)}`;
const resolvedCache = await cachedMap<string | null>('resolve', wanted.map(resolveKey), async (keys) => {
  const out: Record<string, string | null> = {};
  const chunkCards = wanted.filter((c) => keys.includes(resolveKey(c)));
  for (let i = 0; i < chunkCards.length; i += 50) {
    const chunk = chunkCards.slice(i, i + 50);
    const r = await api({ titles: chunk.map(candidate).join('|'), redirects: '1', prop: 'pageprops', ppprop: 'disambiguation' });
    const follow = (t: string) => {
      for (const n of r.query.normalized ?? []) if (n.from === t) t = n.to;
      for (const n of r.query.redirects ?? []) if (n.from === t) t = n.to;
      return t;
    };
    const pages = new Map<string, any>((r.query.pages ?? []).map((p: any) => [p.title, p]));
    for (const c of chunk) {
      const page = pages.get(follow(candidate(c)));
      const ok = page && !page.missing && !page.pageprops?.disambiguation;
      out[resolveKey(c)] = ok ? page.title : null;
      if (!ok) console.log(`  ✗ ${c.name} → "${candidate(c)}" is missing or a disambiguation page; add it to data/wiki-titles.ts`);
    }
  }
  return out;
});

const resolved: Record<string, string> = {};
for (const c of wanted) {
  const t = resolvedCache[resolveKey(c)];
  if (t) resolved[c.id] = t;
}
const titles = [...new Set(Object.values(resolved))];
const idsByTitle = new Map<string, string[]>();
for (const [id, t] of Object.entries(resolved)) idsByTitle.set(t, [...(idsByTitle.get(t) ?? []), id]);
console.log(`${titles.length} articles for ${cards.length} cards`);

// ── 2. per-title page data ──
const extracts = await cachedMap<string>('extracts', titles, async (missing) => {
  const pages = await queryPages(missing, { prop: 'extracts', exintro: '1', explaintext: '1', exsentences: '3', exlimit: '20' }, 20);
  return Object.fromEntries([...pages].map(([t, p]) => [t, p.extract ?? '']));
});

const categories = await cachedMap<string[]>('categories', titles, async (missing) => {
  const pages = await queryPages(missing, { prop: 'categories', clshow: '!hidden', cllimit: 'max' });
  return Object.fromEntries([...pages].map(([t, p]) => [t, (p.categories ?? []).map((c: any) => c.title.replace(/^Category:/, ''))]));
});

const redirects = await cachedMap<string[]>('redirects', titles, async (missing) => {
  const pages = await queryPages(missing, { prop: 'redirects', rdnamespace: '0', rdlimit: 'max', rdprop: 'title' });
  return Object.fromEntries([...pages].map(([t, p]) => [t, (p.redirects ?? []).map((r: any) => r.title)]));
});

// Raw outgoing links are cached unfiltered so new cards can match old articles.
// Slow via the live API (~1 request per 500 links), so opt-in with --links.
const rawLinks: Record<string, string[]> = process.argv.includes('--links')
  ? await cachedMap<string[]>('links-raw', titles, async (missing) => {
      const pages = await queryPages(missing, { prop: 'links', plnamespace: '0', pllimit: 'max' });
      return Object.fromEntries([...pages].map(([t, p]) => [t, (p.links ?? []).map((l: any) => l.title)]));
    })
  : {};

// Every title (canonical or redirect) that means one of our articles.
const aliasToTitle = new Map<string, string>();
for (const t of titles) {
  aliasToTitle.set(t, t);
  for (const r of redirects[t] ?? []) aliasToTitle.set(r, t);
}

// ── 3. assemble ──
const out: Record<string, WikiEntry> = {};
for (const c of cards) {
  const title = resolved[c.id];
  if (!title) continue;
  const linkedTitles = new Set((rawLinks[title] ?? []).map((l) => aliasToTitle.get(l)).filter((t): t is string => !!t && t !== title));
  const entry: WikiEntry = {
    title,
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
    extract: extracts[title] ?? '',
    categories: categories[title] ?? [],
    links: [...linkedTitles].flatMap((t) => idsByTitle.get(t) ?? []).filter((id) => id !== c.id),
  };
  out[c.id] = entry;
}

writeFileSync('data/wiki.json', JSON.stringify(out, null, 1));
const linkCount = Object.values(out).reduce((n, e) => n + e.links.length, 0);
console.log(`Wrote data/wiki.json: ${Object.keys(out).length} articles, ${linkCount} card→card links`);
