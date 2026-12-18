// Step 1: members of every category (SPARQL), then their full entities (wbgetentities),
// parsed into facts using src/props.ts. Writes data/raw/<category>.json and data/labels.json.
// Everything is cached under .cache, so reruns only fetch what's new.
//   npm run fetch [-- animals cities]
import { CATEGORIES } from './categories';
import { PROPS, UNITS, UNIT_OF } from '../src/props';
import { chunk, getJson, pool, progress, readJson, sparql, writeJson } from './lib';

export interface RawEntity {
  id: string;
  label: string;
  desc: string;
  aliases: string[];
  title: string | null; // enwiki
  sl: number;
  groups: string[];
  image: string | null; // Commons file name
  facts: Record<string, (number | string | [number, number])[]>;
}

const only = process.argv.slice(2);
const cats = CATEGORIES.filter((c) => !only.length || only.includes(c.id));
const ENT_CACHE = '.cache/entities.json';
const entCache = readJson<Record<string, any>>(ENT_CACHE, {});
const unknownUnits = new Map<string, number>();

// ── members ──
async function members(spec: (typeof CATEGORIES)[number]) {
  const path = `.cache/members/${spec.id}.json`;
  const cached = readJson<Record<string, { sl: number; groups: string[] }> | null>(path, null);
  if (cached) return cached;
  const out: Record<string, { sl: number; groups: string[] }> = {};
  for (const q of spec.queries) {
    const t = Date.now();
    const rows = await sparql(`SELECT DISTINCT ?item ?sl WHERE { ${q.where} }`).catch((e) => {
      console.warn(`  ! ${spec.id}/${q.group}: ${(e as Error).message.slice(0, 120)}`);
      return [];
    });
    for (const r of rows) {
      const m = (out[r.item] ??= { sl: Number(r.sl), groups: [] });
      if (!m.groups.includes(q.group)) m.groups.push(q.group);
    }
    console.log(`  ${spec.id}/${q.group}: ${rows.length} (${Date.now() - t}ms)`);
  }
  writeJson(path, out);
  return out;
}

