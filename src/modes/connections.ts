// Hidden Connections: 16 tiles, 4 hidden groups of 4. Groups are subcategories from the data
// (same country, same author, same decade…); items belonging to two chosen groups are avoided.
// Tiles vary: some show a name, some a picture, and countries show just their flag.
import { groupLabel, known, num } from '../data';
import { PROPS } from '../props';
import type { Rng } from '../rng';
import type { CategoryData, Entity } from '../types';
import { h, tools } from '../ui';
import type { Mode, RoundResult } from './types';

const MISTAKES = 4;
const HINTS = 2;
const HINT_COST = 60;

export type TileKind = 'name' | 'picture' | 'flag';
export interface Tile {
  e: Entity;
  kind: TileKind;
}
export interface Group {
  label: string;
  tiles: Tile[];
}

/** Data groups plus decade groups made from the category's main date. */
function groupsOf(pool: Entity[]): Map<string, Entity[]> {
  const out = new Map<string, Entity[]>();
  for (const e of pool) for (const g of e.groups) (out.get(g) ?? out.set(g, []).get(g)!).push(e);
  for (const pid of ['P571', 'P577', 'P569', 'P580', 'P575']) {
    const dated = pool.filter((e) => num(e, pid) !== undefined && num(e, pid)! > 1000);
    if (dated.length < pool.length * 0.4) continue;
    for (const e of dated) {
      const d = Math.floor(num(e, pid)! / 10) * 10;
      const label = `${PROPS[pid].name} in the ${d}s`;
      (out.get(label) ?? out.set(label, []).get(label)!).push(e);
    }
    break;
  }
  return out;
}

/** How a tile shows an entity: countries' pictures are flags; elsewhere about a third are pictures. */
export function tileKind(cat: CategoryData, e: Entity, rng: Rng): TileKind {
  if (!e.img) return 'name';
  if (cat.id === 'countries') return rng.next() < 0.5 ? 'flag' : 'name';
  return cat.images && rng.next() < 0.35 ? 'picture' : 'name';
}

export const connections: Mode = {
  id: 'connections',
  name: 'Hidden Connections',
  blurb: 'Sixteen tiles, four secret groups. Find them all.',
  build({ cat, rng }) {
    const pool = known(cat, 0.5, 80);
    const groups = [...groupsOf(pool)].filter(([, es]) => es.length >= 4);
    for (let attempt = 0; attempt < 300; attempt++) {
      const pick = rng.sample(groups, 4);
      if (pick.length < 4) return null;
      // an item in two of the chosen groups would be ambiguous: leave it out
      const inGroups = (e: Entity) => pick.filter(([, es]) => es.includes(e)).length;
      const chosen: Group[] = [];
      for (const [g, es] of pick) {
        const clean = es.filter((e) => inGroups(e) === 1);
        if (clean.length < 4) break;
        chosen.push({ label: groupLabel(g), tiles: rng.sample(clean, 4).map((e) => ({ e, kind: tileKind(cat, e, rng) })) });
      }
      if (chosen.length < 4) continue;
      return {
        subtitle: cat.label,
        goal: `Find four groups of four. ${MISTAKES} mistakes allowed.`,
        mount: (el, done) => board(el, chosen, rng, done),
      };
    }
    return null;
  },
};

function tileFace(t: Tile): (Node | string)[] {
  if (t.kind === 'name') return [t.e.name];
  const img = h('img', { src: t.e.img!, alt: t.kind === 'flag' ? `Flag of ${t.e.name}` : t.e.name, loading: 'eager', referrerpolicy: 'no-referrer' });
  return t.kind === 'flag' ? [img] : [img, h('span.cx-cap', null, t.e.name)];
}

/** The 4×4 board, shared by every connections-style mode. */
export function board(el: HTMLElement, chosen: Group[], rng: Rng, done: (r: RoundResult) => void) {
  const all = rng.shuffle(chosen.flatMap((g) => g.tiles.map((t) => ({ ...t, g: g.label }))));
  const solved: string[] = [];
  const selected = new Set<string>();
  let mistakes = 0;
  const solvedEl = h('div.cx-solved');
  const grid = h('div.cx-grid');
  const status = h('div.cx-status');
  const hinted: string[] = [];
  const hintsEl = h('div.cx-hints');
  const render = () => {
    grid.replaceChildren(
      ...all
        .filter((x) => !solved.includes(x.g))
        .map((x) =>
          h(`button.cx-tile.${x.kind}${selected.has(x.e.id) ? '.sel' : ''}`, {
            title: x.kind === 'flag' ? '' : x.e.name,
            onclick: () => {
              if (selected.has(x.e.id)) selected.delete(x.e.id);
              else if (selected.size < 4) selected.add(x.e.id);
              render();
            },
          }, ...tileFace(x)),
        ),
    );
    status.textContent = `Mistakes left: ${'●'.repeat(MISTAKES - mistakes)}${'○'.repeat(mistakes)}`;
  };
  const reveal = (label: string) => {
    solved.push(label);
    const tiles = chosen.find((g) => g.label === label)!.tiles;
    solvedEl.append(h(`div.cx-group.c${solved.length}`, null, h('b', null, label), h('span', null, tiles.map((t) => (t.kind === 'flag' ? `${t.e.name} (flag)` : t.e.name)).join(', '))));
  };
  const solvedByPlayer = new Set<string>();
  const end = () => {
    for (const g of chosen) if (!solved.includes(g.label)) reveal(g.label);
    render();
    buttons.remove();
    bar.lock();
    const n = solvedByPlayer.size;
    const score = Math.max(0, Math.round((n / 4) * 850 + (n === 4 ? (MISTAKES - mistakes) * 37.5 : 0)) - hinted.length * HINT_COST);
    setTimeout(() => done({ score, summary: `${n} of 4 groups${hinted.length ? ` · ${hinted.length} hint${hinted.length > 1 ? 's' : ''}` : ''}` }), 2500);
  };
  const submit = () => {
    if (selected.size !== 4) return;
    const picks = all.filter((x) => selected.has(x.e.id));
    const counts = new Map<string, number>();
    for (const p of picks) counts.set(p.g, (counts.get(p.g) ?? 0) + 1);
    const best = Math.max(...counts.values());
    if (best === 4) {
      solvedByPlayer.add(picks[0].g);
      reveal(picks[0].g);
    } else {
      mistakes++;
      grid.classList.remove('shake');
      void grid.offsetWidth;
      grid.classList.add('shake');
    }
    selected.clear();
    render();
    if (best === 3) status.textContent += ' · One away…';
    if (solvedByPlayer.size === 4 || mistakes >= MISTAKES) end();
  };
  // a hint names one of the groups still hidden
  const bar = tools({
    hint: () => {
      const g = chosen.find((x) => !solved.includes(x.label) && !hinted.includes(x.label));
      if (!g) return false;
      hinted.push(g.label);
      hintsEl.append(h('span.cx-hint', null, `One group: ${g.label}`));
      return hinted.length < HINTS;
    },
    hintLabel: `Hint (−${HINT_COST})`,
    skip: () => end(),
    skipLabel: 'Show answers',
  });
  const buttons = h('div.actions', null,
    h('button.btn', { onclick: () => { all.splice(0, all.length, ...rng.shuffle(all)); render(); } }, 'Shuffle'),
    h('button.btn', { onclick: () => { selected.clear(); render(); } }, 'Deselect'),
    h('button.btn.primary', { onclick: submit }, 'Submit'),
  );
  render();
  el.append(solvedEl, hintsEl, grid, status, buttons, bar.el);
}
