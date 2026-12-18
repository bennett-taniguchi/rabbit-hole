// Step 4: raw Wikidata + Wikipedia text + Commons credits → public/data/<category>.json.
//  - answers: label + Wikidata aliases + Wikipedia redirects
//  - groups: the query a member came from, plus shared values of `groupBy` properties
//  - facts: one value per quantity/time (largest for sizes), labels for items, derived ages
//  - clues: article sentences with every name variant blanked out, ordered from vague to
//    specific by how rare their words are within the category (no hand or LLM labeling)
//   npm run build-data
import { existsSync, readdirSync } from 'node:fs';
import { CATEGORIES } from './categories';
import type { RawEntity } from './fetch-wikidata';
import type { TextEntry } from './fetch-text';
import type { Credit } from './fetch-images';
import { readJson, writeJson } from './lib';
import { PROPS, TAKE_MAX } from '../src/props';
import type { CategoryData, CategoryIndex, Entity, FactValue } from '../src/types';
import { norm } from '../src/match';
import { groupLabel, splitGroup } from '../src/data';

const MIN_GROUP = 5;
const CLUES = 10;
const labels = readJson<Record<string, string>>('data/labels.json', {});
const credits = readJson<Record<string, Credit>>('data/credits.json', {});
const views = readJson<Record<string, number>>('.cache/views.json', {});
/** The date an entity is placed at for the year filter, most specific first. */
const YEAR_PROPS = ['P585', 'P580', 'P577', 'P575', 'P571', 'P1619', 'P619', 'P569'];
/** Categories whose dates aren't historical years: species descriptions, in-story birthdays. */
const UNDATED = new Set(['animals', 'dinosaurs', 'characters']);
const THIS_YEAR = new Date().getFullYear();
const TIERS = ['easy', 'medium', 'hard', 'expert'] as const;
const localImg = new Map((existsSync('public/img') ? readdirSync('public/img') : []).map((f) => [f.replace(/\.\w+$/, ''), `img/${f}`]));

/** Extra subcategories read from descriptions, for categories Wikidata doesn't structure well. */
const DESC_GROUPS: Record<string, [RegExp, string][]> = {
  dinosaurs: [
    [/\bTriassic\b/i, 'Triassic dinosaurs'], [/\bJurassic\b/i, 'Jurassic dinosaurs'], [/\bCretaceous\b/i, 'Cretaceous dinosaurs'],
    [/theropod/i, 'Theropods'], [/sauropod/i, 'Sauropods'], [/ornithopod/i, 'Ornithopods'], [/ceratops(ian|id)/i, 'Ceratopsians'],
    [/ankylosaur/i, 'Ankylosaurs'], [/stegosaur/i, 'Stegosaurs'], [/hadrosaur/i, 'Hadrosaurs'], [/pachycephalosaur/i, 'Pachycephalosaurs'],
  ],
};

/** Members to leave out, by their instance-of labels: "discovered" dates also pull in moons and stars. */
const DROP: Record<string, RegExp> = {
  inventions: /\b(moon|satellite|star|galaxy|constellation|planet|asteroid|comet|nebula|quasar|pulsar|cluster|source|H II region|near-Earth object|astronomical|exoplanet|dwarf)\b/i,
};

/** Official names that read badly in questions ("foods from People's Republic of China"). */
const SHORT_NAMES: Record<string, string> = {
  "People's Republic of China": 'China', 'Kingdom of the Netherlands': 'Netherlands', 'Republic of Ireland': 'Ireland',
  'Kingdom of Denmark': 'Denmark', 'State of Palestine': 'Palestine', 'Kingdom of Italy': 'Italy', 'Kingdom of Great Britain': 'Great Britain',
  'Kingdom of England': 'England', 'Kingdom of France': 'France', 'Kingdom of Portugal': 'Portugal', 'Kingdom of Spain': 'Spain',
  'Russian Empire': 'Russia', 'Empire of Japan': 'Japan', 'Kingdom of Prussia': 'Prussia', 'Kingdom of Hungary': 'Hungary',
};

const STOPWORDS = new Set(
  'that this with from were which their also have been they there these into than when where while after before about other such more most some many only over under between during through first known used being would could called later became both each including until since being them then those very well'.split(' '),
);