// ── entities ──
async function fetchEntities(ids: string[], props: string) {
  const todo = ids.filter((id) => !entCache[id]);
  const tick = progress('entities', Math.ceil(todo.length / 50), 20);
  // Big batches of large entities (countries) can come back as an error: split and retry.
  const get = async (batch: string[]): Promise<void> => {
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&languages=en&sitefilter=enwiki&props=${props}&ids=${batch.join('|')}`;
    const json = await getJson(url).catch(() => ({ error: true }));
    if (json.entities) {
      for (const [id, e] of Object.entries<any>(json.entities)) entCache[id] = compact(e);
      // redirected ids come back under their target id; remember both
      const all = Object.values<any>(json.entities);
      for (const id of batch) {
        if (entCache[id]) continue;
        const target = all.find((e) => e.redirects?.from === id);
        entCache[id] = target ? compact(target) : { label: null, claims: {} };
      }
    } else if (batch.length > 1) {
      await get(batch.slice(0, batch.length / 2));
      await get(batch.slice(batch.length / 2));
    } else console.warn(`  ! entity ${batch[0]} failed`);
  };
  await pool(chunk(todo, 50), 4, async (batch) => {
    await get(batch);
    tick();
  });
  writeJson(ENT_CACHE, entCache);
}

/** Keep only what we use: label, description, aliases, enwiki title, and best-rank claims we know. */
function compact(e: any) {
  const claims: Record<string, any[]> = {};
  for (const [pid, stmts] of Object.entries<any[]>(e.claims ?? {})) {
    if (!PROPS[pid] && pid !== 'P18' && pid !== 'P41') continue;
    const preferred = stmts.filter((s) => s.rank === 'preferred');
    const best = (preferred.length ? preferred : stmts.filter((s) => s.rank === 'normal')).map((s) => s.mainsnak).filter((s) => s.snaktype === 'value');
    if (best.length) claims[pid] = best.map((s) => s.datavalue);
  }
  return {
    label: e.labels?.en?.value ?? null,
    desc: e.descriptions?.en?.value ?? '',
    aliases: (e.aliases?.en ?? []).map((a: any) => a.value),
    title: e.sitelinks?.enwiki?.title ?? null,
    claims,
  };
}

function parseValue(pid: string, dv: any): number | string | [number, number] | null {
  const kind = PROPS[pid]?.kind;
  if (pid === 'P18' || pid === 'P41') return dv.value as string;
  if (kind === 'item') return dv.value?.id ?? null;
  if (kind === 'coord') return [dv.value.latitude, dv.value.longitude];
  if (kind === 'time') {
    const m = /^([+-])(\d+)-/.exec(dv.value.time);
    if (!m || dv.value.precision < 7) return null; // coarser than a century
    return (m[1] === '-' ? -1 : 1) * Number(m[2]);
  }
  if (kind === 'quantity') {
    const unitId = String(dv.value.unit).replace('http://www.wikidata.org/entity/', '');
    const u = unitId === '1' ? UNITS.Q199 : UNITS[unitId];
    if (!u) {
      unknownUnits.set(`${pid}:${unitId}`, (unknownUnits.get(`${pid}:${unitId}`) ?? 0) + 1);
      return null;
    }
    if (u[0] !== UNIT_OF[pid]) return null;
    const v = Number(dv.value.amount) * u[1];
    return Number.isFinite(v) && v > 0 ? v : null;
  }
  return null;
}

// ── run ──
const referenced = new Set<string>();
for (const spec of cats) {
  console.log(`${spec.label}`);
  const mem = await members(spec);
  const ids = Object.entries(mem).sort((a, b) => b[1].sl - a[1].sl).slice(0, spec.max).map(([id]) => id);
  await fetchEntities(ids, 'labels|descriptions|aliases|claims|sitelinks');
  const out: RawEntity[] = [];
  for (const id of ids) {
    const e = entCache[id];
    if (!e?.label) continue;
    const facts: RawEntity['facts'] = {};
    for (const [pid, dvs] of Object.entries<any[]>(e.claims)) {
      if (!PROPS[pid]) continue;
      const vals = dvs.map((dv) => parseValue(pid, dv)).filter((v) => v !== null) as RawEntity['facts'][string];
      if (vals.length) facts[pid] = vals;
      if (PROPS[pid].kind === 'item') for (const v of vals) referenced.add(v as string);
    }
    const img = e.claims[spec.imageProp ?? 'P18']?.[0]?.value ?? e.claims.P18?.[0]?.value ?? null;
    out.push({ id, label: e.label, desc: e.desc, aliases: e.aliases, title: e.title, sl: mem[id].sl, groups: mem[id].groups, image: spec.images ? img : null, facts });
  }
  writeJson(`data/raw/${spec.id}.json`, out);
  const withImg = out.filter((e) => e.image).length;
  console.log(`  → ${out.length} entities, ${withImg} with images, top: ${out.slice(0, 6).map((e) => e.label).join(', ')}`);
}

// Labels for everything facts point at (countries, authors, cuisines…).
const LABELS = 'data/labels.json';
const labels = readJson<Record<string, string>>(LABELS, {});
const missing = [...referenced].filter((id) => !(id in labels));
console.log(`Labels: ${missing.length} to fetch`);
const tick = progress('labels', Math.ceil(missing.length / 50), 50);
await pool(chunk(missing, 50), 4, async (batch) => {
  const json = await getJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&languages=en&props=labels&ids=${batch.join('|')}`);
  for (const id of batch) labels[id] = json.entities?.[id]?.labels?.en?.value ?? '';
  tick();
});
writeJson(LABELS, labels);
if (unknownUnits.size) console.log('Dropped values in unknown units:', [...unknownUnits].sort((a, b) => b[1] - a[1]).slice(0, 15));
