import './style.css';
import './polish.css';
import { loadCategory, loadIndex } from './data';
import { dayCategories, loadDay, todayKey } from './daily';
import { TIERS, allows, applyFilters, defaultFilters, loadFilters, parseYear, rangeSet, saveFilters, showYear, yearBounds, type Filters } from './filters';
import { Rng } from './rng';
import type { CategoryData, CategoryIndex } from './types';
import { countUp, h, icon } from './ui';
import type { Mode, Round, RoundResult } from './modes/types';
import { topN } from './modes/topn';
import { higherLower } from './modes/higherlower';
import { timeline } from './modes/timeline';
import { connections } from './modes/connections';
import { realFake } from './modes/realfake';
import { oddOne } from './modes/oddone';
import { noMatch } from './modes/nomatch';
import { reveal } from './modes/reveal';
import { closeness } from './modes/closeness';
import { world } from './modes/world';
import { yearGuess } from './modes/yearguess';
import { matchUp } from './modes/matchup';
import { sortIt } from './modes/sortit';

/** The easier, tile-based games: shown up front and used by shows. */
const FEATURED: Mode[] = [reveal, connections, world, matchUp, sortIt, yearGuess, oddOne];
/** Harder games, tucked under "More games" and only played on purpose. */
const MORE: Mode[] = [closeness, topN, noMatch, higherLower, timeline, realFake];
const MODES: Mode[] = [...FEATURED, ...MORE];
const ROUNDS = 6;
/** The Daily Show's rounds, all from today's date in history. */
const DAILY_PLAN: [Mode, 'events' | 'people'][] = [
  [yearGuess, 'events'], [sortIt, 'people'], [reveal, 'people'], [matchUp, 'people'], [sortIt, 'events'], [yearGuess, 'people'],
];
const BEST_KEY = 'rh-best-v1';
const SIDEBAR_KEY = 'rh-sidebar-v1';

const app = document.getElementById('app')!;
let index: CategoryIndex[] = [];
let filters: Filters;

function screen(...children: (Node | string)[]) {
  app.replaceChildren(...children);
  window.scrollTo(0, 0);
}

function readBest(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}');
  } catch {
    return {};
  }
}

function saveBest(key: string, score: number) {
  try {
    const best = readBest();
    if (score > (best[key] ?? 0)) localStorage.setItem(BEST_KEY, JSON.stringify({ ...best, [key]: score }));
  } catch {
    /* storage unavailable */
  }
}

// ───────────── home ─────────────

function home() {
  const best = readBest();
  const now = new Date();
  const today = `${now.getFullYear()}-${todayKey(now)}`;
  const monthDay = now.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const status = h('p.filter-status');
  const playable: HTMLButtonElement[] = [];
  const track = (b: HTMLButtonElement) => (playable.push(b), b);
  const refresh = () => {
    saveFilters(filters);
    const problem = filterProblem();
    // the sidebar already shows the active filters; this line only speaks up when nothing can be played
    status.textContent = problem ?? '';
    status.classList.toggle('warn', !!problem);
    for (const b of playable) b.disabled = !!problem;
    // deselected categories stay playable when picked directly, just dimmed
    for (const b of main.querySelectorAll<HTMLElement>('.cat')) b.classList.toggle('off', !filters.cats.includes(b.dataset.cat!));
  };
  const modeBtn = (m: Mode) =>
    track(h('button.mode', { onclick: () => runShow({ seed: String(Math.random()), key: `mode-${m.id}`, mode: m.id }) },
      icon(m.id, 'mode-icon'), h('span.mode-text', null, h('b', null, m.name), h('span', null, m.blurb))));
  const main = h('div.home', null,
    h('header.hero', null, h('div.eyebrow', null, 'A trivia show built from Wikipedia'), h('h1', null, 'Rabbit Hole'), h('p', null, 'Pick a game, a category, or today in history.')),
    h('h2', null, 'Games'),
    h('section.modes', null, ...FEATURED.map(modeBtn)),
    h('section.play', null,
      h('button.show-btn.primary', { onclick: () => runShow({ seed: `daily-${today}`, key: `daily-${today}`, daily: true }) },
        h('small.kicker', null, `On this day · ${monthDay}`), h('b', null, 'Daily Show'),
        h('span', null, `Events, birthdays and deaths from ${monthDay} in history. Same for everyone${best[`daily-${today}`] ? ` · your score ${best[`daily-${today}`]}` : ''}`)),
      track(h('button.show-btn', { onclick: () => runShow({ seed: String(Math.random()), key: 'quick' }) },
        h('small.kicker', null, 'Six rounds'), h('b', null, 'Quick Show'), h('span', null, `Your categories, mixed${best.quick ? ` · best ${best.quick}` : ''}`))),
    ),
    status,
    h('h2', null, 'Categories'),
    h('section.cats', null,
      ...index.map((c, k) =>
        track(h(`button.cat${c.cover ? '.has-cover' : ''}`, {
          'data-cat': c.id,
          // categories without pictures get a color of their own instead
          style: c.cover ? `--cover: url("${c.cover}")` : `--hue: ${Math.round((k * 137.5) % 360)}`,
          onclick: () => runShow({ seed: String(Math.random()), key: `cat-${c.id}`, category: c.id }),
        },
          h('span.cat-text', null, h('b', null, c.label), h('span', null, `${c.count.toLocaleString('en-US')} entries${best[`cat-${c.id}`] ? ` · best ${best[`cat-${c.id}`]}` : ''}`)))),
      ),
    ),
    h('details.more', null, h('summary', null, 'More games (harder)'), h('section.modes', null, ...MORE.map(modeBtn))),
    h('footer', null,
      'Text from Wikipedia (CC BY-SA 4.0) and Wikidata (CC0). Pictures from Wikimedia Commons; each shows its author and license. ',
      h('a', { href: 'https://github.com/bennett-taniguchi', target: '_blank', rel: 'noopener' }, 'About'),
    ),
  );
  screen(h('div.layout', null, sidebar(refresh), main));
  refresh();
}

