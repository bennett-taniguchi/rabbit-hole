// Sort It: ten cards, two labelled bins ("Birds" or "Reptiles", "In Japan" or "In China",
// "Before 1900" or "1900 or later"). Tap the bin each card belongs in.
import { groupLabel, known, splitGroup } from '../data';
import { showYear } from '../filters';
import type { Rng } from '../rng';
import type { CategoryData, Entity } from '../types';
import { h, picture, tools } from '../ui';
import type { Mode } from './types';

const CARDS = 10;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

interface Split {
  labels: [string, string];
  sides: [Entity[], Entity[]];
}

/** Two subcategories of the same kind with no members in common, or a split by year. */
function splits(cat: CategoryData, pool: Entity[], rng: Rng): Split[] {
  const out: Split[] = [];
  const byKind = new Map<string, string[]>();
  // only big, familiar subcategories: each kind's 12 largest with 15+ members ("Birds", "In Japan"),
  // or a quarter of the pool in small categories like the Daily Show's people
  for (const g of Object.keys(cat.groups).filter((g) => cat.groups[g] >= Math.min(15, pool.length / 4)).sort((a, b) => cat.groups[b] - cat.groups[a])) {
    const kind = splitGroup(g).prop ?? '';
    if ((byKind.get(kind)?.length ?? 0) >= 12) continue;
    (byKind.get(kind) ?? byKind.set(kind, []).get(kind)!).push(g);
  }
  const label = (g: string) => cap(splitGroup(g).prop ? groupLabel(g) : (cat.phrases[g] ?? g));
  for (const gs of byKind.values()) {
    for (const [a, b] of rng.sample(gs.flatMap((a, i) => gs.slice(i + 1).map((b) => [a, b] as const)), 40)) {
      const A = pool.filter((e) => e.groups.includes(a) && !e.groups.includes(b));
      const B = pool.filter((e) => e.groups.includes(b) && !e.groups.includes(a));
      if (A.length >= 4 && B.length >= 4) out.push({ labels: [label(a), label(b)], sides: [A, B] });
    }
  }
  const dated = pool.filter((e) => e.year !== undefined).sort((x, y) => x.year! - y.year!);
  if (dated.length >= 12) {
    // a round year near the middle, so both sides have plenty
    const mid = dated[Math.floor(dated.length / 2)].year!;
    const step = mid > 1800 ? 25 : mid > 0 ? 100 : 500;
    const pivot = Math.round(mid / step) * step;
    const A = dated.filter((e) => e.year! < pivot);
    const B = dated.filter((e) => e.year! >= pivot);
    if (A.length >= 4 && B.length >= 4) out.push({ labels: [`Before ${showYear(pivot)}`, `${showYear(pivot)} or later`], sides: [A, B] });
  }
  return out;
}

export const sortIt: Mode = {
  id: 'sortit',
  name: 'Sort It',
  blurb: 'Two bins, ten cards. Tap where each one belongs.',
  build({ cat, rng }) {
    const pool = known(cat, 0.5, 60);
    const split = rng.pick(splits(cat, pool, rng));
    if (!split) return null;
    const half = Math.ceil(CARDS / 2);
    const cards = rng.shuffle([
      ...rng.sample(split.sides[0], Math.min(half, split.sides[0].length)).map((e) => ({ e, side: 0 })),
      ...rng.sample(split.sides[1], CARDS - Math.min(half, split.sides[0].length)).map((e) => ({ e, side: 1 })),
    ]);
    if (cards.length < CARDS - 2) return null;
    return {
      subtitle: cat.label,
      goal: `Sort ${cards.length} cards: ${split.labels[0]} or ${split.labels[1]}?`,
      mount(el, done) {
        let i = 0;
        let total = 0;
        let right = 0;
        const per = 1000 / cards.length;
        const stage = h('div.so');
        el.append(stage);
        const keys = (ev: KeyboardEvent) => {
          if (ev.key === 'ArrowLeft') bins[0]?.click();
          if (ev.key === 'ArrowRight') bins[1]?.click();
        };
        document.addEventListener('keydown', keys);
        let bins: HTMLButtonElement[] = [];
        const show = () => {
          const { e, side } = cards[i];
          let hinted = false;
          let over = false;
          const card = h('div.so-card', null, e.img ? picture(e) : '', h('div.so-name', null, e.name), h('div.so-desc'));
          const answer = (pick: number | null) => {
            if (over) return;
            over = true;
            bar.lock();
            const ok = pick === side;
            if (ok) {
              right++;
              total += hinted ? per / 2 : per;
            }
            card.classList.add(ok ? 'good' : 'bad');
            bins[side].classList.add('right');
            if (pick !== null && !ok) bins[pick].classList.add('wrong');
            setTimeout(() => {
              i++;
              if (i < cards.length) return show();
              document.removeEventListener('keydown', keys);
              done({ score: Math.round(total), summary: `${right} of ${cards.length} sorted` });
            }, ok ? 700 : 1500);
          };
          bins = split.labels.map((l, k) => h(`button.so-bin.b${k}`, { type: 'button', onclick: () => answer(k) }, h('span.so-arrow', null, k ? '→' : '←'), h('span', null, l)));
          // the hint shows the short description, for half the points
          const bar = tools({
            hint: () => {
              hinted = true;
              card.querySelector('.so-desc')!.textContent = e.desc || 'No description, sorry.';
              return false;
            },
            hintLabel: 'Hint (half points)',
            skip: () => answer(null),
            skipLabel: "I don't know",
          });
          stage.replaceChildren(h('div.so-count', null, `${i + 1} / ${cards.length}`), h('div.so-row', null, bins[0], card, bins[1]), bar.el);
        };
        show();
      },
    };
  },
};
