// Timeline: put a mixed bag of dated things in order — a war starting, a company founded,
// something invented, a novel published — drawn from several categories at once.
import { formatFact, known, num } from '../data';
import type { CategoryData, Entity } from '../types';
import { h } from '../ui';
import type { Mode } from './types';

/** category → [date property, how the card reads] */
export const SOURCES: Record<string, [string, (e: Entity) => string][]> = {
  events: [['P580', (e) => `${e.name} begins`], ['P585', (e) => e.name]],
  inventions: [['P575', (e) => `${e.name} invented / discovered`]],
  companies: [['P571', (e) => `${e.name} founded`]],
  novels: [['P577', (e) => `${e.name} published`]],
  films: [['P577', (e) => `${e.name} released`]],
  music: [['P577', (e) => `${e.name} released`]],
  landmarks: [['P1619', (e) => `${e.name} opens`], ['P571', (e) => `${e.name} built`]],
  people: [['P569', (e) => `${e.name} born`]],
  space: [['P619', (e) => `${e.name} launches`], ['P575', (e) => `${e.name} discovered`]],
  // the Daily Show's "On this day" categories
  'day-events': [['P585', (e) => e.name]],
  'day-people': [['P569', (e) => `${e.name} is born`], ['P570', (e) => `${e.name} dies`]],
};
/** Categories Timeline mixes in; the daily ones only exist inside the Daily Show. */
const MIXABLE = Object.keys(SOURCES).filter((id) => !id.startsWith('day-'));
const CARDS = 6;

export interface Item {
  e: Entity;
  text: string;
  year: number;
  pid: string;
}

export function itemsFrom(cat: CategoryData): Item[] {
  const out: Item[] = [];
  for (const e of known(cat, 0.5, 60)) {
    for (const [pid, text] of SOURCES[cat.id] ?? []) {
      const y = num(e, pid);
      if (y !== undefined && y > -3000) {
        out.push({ e, text: text(e), year: y, pid });
        break;
      }
    }
  }
  return out;
}

export const timeline: Mode = {
  id: 'timeline',
  name: 'Timeline',
  blurb: 'Wars, inventions, companies, books: put them in order.',
  async build({ cat, rng, load }) {
    // the round's own category leads, then a mix of others for variety
    const others = rng.sample(MIXABLE.filter((id) => id !== cat.id), 3);
    const cats = [cat, ...(await Promise.all(others.map((id) => load(id).catch(() => null))))].filter(Boolean) as CategoryData[];
    const pools = cats.map(itemsFrom).filter((p) => p.length >= 3);
    if (!pools.length) return null;
    const own = SOURCES[cat.id] ? itemsFrom(cat) : [];
    const chosen: Item[] = [];
    const years = new Set<number>();
    for (let tries = 0; chosen.length < CARDS && tries < 500; tries++) {
      const pool = own.length && chosen.length < 3 ? own : rng.pick(pools);
      const it = rng.pick(pool);
      // distinct and not too close together, so the order is knowable
      if (years.has(it.year) || [...years].some((y) => Math.abs(y - it.year) < 3)) continue;
      chosen.push(it);
      years.add(it.year);
    }
    if (chosen.length < 4) return null;
    const correct = [...chosen].sort((a, b) => a.year - b.year);
    return {
      subtitle: SOURCES[cat.id] ? `${cat.label} and more` : 'A mixed timeline',
      goal: 'Put these in order, earliest at the top. Tap a card, then tap where it goes.',
      mount(el, done) {
        let order = rng.shuffle(chosen);
        let held: number | null = null;
        const list = h('ol.timeline');
        const render = () => {
          list.replaceChildren(
            ...order.map((it, i) =>
              h(`li.tl-item${held === i ? '.held' : ''}`, { onclick: () => tap(i) }, h('span.tl-grip', null, '⋮⋮'), h('span.tl-text', null, it.text), h('span.tl-year', null, '')),
            ),
          );
        };
        const tap = (i: number) => {
          if (held === null) held = i;
          else {
            const [it] = order.splice(held, 1);
            order.splice(i, 0, it);
            held = null;
          }
          render();
        };
        const submit = h('button.btn.primary', {
          onclick: () => {
            submit.remove();
            let right = 0;
            [...list.children].forEach((li, i) => {
              const ok = order[i] === correct[i];
              if (ok) right++;
              li.classList.add(ok ? 'good' : 'bad');
              li.querySelector('.tl-year')!.textContent = formatFact(order[i].pid, order[i].year);
              (li as HTMLElement).onclick = null;
            });
            const answer = h('div.tl-answer', null, h('b', null, 'Correct order: '), correct.map((c) => `${c.e.name} (${formatFact(c.pid, c.year)})`).join(' → '));
            el.append(answer);
            setTimeout(() => done({ score: Math.round((right / correct.length) * 1000), summary: `${right} of ${correct.length} in the right place` }), 3500);
          },
        }, 'Lock it in');
        render();
        el.append(list, h('div.actions', null, submit));
      },
    };
  },
};