// ───────────── filters sidebar ─────────────

function filterProblem(): string | null {
  if (!filters.tiers.length) return 'Pick at least one difficulty to play.';
  if (!filters.cats.length) return 'Pick at least one category to play.';
  if (filters.from !== null && filters.to !== null && filters.from > filters.to) return 'The “from” year is after the “to” year.';
  return null;
}

/** Short labels for the active filters, shown down the collapsed sidebar. */
function filterChips(): string[] {
  const [lo, hi] = yearBounds(index);
  const out: string[] = [];
  if (rangeSet(filters)) out.push(`${showYear(filters.from ?? lo)}–${showYear(filters.to ?? hi)}`);
  if (filters.tiers.length < TIERS.length) out.push(filters.tiers.length ? TIERS.filter((t) => filters.tiers.includes(t.id)).map((t) => t.label).join(' · ') : 'No difficulty');
  if (filters.cats.length < index.length) out.push(`${filters.cats.length} of ${index.length} categories`);
  return out.length ? out : ['Everything'];
}

function sidebar(onChange: () => void): HTMLElement {
  const [lo, hi] = yearBounds(index);
  const chipsEl = h('span.side-chips');
  const changed = () => {
    chipsEl.replaceChildren(...filterChips().map((c) => h('span.side-chip', null, c)));
    onChange();
  };
  let open = false;
  try {
    const saved = localStorage.getItem(SIDEBAR_KEY);
    if (saved) open = saved === 'open';
  } catch {
    /* storage unavailable */
  }

  // years: blank or the default value means "no limit" on that side
  const yearError = h('p.side-error');
  const yearInput = (which: 'from' | 'to', fallback: number) => {
    const current = filters[which];
    const input = h('input.year', { value: showYear(current ?? fallback), 'aria-label': which === 'from' ? 'From year' : 'To year', spellcheck: 'false', autocomplete: 'off' });
    input.addEventListener('change', () => {
      const y = parseYear(input.value);
      const bad = y === 'invalid';
      input.classList.toggle('bad', bad);
      yearError.textContent = bad ? `“${input.value}” isn't a year. Try 1850, 500 BC or -500.` : '';
      if (bad) return;
      filters[which] = y === null || y === fallback ? null : y;
      input.value = showYear(y ?? fallback);
      changed();
    });
    return input;
  };
  const undated = h('input', { type: 'checkbox', checked: filters.undated });
  undated.addEventListener('change', () => {
    filters.undated = undated.checked;
    changed();
  });

  // difficulty
  const tierChips = TIERS.map((t) => {
    const chip = h('button.chip', { type: 'button', 'aria-pressed': String(filters.tiers.includes(t.id)) }, t.label);
    chip.addEventListener('click', () => {
      const on = !filters.tiers.includes(t.id);
      filters.tiers = TIERS.map((x) => x.id).filter((x) => (x === t.id ? on : filters.tiers.includes(x)));
      chip.setAttribute('aria-pressed', String(on));
      changed();
    });
    return chip;
  });

  // categories
  const boxes = index.map((c) => {
    const box = h('input', { type: 'checkbox', checked: filters.cats.includes(c.id) });
    box.addEventListener('change', () => {
      filters.cats = index.map((x) => x.id).filter((id) => (id === c.id ? box.checked : filters.cats.includes(id)));
      changed();
    });
    return h('label.check', null, box, h('span', null, c.label));
  });
  const setAll = (on: boolean) => {
    for (const label of boxes) label.querySelector('input')!.checked = on;
    filters.cats = on ? index.map((c) => c.id) : [];
    changed();
  };

  const chev = h('span.side-chev', { 'aria-hidden': 'true' }, '«');
  const toggleBtn = h('button.side-toggle', { type: 'button', onclick: () => toggle(!open) }, chev, h('span.side-title', null, 'Filters'), chipsEl);
  const aside = h('aside.side', { 'aria-label': 'Filters' },
    toggleBtn,
    h('div.side-body', null,
      h('section.side-sec', null,
        h('h3', null, 'Years',
          h('span.help', { tabindex: '0', role: 'note', 'aria-label': 'How to type years' }, '?',
            h('span.tip', null, 'Years count as AD unless you say otherwise, so 1850 means AD 1850. For BC, add BC or use a minus sign: 500 BC or -500. “AD 800”, “800 AD” and “800 CE” all work too.'))),
        h('div.year-row', null, h('label', null, h('span', null, 'From'), yearInput('from', lo)), h('label', null, h('span', null, 'To'), yearInput('to', hi))),
        yearError,
        h('label.check', null, undated, h('span', null, 'Include entries without a date (most animals, foods and characters)')),
      ),
      h('section.side-sec', null,
        h('h3', null, 'Difficulty'),
        h('div.chips', null, ...tierChips),
        h('p.side-note', null, 'Ranked by Wikipedia page views: Easy is the most-viewed quarter of each category, Expert the least.'),
      ),
      h('section.side-sec', null,
        h('h3', null, 'Categories', h('span.side-links', null, h('button.link', { type: 'button', onclick: () => setAll(true) }, 'All'), h('button.link', { type: 'button', onclick: () => setAll(false) }, 'None'))),
        h('div.cat-checks', null, ...boxes),
      ),
      h('button.btn.reset', { type: 'button', onclick: () => ((filters = defaultFilters(index)), home()) }, 'Reset filters'),
    ),
  );
  function toggle(to: boolean) {
    open = to;
    aside.classList.toggle('closed', !open);
    toggleBtn.setAttribute('aria-expanded', String(open));
    toggleBtn.title = open ? 'Hide filters' : 'Show filters';
    chev.textContent = open ? '«' : '»';
    try {
      localStorage.setItem(SIDEBAR_KEY, open ? 'open' : 'closed');
    } catch {
      /* storage unavailable */
    }
  }
  toggle(open);
  chipsEl.replaceChildren(...filterChips().map((c) => h('span.side-chip', null, c)));
  return aside;
}

