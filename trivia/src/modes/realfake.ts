// Real or Fake: statements built from facts, half of them with a value swapped for a
// plausible wrong one (another member's value, a shifted year), plus article sentences with
// a year nudged. No authored fakes.
import { formatFact, known, say } from '../data';
import { PROPS } from '../props';
import type { Rng } from '../rng';
import type { CategoryData, Entity } from '../types';
import { h, picture } from '../ui';
import type { Mode } from './types';

const STATEMENTS = 6;
const SKIP = new Set(['P31', 'P171', 'P625', 'P576', 'P582']);
const NOW = new Date().getFullYear();

interface Statement {
  e: Entity;
  text: string;
  real: boolean;
  truth: string;
}

function fromFact(cat: CategoryData, e: Entity, rng: Rng, fake: boolean): Statement | null {
  const pids = Object.keys(e.facts).filter((p) => PROPS[p] && !SKIP.has(p) && PROPS[p].say);
  if (!pids.length) return null;
  const pid = rng.pick(pids);
  const kind = PROPS[pid].kind;
  const v = e.facts[pid][0] as number | string;
  const truth = say(pid, e, v);
  if (!fake) return { e, text: truth, real: true, truth };
  let w: number | string | undefined;
  if (kind === 'item') {
    const mine = new Set(e.facts[pid] as string[]);
    const others = [...new Set(cat.entities.flatMap((o) => (o.facts[pid] ?? []) as string[]))].filter((x) => !mine.has(x));
    w = others.length ? rng.pick(others) : undefined;
  } else if (kind === 'time') {
    const shift = (8 + rng.int(50)) * (rng.next() < 0.5 ? -1 : 1);
    w = Math.min(NOW - 1, (v as number) + shift);
    if (w === v) return null;
  } else if (kind === 'quantity') {
    w = (v as number) * (rng.next() < 0.5 ? 0.3 + rng.next() * 0.3 : 1.8 + rng.next() * 2);
  }
  if (w === undefined || formatFact(pid, w) === formatFact(pid, v)) return null;
  return { e, text: say(pid, e, w), real: false, truth };
}

function fromSentence(e: Entity, rng: Rng, fake: boolean): Statement | null {
  const withYear = e.clues.filter((c) => /\b(1[0-9]{3}|20[0-2][0-9])\b/.test(c));
  if (!withYear.length) return null;
  const s = rng.pick(withYear).replace(/___/g, e.name);
  if (!fake) return { e, text: s, real: true, truth: s };
  const shifted = s.replace(/\b(1[0-9]{3}|20[0-2][0-9])\b/, (y) => String(Math.min(NOW - 1, Number(y) + (5 + rng.int(40)) * (rng.next() < 0.5 ? -1 : 1))));
  return shifted === s ? null : { e, text: shifted, real: false, truth: s };
}

export const realFake: Mode = {
  id: 'realfake',
  name: 'Real or Fake',
  blurb: 'One of these facts is made up. Or is it?',
  build({ cat, rng }) {
    const pool = known(cat, 0.5, 60);
    if (pool.length < STATEMENTS * 2) return null;
    const statements: Statement[] = [];
    for (let tries = 0; statements.length < STATEMENTS && tries < 300; tries++) {
      const e = rng.pick(pool);
      if (statements.some((s) => s.e === e)) continue;
      const fake = rng.next() < 0.5;
      const s = rng.next() < 0.4 ? fromSentence(e, rng, fake) : fromFact(cat, e, rng, fake);
      if (s) statements.push(s);
    }
    if (statements.length < 4) return null;
    return {
      subtitle: cat.label,
      goal: 'Real fact, or fake? Values in fakes are swapped for plausible wrong ones.',
      mount(el, done) {
        let i = 0;
        let right = 0;
        const stage = h('div.rf');
        el.append(stage);
        const show = () => {
          const s = statements[i];
          const verdict = h('div.rf-verdict');
          const answer = (saysReal: boolean) => {
            buttons.remove();
            const ok = saysReal === s.real;
            if (ok) right++;
            card.classList.add(ok ? 'good' : 'bad');
            verdict.append(h('b', null, s.real ? 'Real.' : 'Fake.'), s.real ? '' : ` Actually: ${s.truth}`);
            setTimeout(() => {
              i++;
              if (i >= statements.length) done({ score: Math.round((right / statements.length) * 1000), summary: `${right} of ${statements.length}` });
              else show();
            }, s.real ? 1500 : 2800);
          };
          const buttons = h('div.actions', null, h('button.btn.big', { onclick: () => answer(true) }, 'Real'), h('button.btn.big', { onclick: () => answer(false) }, 'Fake'));
          const card = h('div.rf-card', null, cat.images && s.e.img ? picture(s.e, 'small') : '', h('p.rf-text', null, s.text));
          stage.replaceChildren(h('div.rf-count', null, `${i + 1} / ${statements.length}`), card, verdict, buttons);
        };
        show();
      },
    };
  },
};