const index: CategoryIndex[] = [];
for (const spec of CATEGORIES) {
  const raw = readJson<RawEntity[] | null>(`data/raw/${spec.id}.json`, null);
  if (!raw) continue;
  const texts = new Map<string, TextEntry>();
  for (const e of raw) {
    const t = readJson<TextEntry | null>(`.cache/text/${e.id}.json`, null);
    if (t) texts.set(e.id, t);
  }

  // Sentences per entity, then document frequencies across the category.
  const sentences = new Map(raw.map((e) => [e.id, splitSentences(texts.get(e.id)?.text ?? '')]));
  const df = new Map<string, number>();
  for (const ss of sentences.values()) for (const w of new Set(ss.flatMap((x) => words(x.s)))) df.set(w, (df.get(w) ?? 0) + 1);
  const idf = (w: string) => Math.log(raw.length / (1 + (df.get(w) ?? 0)));

  const drop = DROP[spec.id];
  const kept = drop ? raw.filter((e) => !(resolveFacts(e.facts).P31 ?? []).some((t) => drop.test(String(t)))) : raw;
  const entities: Entity[] = kept.map((e) => {
    const alt = cleanAlts(e, texts.get(e.id)?.redirects ?? []);
    const facts = resolveFacts(e.facts);
    const order = spec.queries.map((q) => q.group);
    const queryGroups = [...e.groups].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    const groups = spec.queries.length > 1 ? (spec.exclusive ? queryGroups.slice(0, 1) : queryGroups) : [];
    for (const pid of spec.groupBy ?? []) for (const v of facts[pid] ?? []) groups.push(`${PROPS[pid].name}: ${v}`);
    const lead = `${e.desc} ${(sentences.get(e.id) ?? []).filter((x) => x.intro).map((x) => x.s).join(' ')}`;
    for (const [re, label] of DESC_GROUPS[spec.id] ?? []) if (re.test(lead)) groups.push(label);
    const credit = credits[e.id];
    const found = UNDATED.has(spec.id) ? undefined : (YEAR_PROPS.map((pid) => facts[pid]?.[0]).find((v) => typeof v === 'number') as number | undefined);
    const year = found !== undefined && found <= THIS_YEAR ? found : undefined;
    return {
      id: e.id,
      name: e.label,
      desc: e.desc,
      alt,
      sl: e.sl,
      pv: views[e.id] ?? 0,
      tier: 'expert',
      ...(year !== undefined ? { year } : {}),
      ...(e.image && credit ? { img: localImg.get(e.id) ?? credit.thumb, credit: [credit.artist, credit.license, credit.page] as [string, string, string] } : {}),
      groups,
      facts,
      clues: pickClues(sentences.get(e.id) ?? [], e.label, alt, e.desc, idf),
    };
  });

  // Difficulty: quartiles of page views within the category, most viewed = easy.
  const byViews = [...entities].sort((a, b) => b.pv - a.pv);
  byViews.forEach((e, i) => (e.tier = TIERS[Math.min(3, Math.floor((i * 4) / byViews.length))]));

  // Keep groups with enough members to play with; drop the rest from entities.
  const counts = new Map<string, number>();
  for (const e of entities) for (const g of e.groups) counts.set(g, (counts.get(g) ?? 0) + 1);
  for (const e of entities) e.groups = [...new Set(e.groups)].filter((g) => counts.get(g)! >= MIN_GROUP);
  const groups = Object.fromEntries([...counts].filter(([, n]) => n >= MIN_GROUP).sort((a, b) => b[1] - a[1]));

  const phrases = Object.fromEntries(Object.keys(groups).map((g) => [g, phrase(g, spec.noun[1])]));

  const data: CategoryData = { id: spec.id, label: spec.label, noun: spec.noun, images: spec.images, groups, phrases, entities };
  writeJson(`public/data/${spec.id}.json`, data);
  const years = entities.flatMap((e) => (e.year === undefined ? [] : [e.year]));
  // the home screen's tile picture: the entry in the most Wikipedias (lasting fame, not news)
  const cover = spec.images ? [...entities].sort((a, b) => b.sl - a.sl).find((e) => e.img?.startsWith('img/'))?.img : undefined;
  index.push({ id: spec.id, label: spec.label, images: spec.images, count: entities.length, ...(cover ? { cover } : {}), ...(years.length ? { minYear: Math.min(...years), maxYear: Math.max(...years) } : {}) });
  const withClues = entities.filter((e) => e.clues.length >= 5).length;
  console.log(`${spec.id.padEnd(11)} ${entities.length} entities · ${entities.filter((e) => e.img).length} images · ${withClues} with ≥5 clues · ${Object.keys(groups).length} groups`);
}
writeJson('public/data/index.json', index);

// ───────────── helpers ─────────────

/** "Country: Japan" → "cities in Japan"; query and description groups are already plural nouns. */
function phrase(g: string, nouns: string): string {
  const { prop, value } = splitGroup(g);
  // lowercase the first letter unless it starts with a proper name ("Cretaceous dinosaurs")
  if (!prop) return /^(Triassic|Jurassic|Cretaceous)\b/.test(g) ? g : g[0].toLowerCase() + g.slice(1);
  // genres that already name the medium: "horror film" → "horror films", not "horror film films and shows"
  if (prop === 'Genre') return /\b(film|novel|album|song|game|play|comedy|drama)$/.test(value) ? `${value}s` : /\bseries$/.test(value) ? value : `${value} ${nouns}`;
  return `${nouns} ${groupLabel(g)}`;
}

