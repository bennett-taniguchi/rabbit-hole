// Higher or Lower: living things only (animals, dinosaurs, people, athletes).
// Keep a streak going by guessing whether the next one weighs more, lived longer, etc.
import { formatFact, known, num } from '../data';
import { PROPS } from '../props';
import type { Entity } from '../types';
import { h, picture } from '../ui';
import type { Mode } from './types';

const LIVING: Record<string, string[]> = {
  animals: ['P2067', 'P2043', 'P2250', 'P2048', 'P2052'],
  dinosaurs: ['P2067', 'P2043', 'P2048'],
  people: ['AGE', 'P569', 'P2048'],
  sports: ['P2048', 'P569', 'P2067'],
};
const ROUNDS = 10;

export const higherLower: Mode = {
  id: 'higherlower',
  name: 'Higher or Lower',
  blurb: 'Two living things, one measurement. Which is bigger?',
  build({ cat, rng }) {
    const props = (LIVING[cat.id] ?? []).filter((pid) => cat.entities.filter((e) => num(e, pid) !== undefined).length >= 25);
    if (!props.length) return null;
    const pid = rng.pick(props);
    const pool = known(cat, 0.6, 60).filter((e) => num(e, pid) !== undefined);
    if (pool.length < 25) return null;
    const p = PROPS[pid];
    // for birth years "higher" means later; phrase it as the comparison the registry gives
    const question = p.compare ?? `has the higher ${p.name.toLowerCase()}`;
    // a chain where consecutive values differ by at least 15% (or 5 years for dates)
    const chain: Entity[] = [rng.pick(pool)];
    for (let tries = 0; chain.length <= ROUNDS && tries < 2000; tries++) {
      const next = rng.pick(pool);
      const a = num(chain.at(-1)!, pid)!;
      const b = num(next, pid)!;
      const far = p.kind === 'time' ? Math.abs(a - b) >= 5 : Math.max(a, b) / Math.max(1e-9, Math.min(a, b)) >= 1.15;
      if (far && !chain.includes(next)) chain.push(next);
    }
    if (chain.length < 6) return null;
    const earlierWins = p.kind === 'time'; // "was born earlier"
    return {
      subtitle: `${cat.label} · ${p.name}`,
      goal: `Which one ${question}? Keep the streak going.`,
      mount(el, done) {
        let i = 0;
        let streak = 0;
        const stage = h('div.hl');
        el.append(stage);
        const card = (e: Entity, reveal: boolean) =>
          h('div.hl-card', null, picture(e), h('div.hl-name', null, e.name), h('div.hl-desc', null, e.desc), h('div.hl-value', null, reveal ? formatFact(pid, num(e, pid)!) : '?'));
        const show = () => {
          const a = chain[i];
          const b = chain[i + 1];
          stage.replaceChildren();
          const left = card(a, true);
          const right = card(b, false);
          const choose = (pickB: boolean) => {
            const va = num(a, pid)!;
            const vb = num(b, pid)!;
            const bWins = earlierWins ? vb < va : vb > va;
            right.querySelector('.hl-value')!.textContent = formatFact(pid, vb);
            const ok = pickB === bWins;
            (ok ? (pickB ? right : left) : pickB ? right : left).classList.add(ok ? 'good' : 'bad');
            buttons.remove();
            if (ok) streak++;
            setTimeout(() => {
              i++;
              if (!ok || i >= chain.length - 1) done({ score: Math.round((streak / (chain.length - 1)) * 1000), summary: `Streak of ${streak}` });
              else show();
            }, 1300);
          };
          const buttons = h('div.hl-buttons', null,
            h('button.btn', { onclick: () => choose(false) }, a.name),
            h('div.hl-q', null, `${question}?`, h('small', null, `Streak ${streak}`)),
            h('button.btn', { onclick: () => choose(true) }, b.name),
          );
          stage.append(h('div.hl-pair', null, left, right), buttons);
        };
        show();
      },
    };
  },
};
