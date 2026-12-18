// Odd One Out: three share a subcategory, one doesn't. Five puzzles per round.
import { groupLabel, known, splitGroup } from '../data';
import type { Entity } from '../types';
import { h, picture } from '../ui';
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
        let right = 0;
        const stage = h('div.odd');
        el.append(stage);
        const show = () => {
          const p = puzzles[i];
          const note = h('div.odd-note', null, `Puzzle ${i + 1} of ${puzzles.length}`);
          const tiles = p.set.map((e) =>
            h('button.odd-tile', {
              onclick: () => {
                if (stage.classList.contains('locked')) return;
                stage.classList.add('locked');
                const ok = e === p.odd;
                if (ok) right++;
                tiles.forEach((t, k) => t.classList.add(p.set[k] === p.odd ? 'good' : p.set[k] === e ? 'bad' : 'dim'));
                note.textContent = `${p.odd.name} is the odd one — the others are all ${cat.phrases[p.group] ?? groupLabel(p.group)}.`;
                setTimeout(() => {
                  stage.classList.remove('locked');
                  i++;
                  if (i >= puzzles.length) done({ score: Math.round((right / puzzles.length) * 1000), summary: `${right} of ${puzzles.length}` });
                  else show();
                }, 2200);
              },
            }, cat.images ? picture(e) : '', h('span.odd-name', null, e.name)),
          );
          stage.replaceChildren(h('div.odd-grid', null, ...tiles), note);
        };
        show();
      },
    };
  },
};