// ───────────── show ─────────────

interface ShowOpts {
  seed: string;
  key: string;
  /** the daily show is the same for everyone, so it ignores filters */
  daily?: boolean;
  category?: string;
  mode?: string;
}

let dayCache: { key: string; cats: { events: CategoryData; people: CategoryData } | null } | null = null;

async function todayCats() {
  const key = todayKey();
  if (dayCache?.key !== key) {
    const day = await loadDay(key);
    dayCache = { key, cats: day ? dayCategories(day) : null };
  }
  return dayCache.cats;
}

async function buildRound(rng: Rng, opts: ShowOpts, used: string[], r: number): Promise<{ mode: Mode; round: Round; category: string } | null> {
  // the Daily Show plays today's date in history; a round it can't build falls back to a regular one
  if (opts.daily) {
    const day = await todayCats();
    if (day) {
      const [mode, which] = DAILY_PLAN[r % DAILY_PLAN.length];
      const cat = day[which];
      const load = (id: string) => (id === 'day-events' ? Promise.resolve(day.events) : id === 'day-people' ? Promise.resolve(day.people) : loadCategory(id));
      const round = await mode.build({ cat, full: cat, allow: () => true, rng, load });
      if (round) return { mode, round, category: cat.label };
    }
  }
  const f = opts.daily ? defaultFilters(index) : filters;
  const ids = opts.category ? [opts.category] : f.cats;
  if (!ids.length) return null;
  // modes that mix in other categories (Timeline) only see the selected ones, filtered
  const load = (id: string) => (ids.includes(id) ? loadCategory(id).then((c) => applyFilters(f, c)) : Promise.reject(new Error(`${id} is filtered out`)));
  for (let attempt = 0; attempt < 30; attempt++) {
    const catId = rng.pick(ids);
    // rotate games: prefer ones not played yet this show
    const fresh = FEATURED.filter((m) => !used.includes(m.id));
    const mode = opts.mode ? MODES.find((m) => m.id === opts.mode)! : rng.pick(fresh.length ? fresh : FEATURED);
    const full = await loadCategory(catId);
    const cat = applyFilters(f, full);
    const round = await mode.build({ cat, full, allow: (e) => allows(f, e), rng, load });
    if (round) return { mode, round, category: cat.label };
  }
  return null;
}

