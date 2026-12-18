// Match Up: pair six pictures with their names. In Countries the pictures are flags.
import { known } from '../data';
import type { Entity } from '../types';
import { h, tools } from '../ui';
import type { Mode } from './types';

const PAIRS = 6;
const MISTAKE_COST = 40;
const HINT_COST = 80;

export const matchUp: Mode = {
  id: 'matchup',
  name: 'Match Up',
  blurb: 'Flags and pictures: pair each one with its name.',
  build({ cat, rng }) {
    if (!cat.images) return null;
    const flags = cat.id === 'countries';
    const pool = known(cat, 0.4, 40).filter((e) => e.img && e.name.length <= 32);
    if (pool.length < PAIRS * 2) return null;
    const picks = rng.sample(pool, PAIRS);
    return {
      subtitle: flags ? `${cat.label} · flags` : cat.label,
      goal: flags ? 'Match each flag to its country.' : 'Match each picture to its name.',
      mount(el, done) {
        const matched = new Set<string>();
        let mistakes = 0;
        let hints = 0;
        let over = false;
        let selPic: Entity | null = null;
        let selName: Entity | null = null;
        const order = rng.shuffle(picks);
        const status = h('div.mu-status');
        const pics = new Map(picks.map((e) => [e.id, h(`button.mu-pic${flags ? '.flag' : ''}`, { type: 'button', 'aria-label': flags ? 'a flag' : 'a picture', onclick: () => pick('pic', e) },
          h('img', { src: e.img!, alt: '', referrerpolicy: 'no-referrer' }), h('span.mu-cap'))]));
        const names = new Map(order.map((e) => [e.id, h('button.mu-name', { type: 'button', onclick: () => pick('name', e) }, e.name)]));
        const refresh = () => {
          for (const [id, b] of pics) b.classList.toggle('sel', selPic?.id === id);
          for (const [id, b] of names) b.classList.toggle('sel', selName?.id === id);
          status.textContent = `${matched.size} of ${PAIRS} matched · mistakes: ${mistakes}`;
        };
        const lock = (e: Entity, n: number) => {
          matched.add(e.id);
          for (const b of [pics.get(e.id)!, names.get(e.id)!]) {
            b.disabled = true;
            b.classList.add('done', `c${n}`);
          }
          pics.get(e.id)!.querySelector('.mu-cap')!.textContent = e.name;
        };
        const finish = () => {
          if (over) return;
          over = true;
          bar.lock();
          const found = matched.size;
          picks.forEach((e, k) => !matched.has(e.id) && lock(e, k + 1));
          refresh();
          const score = Math.max(0, Math.round((found / PAIRS) * 1000) - mistakes * MISTAKE_COST - hints * HINT_COST);
          setTimeout(() => done({ score, summary: `${found} of ${PAIRS} matched` }), 2200);
        };
        const pick = (side: 'pic' | 'name', e: Entity) => {
          if (over || matched.has(e.id)) return;
          if (side === 'pic') selPic = selPic?.id === e.id ? null : e;
          else selName = selName?.id === e.id ? null : e;
          if (selPic && selName) {
            if (selPic.id === selName.id) lock(selPic, matched.size + 1);
            else {
              mistakes++;
              for (const b of [pics.get(selPic.id)!, names.get(selName.id)!]) {
                b.classList.remove('wrong');
                void b.offsetWidth;
                b.classList.add('wrong');
              }
            }
            selPic = selName = null;
          }
          refresh();
          if (matched.size === PAIRS) finish();
        };
        // a hint makes one unmatched pair glow for a moment
        const bar = tools({
          hint: () => {
            const e = picks.find((x) => !matched.has(x.id));
            if (!e) return false;
            hints++;
            for (const b of [pics.get(e.id)!, names.get(e.id)!]) {
              b.classList.remove('glow');
              void b.offsetWidth;
              b.classList.add('glow');
            }
            return hints < 2;
          },
          hintLabel: `Hint (−${HINT_COST})`,
          skip: finish,
          skipLabel: 'Show answers',
        });
        refresh();
        el.append(h('div.mu', null, h('div.mu-pics', null, ...pics.values()), h('div.mu-names', null, ...names.values()), status, bar.el));
      },
    };
  },
};
