// Hot or Cold: guess a hidden thing within a scope ("a city in Japan"). Each guess is compared
// field by field — distance, year, size, shared country/author/genre — and gets a heat score.
// A clue line from the article is revealed after every miss, vaguest first.
import { coord, formatFact, haversineKm, items, known, members, num, scope as scopeOf, subtitle } from '../data';
import { AnswerIndex } from '../match';
import { PROPS } from '../props';
import type { Entity } from '../types';
import { guessBox, h, toast } from '../ui';
import type { Mode } from './types';

const GUESSES = 8;
const DATES = ['P571', 'P577', 'P569', 'P580', 'P575', 'P1619', 'P619'];
const SIZES = ['P1082', 'P2067', 'P2043', 'P2048', 'P2142', 'P2046', 'P1128', 'P2120'];
const ITEMS = ['P17', 'P30', 'P50', 'P57', 'P175', 'P136', 'P2012', 'P495', 'P27', 'P106', 'P452', 'P1441', 'P1080', 'P179', 'P641', 'P118', 'P141'];

interface Cell {
  label: string;
  text: string;
  heat: number; // 0..1
  cls: 'hit' | 'near' | 'far';
}

export const closeness: Mode = {
  id: 'closeness',
  name: 'Hot or Cold',
  blurb: 'Guess the hidden one. Every guess tells you how close you are.',
  build({ cat, rng }) {
    const groups = Object.entries(cat.groups).filter(([, n]) => n >= 12 && n <= cat.entities.length * 0.6).map(([g]) => g);
    const group = groups.length && rng.next() < 0.8 ? rng.pick(groups) : null;
    const scope = group ? members(cat, group) : cat.entities;
    const candidates = known({ ...cat, entities: scope }, 0.4, 20).filter((e) => e.clues.length >= 4);
    if (candidates.length < 5) return null;
    const target = rng.pick(candidates);
    const date = DATES.find((p) => num(target, p) !== undefined);
    const size = SIZES.find((p) => num(target, p) !== undefined);
    const fields = ITEMS.filter((p) => items(target, p).length && !(group && PROPS[p].name === group.split(': ')[0])).slice(0, 3);
    const where = coord(target);

    const compare = (g: Entity): Cell[] => {
      const cells: Cell[] = [];
      const gc = coord(g);
      if (where && gc) {
        const km = haversineKm(where, gc);
        const heat = Math.exp(-km / 1500);
        cells.push({ label: 'Distance', text: km < 1 ? 'here' : `${Math.round(km).toLocaleString('en-US')} km ${arrow(where, gc)}`, heat, cls: km < 1 ? 'hit' : km < 500 ? 'near' : 'far' });
      }
      if (date) {
        const gy = num(g, date);
        if (gy === undefined) cells.push({ label: PROPS[date].name, text: '—', heat: 0, cls: 'far' });
        else {
          const ty = num(target, date)!;
          const dy = ty - gy;
          cells.push({ label: PROPS[date].name, text: `${formatFact(date, gy)} ${dy === 0 ? '' : dy > 0 ? '↑ later' : '↓ earlier'}`, heat: Math.exp(-Math.abs(dy) / 30), cls: dy === 0 ? 'hit' : Math.abs(dy) <= 10 ? 'near' : 'far' });
        }
      }
      if (size) {
        const gv = num(g, size);
        if (gv === undefined) cells.push({ label: PROPS[size].name, text: '—', heat: 0, cls: 'far' });
        else {
          const tv = num(target, size)!;
          const r = Math.log(tv / gv);
          cells.push({ label: PROPS[size].name, text: `${formatFact(size, gv)} ${Math.abs(r) < 0.02 ? '' : r > 0 ? '↑ more' : '↓ less'}`, heat: Math.exp(-Math.abs(r)), cls: Math.abs(r) < 0.02 ? 'hit' : Math.abs(r) < 0.4 ? 'near' : 'far' });
        }
      }
      for (const p of fields) {
        const tv = new Set(items(target, p));
        const gv = items(g, p);
        const shared = gv.filter((v) => tv.has(v));
        cells.push({ label: PROPS[p].name, text: (shared[0] ?? gv[0] ?? '—') + (shared.length ? ' ✓' : ''), heat: shared.length ? 1 : 0, cls: shared.length ? 'hit' : 'far' });
      }
      return cells;
    };

    return {
      subtitle: subtitle(cat, group),
      goal: `Which of the ${scopeOf(cat, group)} is it? Each miss reveals a clue. ${GUESSES} guesses.`,
      mount(el, done) {
        const index = new AnswerIndex(cat.entities);
        const clueList = h('ol.hc-clues');
        let clueN = 0;
        const addClue = () => {
          if (clueN < target.clues.length) clueList.append(h('li', null, target.clues[clueN++]));
        };
        addClue();
        const rows = h('div.hc-rows');
        const left = h('span.count', null, `${GUESSES} guesses left`);
        let guesses = 0;
        const tried = new Set<string>();
        const finish = (won: boolean) => {
          input.disabled = true;
          while (clueN < target.clues.length) addClue();
          const score = won ? Math.max(150, 1000 - (guesses - 1) * 110) : 0;
          rows.prepend(h(`div.hc-answer.${won ? 'good' : 'bad'}`, null, won ? `${target.name} — got it in ${guesses}!` : `It was ${target.name}.`, h('small', null, target.desc)));
          setTimeout(() => done({ score, summary: won ? `Solved in ${guesses}` : 'Not solved' }), 3000);
        };
        const input = guessBox('Your guess…', (text) => {
          const g = index.find(text);
          if (!g) return toast(el, 'Not recognized', 'bad');
          if (tried.has(g.id)) return toast(el, 'Already guessed', 'meh');
          tried.add(g.id);
          guesses++;
          left.textContent = `${GUESSES - guesses} guesses left`;
          if (g === target) return finish(true);
          const cells = compare(g);
          const heat = cells.length ? cells.reduce((s, c) => s + c.heat, 0) / cells.length : 0;
          rows.prepend(
            h('div.hc-row', null,
              h('div.hc-name', null, g.name, h('span.hc-heat', { style: `--heat:${heat.toFixed(2)}` }, `${Math.round(heat * 100)}°`)),
              h('div.hc-cells', null, ...cells.map((c) => h(`div.hc-cell.${c.cls}`, null, h('small', null, c.label), c.text))),
            ),
          );
          addClue();
          if (guesses >= GUESSES) finish(false);
        });
        el.append(h('div.hc', null, h('div.hc-left', null, h('h4', null, 'Clues'), clueList), h('div.hc-right', null, input, left, rows)));
        input.focus();
      },
    };
  },
};

function arrow([a, b]: [number, number], [c, d]: [number, number]): string {
  // direction from the guess toward the target
  const ang = (Math.atan2(a - c, b - d) * 180) / Math.PI;
  return ['→', '↗', '↑', '↖', '←', '↙', '↓', '↘'][Math.round(((ang + 360) % 360) / 45) % 8];
}