function resolveFacts(raw: RawEntity['facts']): Record<string, FactValue[]> {
  const out: Record<string, FactValue[]> = {};
  for (const [pid, vals] of Object.entries(raw)) {
    const kind = PROPS[pid]?.kind;
    if (kind === 'item') {
      const ls = [...new Set(vals.map((v) => labels[v as string]).filter((l) => l && !/^Q\d+$/.test(l)).map((l) => SHORT_NAMES[l] ?? l))];
      if (ls.length) out[pid] = ls;
    } else if (kind === 'quantity') {
      out[pid] = [TAKE_MAX.has(pid) ? Math.max(...(vals as number[])) : (vals[0] as number)];
    } else if (kind === 'time') {
      out[pid] = [Math.min(...(vals as number[]))];
    } else if (kind === 'coord') {
      out[pid] = [vals[0]];
    }
  }
  const born = out.P569?.[0] as number | undefined;
  const died = out.P570?.[0] as number | undefined;
  if (born !== undefined && died !== undefined && died > born && died - born < 120) out.AGE = [died - born];
  const start = out.P580?.[0] as number | undefined;
  const end = out.P582?.[0] as number | undefined;
  if (start !== undefined && end !== undefined && end >= start) out.DURATION = [Math.max(end - start, 1)];
  return out;
}

function cleanAlts(e: RawEntity, redirects: string[]): string[] {
  const seen = new Set([norm(e.label)]);
  const out: string[] = [];
  const stripped = e.label.replace(/\s*\(.*\)$/, '');
  for (const a of [stripped, e.title?.replace(/\s*\(.*\)$/, '') ?? '', ...e.aliases, ...redirects]) {
    const n = norm(a);
    if (!n || n.length < 2 || a.length > 50 || a.includes(':') || seen.has(n)) continue;
    seen.add(n);
    out.push(a);
  }
  return out.slice(0, 40);
}

interface Sentence {
  s: string;
  /** from the opening paragraphs, before the first section heading */
  intro: boolean;
}

function splitSentences(text: string): Sentence[] {
  const out: Sentence[] = [];
  let intro = true;
  for (const line of text.split('\n')) {
    if (/^==/.test(line.trim())) {
      intro = false;
      continue;
    }
    for (const s of line.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z"“(])/)) {
      const t = s.trim();
      if (t.length >= 50 && t.length <= 260 && !/[{}=]|\^|displaystyle/.test(t) && whole(t)) out.push({ s: t, intro });
    }
  }
  return out;
}

/** A complete sentence: capital or quote first, sentence punctuation last, brackets balanced, no IPA. */
function whole(s: string): boolean {
  const count = (re: RegExp) => s.match(re)?.length ?? 0;
  return /^["“(]?\p{Lu}/u.test(s) && /[.!?]["”)]?$/.test(s) && count(/\(/g) === count(/\)/g) && count(/\[/g) === count(/\]/g) && !/[ʂɣɔəɪʊæʃʒθðŋ˨˩ˈ]/.test(s);
}

function words(s: string) {
  return (s.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !STOPWORDS.has(w));
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Clues, vaguest first: body sentences ordered by how rare their words are in the category,
 * then the Wikidata description, then the opening paragraph ending with its first sentence
 * (which defines the subject). Every name variant is blanked out.
 */
function pickClues(ss: Sentence[], label: string, alt: string[], desc: string, idf: (w: string) => number): string[] {
  // whole names and aliases; single words only from the main name (alias words like "Three" are too common)
  const base = label.replace(/\s*\(.*\)$/, '');
  const labelWords = base.split(/[\s,]+/).filter((t) => t.length >= 5 && /^\p{Lu}/u.test(t));
  // alternatives were deduplicated ignoring accents, so blank out both forms: Saïgon and Saigon
  const plain = (v: string) => v.normalize('NFD').replace(/\p{M}/gu, '');
  const variants = [...new Set([label, base, ...alt].flatMap((v) => [v, plain(v)]))].filter((v) => v.length >= 3).sort((a, b) => b.length - a.length);
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${variants.map(escapeRe).join('|')})(?:e?s|'s)?(?![\\p{L}\\p{N}])`, 'giu');
  // words of the main name also hide their derived forms: Japan → Japanese
  const stems = labelWords.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${labelWords.map(escapeRe).join('|')})\\p{L}*`, 'giu') : null;
  const redact = (s: string) => {
    const r = s.replace(re, '___');
    return stems ? r.replace(stems, '___') : r;
  };
  const ok = (s: string) => (s.match(/___/g)?.length ?? 0) <= 2 && s.replace(/___/g, '').trim().length > 30;

  const intro = ss.filter((x) => x.intro).map((x) => redact(x.s)).filter(ok).slice(0, 3).reverse();
  const body = ss
    .filter((x) => !x.intro)
    .map((x) => {
      const r = redact(x.s);
      const ws = words(r).map(idf).sort((a, b) => b - a);
      return { s: r, score: ws.length ? ws.slice(0, 4).reduce((a, b) => a + b, 0) / Math.min(4, ws.length) : 0 };
    })
    .filter((x) => ok(x.s))
    .sort((a, b) => a.score - b.score);
  const want = CLUES - intro.length - 1;
  const spread: string[] = [];
  if (body.length <= want) spread.push(...body.map((x) => x.s));
  else for (let k = 0; k < want; k++) spread.push(body[Math.round((k * (body.length - 1)) / Math.max(1, want - 1))].s);
  const d = desc && redact(desc) !== '___' ? [`In short: ${redact(desc)}.`] : [];
  return [...new Set([...spread, ...d, ...intro])];
}
