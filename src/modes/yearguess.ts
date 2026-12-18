// What Year?: guess the year of five dated things (a war starting, an invention, a building
// opening). Points for closeness, with more leeway the further back it was.
import { parseYear, showYear } from '../filters';
import type { CategoryData } from '../types';
import { guessBox, h, picture, toast, tools } from '../ui';
import { SOURCES, itemsFrom, type Item } from './timeline';
import type { Mode } from './types';

const QUESTIONS = 5;
const THIS_YEAR = new Date().getFullYear();
const ASK: Record<string, string> = {
  P580: 'When did it begin?', P585: 'When did it happen?', P575: 'When was it invented or discovered?', P571: 'When was it founded or built?',
  P577: 'When did it come out?', P1619: 'When did it open?', P569: 'When was this person born?', P570: 'When did this person die?', P619: 'When did it launch?',
};

/** 0–200: full marks for the right year, nothing once off by twice the leeway. */
function points(guess: number, year: number): number {
  const leeway = Math.max(25, (THIS_YEAR - year) / 4);
  return Math.round(200 * Math.max(0, 1 - Math.abs(guess - year) / (2 * leeway)));
}

const ordinal = (n: number) => `${n}${[11, 12, 13].includes(n % 100) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const century = (y: number) => (y > 0 ? Math.floor((y - 1) / 100) + 1 : Math.floor(-y / 100) + 1);
const centuryName = (y: number) => `the ${ordinal(century(y))} century${y > 0 ? '' : ' BC'}`;

/** Hints, vaguest first: the century, then the decade (or half-century before 1000). */
function hintsFor(y: number): string[] {
  // position within the century, counting forward in time: 0 = its first year
  const pos = y > 0 ? (y - 1) % 100 : 99 - ((-y - 1) % 100);
  // a range, not "the 1800s", which reads as the whole century
  const d = Math.floor(y / 10) * 10;
  const second = y >= 1000 ? `between ${d} and ${d + 9}` : `in the ${pos < 50 ? 'first' : 'second'} half of ${centuryName(y)}`;
  return [`It was in ${centuryName(y)}.`, `It was ${second}.`];
}
/** Most points a question can still give after this many hints. */
const CAP = [200, 140, 80];

export const yearGuess: Mode = {
  id: 'yearguess',
  name: 'What Year?',
  blurb: 'Wars, inventions, landmarks: guess the year. Close counts.',
  async build({ cat, rng, load }) {
    // the round's category when it has dates, topped up with historical events
    const own = SOURCES[cat.id] ? itemsFrom(cat) : [];
    const extra = cat.id === 'events' ? [] : itemsFrom((await load('events').catch(() => null)) ?? ({ ...cat, entities: [] } as CategoryData));
    const chosen: Item[] = [];
    for (let tries = 0; chosen.length < QUESTIONS && tries < 300; tries++) {
      const pool = own.length >= QUESTIONS ? own : rng.next() < 0.5 && own.length ? own : extra;
      const it = rng.pick(pool);
      if (it && !chosen.some((c) => c.e === it.e)) chosen.push(it);
    }
    if (chosen.length < QUESTIONS) return null;
    return {
      subtitle: own.length >= QUESTIONS ? cat.label : 'Wars & Events',
      goal: `Guess the year of ${QUESTIONS} things. The closer you are, the more points.`,
      mount(el, done) {
        let i = 0;
        let total = 0;
        const stage = h('div.yg');
        el.append(stage);
        const next = () => {
          i++;
          if (i >= chosen.length) done({ score: total, summary: `${total} of ${chosen.length * 200} points` });
          else show();
        };
        const show = () => {
          const it = chosen[i];
          const result = h('div.yg-result');
          const input = guessBox('Year, like 1850 or 500 BC', (text) => {
            const y = parseYear(text);
            if (y === null || y === 'invalid') return toast(stage, `“${text}” isn't a year. Try 1850 or 500 BC.`, 'bad');
            input.disabled = true;
            bar.lock();
            const pts = Math.round((points(y, it.year) * CAP[used]) / 200);
            total += pts;
            const off = Math.abs(y - it.year);
            result.className = `yg-result ${pts >= 150 ? 'good' : pts > 0 ? 'near' : 'bad'}`;
            result.replaceChildren(
              h('b', null, showYear(it.year)),
              h('span', null, off === 0 ? 'Spot on!' : `You said ${showYear(y)}: ${off.toLocaleString('en-US')} year${off === 1 ? '' : 's'} off`),
              h('em', null, `+${pts}`),
            );
            setTimeout(next, 2400);
          });
          const hints = hintsFor(it.year);
          let used = 0;
          const hintEl = h('div.yg-hint');
          const skip = () => {
            input.disabled = true;
            bar.lock();
            result.className = 'yg-result bad';
            result.replaceChildren(h('b', null, showYear(it.year)), h('span', null, 'Skipped'), h('em', null, '+0'));
            setTimeout(next, 2000);
          };
          const bar = tools({
            hint: () => {
              hintEl.append(h('p', null, hints[used++]));
              bar.setHintLabel(`Hint (max ${CAP[used]} pts)`);
              input.focus();
              return used < hints.length;
            },
            hintLabel: `Hint (max ${CAP[1]} pts)`,
            skip,
            skipLabel: "I don't know",
          });
          stage.replaceChildren(
            h('div.yg-card', null,
              it.e.img ? picture(it.e, 'large') : '',
              h('div.yg-name', null, it.text),
              // descriptions often give the date away ("1914–1918 war"): hide the numbers
              h('div.yg-desc', null, it.e.desc.replace(/\d+/g, '…')),
            ),
            h('div.yg-ask', null, ASK[it.pid] ?? 'What year?'),
            hintEl,
            input,
            bar.el,
            result,
            h('div.yg-note', null, `${i + 1} of ${chosen.length}`),
          );
          input.focus();
        };
        show();
      },
    };
  },
};