async function runShow(opts: ShowOpts) {
  const rng = new Rng(opts.seed);
  const results: { mode: string; subtitle: string; result: RoundResult }[] = [];
  const used: string[] = [];
  let total = 0;

  for (let r = 0; r < ROUNDS; r++) {
    screen(h('div.loading', null, 'Shuffling the deck…'));
    const built = await buildRound(rng, opts, used, r);
    if (!built) break;
    used.push(built.mode.id);
    const { mode, round } = built;
    const hud = () =>
      h('div.hud', null,
        h('button.hud-quit', { type: 'button', title: 'Quit to home', 'aria-label': 'Quit to home', onclick: () => confirm('Quit this show?') && home() }, '×'),
        h('div.hud-progress', { 'aria-label': `Round ${r + 1} of ${ROUNDS}` },
          ...Array.from({ length: ROUNDS }, (_, k) => h(`span.seg${k < r ? '.done' : k === r ? '.now' : ''}`))),
        h('div.hud-mode', null, icon(mode.id), h('span', null, mode.name)),
        h('div.hud-score', null, h('small', null, 'Score'), h('b', null, total.toLocaleString('en-US'))),
      );

    // intro: category → subcategory → goal
    await new Promise<void>((go) =>
      screen(
        hud(),
        h('div.intro', null,
          icon(mode.id, 'intro-icon'),
          h('div.intro-mode', null, `Round ${r + 1} · ${mode.name}`),
          h('div.intro-sub', null, round.subtitle),
          h('p.intro-goal', null, round.goal),
          h('button.btn.primary.big', { onclick: () => go() }, 'Start'),
        ),
      ),
    );

    const result = await new Promise<RoundResult>((resolve) => {
      const area = h('div.round');
      screen(hud(), h('div.round-head', null, icon(mode.id, 'round-icon'), h('div', null, h('div.round-sub', null, round.subtitle), h('div.round-goal', null, round.goal))), area);
      let finished = false;
      round.mount(area, (res) => {
        if (finished) return;
        finished = true;
        resolve(res);
      });
    });
    const before = total;
    total += result.score;
    results.push({ mode: mode.id, subtitle: round.subtitle, result });

    if (r < ROUNDS - 1) {
      const gained = h('div.result-score', null, '+0');
      const running = h('b', null, before.toLocaleString('en-US'));
      await new Promise<void>((go) => {
        screen(
          hud(),
          h('div.result', null,
            h('div.result-label', null, result.score >= 700 ? 'Great round!' : result.score >= 350 ? 'Nice work' : 'Round over'),
            gained,
            h('div.result-sum', null, result.summary),
            h('div.result-total', null, 'Total ', running),
            h('button.btn.primary.big', { onclick: () => go() }, 'Next round'),
          ),
        );
        countUp(gained, 0, result.score, 800, (n) => `+${n}`);
        countUp(running, before, total, 1000);
      });
    }
  }

  if (!results.length) {
    screen(
      h('div.final', null,
        h('h2', null, 'No rounds match'),
        h('p.final-note', null, 'These filters leave too few entries to build a round. Try a wider year range, more difficulties or more categories.'),
        h('div.actions', null, h('button.btn.primary', { onclick: home }, 'Back to filters')),
      ),
    );
    return;
  }
  saveBest(opts.key, total);
  const max = results.length * 1000;
  const finalNum = h('span', null, '0');
  const name = (id: string) => MODES.find((m) => m.id === id)?.name ?? id;
  screen(
    h('div.final', null,
      h('div.result-label', null, total >= max * 0.6 ? 'What a show!' : 'Show over'),
      h('div.final-score', null, finalNum, h('small', null, ` / ${max.toLocaleString('en-US')}`)),
      h('ol.final-list', null, ...results.map((x) => h('li', null, icon(x.mode, 'final-icon'), h('b', null, name(x.mode)), h('span', null, x.subtitle), h('span', null, x.result.summary), h('em', null, String(x.result.score))))),
      h('div.actions', null,
        h('button.btn.primary', { onclick: () => runShow({ ...opts, seed: opts.key.startsWith('daily') ? opts.seed : String(Math.random()) }) }, 'Play again'),
        h('button.btn', { onclick: home }, 'Home'),
      ),
    ),
  );
  countUp(finalNum, 0, total, 1200);
}

loadIndex().then((i) => {
  index = i.filter((c) => c.count > 0);
  filters = loadFilters(index);
  home();
});
