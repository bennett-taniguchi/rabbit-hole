import type { Entity } from './types';

/** Lowercase, strip accents, a leading "the", punctuation and a trailing "(disambiguation)". */
export function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s*\(.*\)$/, '')
    .replace(/&/g, ' and ')
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Typos allowed grow with length: none under 5 letters, 1 up to 8, then 2. */
const tolerance = (n: number) => (n < 5 ? 0 : n <= 8 ? 1 : 2);

export function names(e: Entity): string[] {
  return [e.name, ...e.alt];
}

export function matches(guess: string, e: Entity): boolean {
  const g = norm(guess);
  if (!g) return false;
  return names(e).some((n) => {
    const t = norm(n);
    return t === g || (t.length >= 5 && editDistance(g, t, tolerance(t.length)) <= tolerance(t.length));
  });
}

/** Indexes a pool of entities so a typed guess resolves to at most one of them. */
export class AnswerIndex {
  private exact = new Map<string, Entity>();
  constructor(private readonly pool: Entity[]) {
    // more popular entities claim shared names first ("Paris" → the city, not the Texas one)
    for (const e of [...pool].sort((a, b) => b.sl - a.sl)) for (const n of names(e)) {
      const k = norm(n);
      if (k && !this.exact.has(k)) this.exact.set(k, e);
    }
  }

  find(guess: string): Entity | null {
    const g = norm(guess);
    if (!g) return null;
    const hit = this.exact.get(g);
    if (hit) return hit;
    let best: Entity | null = null;
    let bestD = Infinity;
    for (const [k, e] of this.exact) {
      if (k.length < 5) continue;
      const tol = tolerance(k.length);
      const d = editDistance(g, k, tol);
      if (d <= tol && (d < bestD || (d === bestD && best && e.sl > best.sl))) {
        best = e;
        bestD = d;
      }
    }
    return best;
  }

  get size() {
    return this.pool.length;
  }
}
