// Step 3: Commons images. Looks up a 500px thumbnail and its author/license for every entity
// image, writes data/credits.json, and downloads the thumbnails to public/img/<qid>.<ext>.
// Commons only hosts freely licensed files; we keep the attribution it asks for.
//   npm run images [-- animals]   (add --no-download to only refresh credits)
import { createWriteStream, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { CATEGORIES } from './categories';
import type { RawEntity } from './fetch-wikidata';
import { UA, chunk, getJson, pool, progress, readJson, writeJson } from './lib';

export interface Credit {
  file: string;
  thumb: string;
  page: string;
  artist: string;
  license: string;
}

const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith('--'));
const download = !args.includes('--no-download');
const WIDTH = 500; // a standard Wikimedia thumbnail step, so it's served from cache

const cats = CATEGORIES.filter((c) => c.images && (!only.length || only.includes(c.id)) && existsSync(`data/raw/${c.id}.json`));
const files = new Map<string, string>(); // qid → file
for (const c of cats) for (const e of readJson<RawEntity[]>(`data/raw/${c.id}.json`, [])) if (e.image) files.set(e.id, e.image);

const INFO = '.cache/imageinfo.json';
const info = readJson<Record<string, Omit<Credit, 'file'> | null>>(INFO, {});
const need = [...new Set(files.values())].filter((f) => !(f in info));
console.log(`${files.size} entity images; ${need.length} files need metadata`);

const strip = (html = '') => html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
const tick = progress('metadata', Math.ceil(need.length / 50), 20);
await pool(chunk(need, 50), 3, async (batch) => {
  const params = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: String(WIDTH),
    iiextmetadatafilter: 'Artist|LicenseShortName', titles: batch.map((f) => `File:${f}`).join('|'),
  });
  const json = await getJson(`https://commons.wikimedia.org/w/api.php?${params}`);
  const byTitle = new Map<string, any>((json.query?.pages ?? []).map((p: any) => [p.title.replace(/^File:/, ''), p]));
  // the API normalizes titles (underscores → spaces, first letter upper-cased)
  const norm = new Map<string, string>((json.query?.normalized ?? []).map((n: any) => [n.from.replace(/^File:/, ''), n.to.replace(/^File:/, '')]));
  for (const f of batch) {
    const ii = byTitle.get(norm.get(f) ?? f)?.imageinfo?.[0];
    info[f] = ii
      ? { thumb: ii.thumburl ?? ii.url, page: ii.descriptionurl, artist: strip(ii.extmetadata?.Artist?.value) || 'Unknown', license: strip(ii.extmetadata?.LicenseShortName?.value) || 'see source' }
      : null;
  }
  tick();
});
writeJson(INFO, info);

const credits: Record<string, Credit> = readJson('data/credits.json', {});
for (const [qid, f] of files) if (info[f]) credits[qid] = { file: f, ...info[f]! };
writeJson('data/credits.json', credits);
console.log(`credits: ${Object.keys(credits).length}`);

if (download) {
  mkdirSync('public/img', { recursive: true });
  const have = new Set(readdirSync('public/img').map((f) => f.replace(/\.\w+$/, '')));
  const todo = [...files.keys()].filter((q) => credits[q] && !have.has(q));
  console.log(`downloading ${todo.length} thumbnails`);
  const dl = progress('images', todo.length, 250);
  let failed = 0;
  await pool(todo, 4, async (qid) => {
    const url = credits[qid].thumb;
    const ext = (/\.(jpe?g|png|gif|webp|svg)$/i.exec(url)?.[1] ?? 'jpg').toLowerCase().replace('jpeg', 'jpg');
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await fetch(url, { headers: { 'User-Agent': UA } }).catch(() => null);
      if (res?.ok && res.body) {
        await pipeline(Readable.fromWeb(res.body as any), createWriteStream(`public/img/${qid}.${ext}`));
        break;
      }
      if (attempt === 3) failed++;
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
    dl();
  });
  if (failed) console.log(`  ${failed} downloads failed (rerun to retry)`);
}
