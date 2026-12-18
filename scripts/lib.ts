// Shared helpers for the data scripts: polite HTTP (User-Agent, retries, Retry-After),
// a concurrency pool, and small JSON cache utilities.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const UA = 'WikiTrivia/0.1 (hobby trivia game; https://github.com/bennett-taniguchi)';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function getJson<T = any>(url: string, init: RequestInit = {}): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...(init.headers ?? {}) } }).catch((e) => e as Error);
    if (!(res instanceof Error) && res.ok) return (await res.json()) as T;
    const status = res instanceof Error ? 0 : res.status;
    if (attempt >= 6 || (status >= 400 && status < 500 && status !== 429)) {
      throw new Error(`GET ${url.slice(0, 160)} → ${res instanceof Error ? res.message : status}`);
    }
    const retryAfter = res instanceof Error ? 0 : Number(res.headers.get('retry-after')) || 0;
    await sleep(Math.max(retryAfter * 1000, 1000 * 2 ** attempt));
  }
}

export async function sparql(where: string): Promise<Record<string, string>[]> {
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(where)}`;
  const json = await getJson(url, { headers: { Accept: 'application/sparql-results+json' } });
  return json.results.bindings.map((b: Record<string, { value: string }>) =>
    Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value.replace('http://www.wikidata.org/entity/', '')])),
  );
}

/** Runs fn over items with at most n in flight; results keep input order. */
export async function pool<T, R>(items: T[], n: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

export function chunk<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

export function readJson<T>(path: string, fallback: T): T {
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : fallback;
}

export function writeJson(path: string, data: unknown, pretty = false) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, pretty ? 1 : undefined));
}

/** Simple progress line every `every` items. */
export function progress(label: string, total: number, every = 200) {
  let n = 0;
  const t0 = Date.now();
  return () => {
    n++;
    if (n % every === 0 || n === total) console.log(`  ${label} ${n}/${total} · ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  };
}

/**
 * Reads KEY=value lines from .env (process environment wins) and returns the named keys,
 * exiting with a clear message if any are missing. Values are never printed.
 */
export function loadEnv<K extends string>(keys: K[]): Record<K, string> {
  const file: Record<string, string> = {};
  if (existsSync('.env')) {
    for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (m) file[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2');
    }
  }
  const out = {} as Record<K, string>;
  const missing: string[] = [];
  for (const k of keys) {
    const v = process.env[k] || file[k];
    if (v) out[k] = v;
    else missing.push(k);
  }
  if (missing.length) {
    console.error(`Missing in .env: ${missing.join(', ')} (see .env.example)`);
    process.exit(1);
  }
  return out;
}
