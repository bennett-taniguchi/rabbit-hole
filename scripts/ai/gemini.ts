// Minimal Gemini (Google AI Studio) client for offline data generation.
//  - key from .env (GEMINI_API_KEY), sent as a header, never logged
//  - JSON output constrained by a response schema
//  - every response cached in .cache/ai by a hash of (model, prompt, schema, options),
//    so reruns and resumed jobs cost nothing
//  - paced to GEMINI_RPM requests/minute with retry + backoff on 429/5xx
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const CACHE = '.cache/ai';
mkdirSync(CACHE, { recursive: true });

function loadEnv() {
  if (!existsSync('.env')) return;
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
loadEnv();

export const MODEL = process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite';
const RPM = Number(process.env.GEMINI_RPM ?? 15);
const BASE = 'https://generativelanguage.googleapis.com/v1beta';

function key() {
  const k = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY ?? process.env.GOOGLE_AI_STUDIO_KEY ?? process.env.google_ai_studio_key;
  if (!k) throw new Error('No GEMINI_API_KEY. Add a line `GEMINI_API_KEY=your-key` to .env in the project root.');
  return k;
}

export const usage = { requests: 0, cached: 0, inputTokens: 0, outputTokens: 0 };

let nextSlot = 0;
async function pace() {
  const gap = 60000 / RPM;
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  nextSlot = Math.max(now, nextSlot) + gap;
  if (wait) await new Promise((r) => setTimeout(r, wait));
}

export async function listModels(): Promise<{ name: string; inputTokenLimit?: number; supportedGenerationMethods?: string[] }[]> {
  const out = [];
  let pageToken = '';
  do {
    const res = await fetch(`${BASE}/models?pageSize=200${pageToken ? `&pageToken=${pageToken}` : ''}`, { headers: { 'x-goog-api-key': key() } });
    if (!res.ok) throw new Error(`listModels HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const json = await res.json();
    out.push(...(json.models ?? []));
    pageToken = json.nextPageToken ?? '';
  } while (pageToken);
  return out;
}

export interface GenOptions {
  temperature?: number;
  /** distinguishes otherwise-identical calls (e.g. independent votes) in the cache */
  tag?: string;
  model?: string;
}

/** One JSON generation call; cached. Returns the parsed object. */
export async function generateJson<T>(prompt: string, schema: object, opts: GenOptions = {}): Promise<T> {
  const model = opts.model ?? MODEL;
  const temperature = opts.temperature ?? 0.2;
  const hash = createHash('sha256').update(JSON.stringify([model, prompt, schema, temperature, opts.tag ?? ''])).digest('hex').slice(0, 24);
  const path = `${CACHE}/${hash}.json`;
  if (existsSync(path)) {
    usage.cached++;
    return JSON.parse(readFileSync(path, 'utf8'));
  }
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature, responseMimeType: 'application/json', responseSchema: schema },
  };
  for (let attempt = 0; ; attempt++) {
    await pace();
    const res = await fetch(`${BASE}/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': key(), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const json = await res.json();
      usage.requests++;
      usage.inputTokens += json.usageMetadata?.promptTokenCount ?? 0;
      usage.outputTokens += json.usageMetadata?.candidatesTokenCount ?? 0;
      const text = json.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('') ?? '';
      try {
        const parsed = JSON.parse(text) as T;
        writeFileSync(path, JSON.stringify(parsed));
        return parsed;
      } catch {
        if (attempt >= 2) throw new Error(`Model returned invalid JSON: ${text.slice(0, 200)}`);
        continue;
      }
    }
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= 6) throw new Error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 400)}`);
    const retryAfter = Number(res.headers.get('retry-after')) || 0;
    await new Promise((r) => setTimeout(r, Math.max(retryAfter * 1000, 2000 * 2 ** attempt)));
  }
}

/** Runs tasks with limited concurrency (pacing still applies). */
export async function pool<T, R>(items: T[], concurrency: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

export function usageLine() {
  return `${usage.requests} requests (${usage.cached} cached), ${usage.inputTokens} in / ${usage.outputTokens} out tokens`;
}
