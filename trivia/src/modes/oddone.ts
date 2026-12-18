// Odd One Out: three share a subcategory, one doesn't. Five puzzles per round.
import { groupLabel, known, splitGroup } from '../data';
import type { Entity } from '../types';
import { h, picture, tools } from '../ui';
import type { Mode } from './types';

const PUZZLES = 5;

export const oddOne: Mode = {
  id: 'oddone',
  name: 'Odd One Out',
  blurb: 'Three belong together. Spot the one that doesn’t.',
  build({ cat, rng }) {
    const pool = known(cat, 0.6, 80);
    const groups = new Map<string, Entity[]>();
    for (const e of pool) for (const g of e.groups) (groups.get(g) ?? groups.set(g, []).get(g)!).push(e);
    const usable = [...groups].filter(([, es]) => es.length >= 3 && es.length <= pool.length * 0.7);
    const puzzles: { group: string; set: Entity[]; odd: Entity }[] = [];
    for (let tries = 0; puzzles.length < PUZZLES && tries < 400; tries++) {
      const [g, es] = rng.pick(usable) ?? [];
      if (!g) break;
      // the odd one has the same kind of group with a different value (another country, another author)
      const kind = splitGroup(g).prop;
      const outside = pool.filter((e) => !e.groups.includes(g!));
      const sameKind = kind ? outside.filter((e) => e.groups.some((x) => splitGroup(x).prop === kind)) : outside;
      const odd = rng.pick(sameKind.length ? sameKind : outside);
      if (!odd || puzzles.some((p) => p.group === g)) continue;
      puzzles.push({ group: g, set: rng.shuffle([...rng.sample(es!, 3), odd]), odd });
    }
    if (puzzles.length < 3) return null;
    return {
      subtitle: cat.label,
      goal: 'Which one doesn’t belong with the other three?',
      mount(el, done) {
        let i = 0;
        let total = 0;
        let right = 0;
        const per = 1000 / puzzles.length;
        const stage = h('div.odd');
        el.append(stage);
        const show = () => {
          const p = puzzles[i];
          let hints = 0;
          let over = false;
          const note = h('div.odd-note', null, `Puzzle ${i + 1} of ${puzzles.length}`);
          const finish = (picked: Entity | null) => {
            if (over) return;
            over = true;
            bar.lock();
            const ok = picked === p.odd;
            if (ok) {
              right++;
              total += per * (1 - hints * 0.3);
            }
            tiles.forEach((t, k) => t.classList.add(p.set[k] === p.odd ? 'good' : p.set[k] === picked ? 'bad' : 'dim'));
            note.textContent = `${p.odd.name} is the odd one: the others are all ${cat.phrases[p.group] ?? groupLabel(p.group)}.`;
            setTimeout(() => {
              i++;
              if (i >= puzzles.length) done({ score: Math.round(total), summary: `${right} of ${puzzles.length}` });
              else show();
            }, 2400);
          };
          const tiles = p.set.map((e) => h('button.odd-tile', { onclick: () => finish(e) }, cat.images ? picture(e) : '', h('span.odd-name', null, e.name)));
          // a hint rules out one of the three that belong (each costs 30% of the puzzle)
          const bar = tools({
            hint: () => {
              const k = p.set.findIndex((e, j) => e !== p.odd && !tiles[j].disabled);
              tiles[k].disabled = true;
              tiles[k].classList.add('out');
              hints++;
              return hints < 2;
            },
            hintLabel: 'Hint: rule one out',
            skip: () => finish(null),
            skipLabel: "I don't know",
          });
          stage.replaceChildren(h('div.odd-grid', null, ...tiles), bar.el, note);
        };
        show();
      },
    };
  },
};
