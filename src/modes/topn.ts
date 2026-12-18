// Top N: name the top entries of a ranked list ("most populous cities in Japan").
// The ranking is any quantity most of a group has, or popularity when none fits.
import { byPopularity, formatFact, members, num, scope, subtitle } from '../data';
import { AnswerIndex } from '../match';
import type { CategoryData, Entity } from '../types';
import { guessBox, h, timer, toast } from '../ui';
import type { Mode } from './types';

const TOP = 10;
const GUESSES = 10;
const SECONDS = 75;
/** "{s}" marks where the scope goes when the metric doesn't read as a prefix. */
const RANK_NAMES: Record<string, string> = {
  P1082: 'most populous', P2046: '{s} with the largest area', P2067: 'heaviest', P2043: 'longest', P2048: 'tallest', P2142: 'highest-grossing',
  P2139: 'highest-revenue', P1128: '{s} with the most employees', P2131: '{s} with the largest economies', P2250: 'longest-living', P2052: 'fastest', P2044: '{s} at the highest elevation',
};

function rank(pool: Entity[], pid: string | null): Entity[] {
  return pid ? [...pool].sort((a, b) => num(b, pid)! - num(a, pid)!) : byPopularity(pool);
}

export const topN: Mode = {
  id: 'topn',
  name: 'Top Ten',
  blurb: 'Name the top of a ranked list. Higher ranks score more.',
  build({ cat: filtered, full, allow, rng }) {
    // Rankings come from the whole category so "the 10 heaviest" stays true; the filters
    // pick lists whose top entries mostly pass them, falling back to the filtered entries.
    const listsFrom = (cat: CategoryData, keep: (ranked: Entity[]) => boolean) => {
      const out: { group: string | null; pool: Entity[]; pid: string | null }[] = [];
      for (const g of [null, ...Object.keys(cat.groups)]) {
        const pool = g ? members(cat, g) : cat.entities;
        if (pool.length < 20) continue;
        for (const pid of Object.keys(RANK_NAMES)) {
          const have = pool.filter((e) => num(e, pid) !== undefined);
          if (have.length >= 20 && have.length >= pool.length * 0.5 && keep(rank(have, pid))) out.push({ group: g, pool: have, pid });
        }
        if (keep(rank(pool, null))) out.push({ group: g, pool, pid: null });
      }
      return out;
    };
    let cat = full;
    let options = listsFrom(full, (ranked) => ranked.slice(0, TOP).filter(allow).length >= TOP * 0.6);
    if (!options.length) {
      cat = filtered;
      options = listsFrom(filtered, () => true);
    }
    if (!options.length) return null;
    // prefer real metrics over popularity
    const real = options.filter((o) => o.pid);
    const o = rng.pick(real.length && rng.next() < 0.75 ? real : options);
    const ranked = rank(o.pool, o.pid);
    const metric = o.pid ? RANK_NAMES[o.pid] : 'best-known';
    const what = metric.includes('{s}') ? metric.replace('{s}', scope(cat, o.group)) : `${metric} ${scope(cat, o.group)}`;
    // a list ranked within the filtered entries isn't the real top ten, so say so
    const within = cat === filtered && filtered.entities.length < full.entities.length ? ' within your filters' : '';
    return {
      subtitle: subtitle(cat, o.group),
      goal: `Name the ${TOP} ${what}${within}. You get ${GUESSES} guesses.`,
      mount(el, done) {
        const index = new AnswerIndex(o.pool);
        const rows = ranked.slice(0, TOP).map((_, i) => h('li.rank-row', null, h('span.rank-no', null, String(i + 1)), h('span.rank-name', null, '')));
        const list = h('ol.rank-list', null, ...rows);
        const misses = h('div.misses');
        const left = h('span.count', null, `${GUESSES} guesses left`);
        let guesses = GUESSES;
        let score = 0;
        const found = new Set<string>();
        const finish = () => {
          t.stop();
          input.disabled = true;
          ranked.slice(0, TOP).forEach((e, i) => {
            if (found.has(e.id)) return;
            rows[i].classList.add('missed');
            rows[i].querySelector('.rank-name')!.textContent = e.name + (o.pid ? ` · ${formatFact(o.pid, num(e, o.pid)!)}` : '');
          });
          setTimeout(() => done({ score: Math.min(1000, score), summary: `${found.size} of the top ${TOP}` }), 2200);
        };
        const input = guessBox('Type a name…', (text) => {
          const e = index.find(text);
          if (!e) return toast(el, `Not one of the ${scope(cat, o.group)}`, 'bad');
          if (found.has(e.id)) return toast(el, `Already have ${e.name}`, 'meh');
          guesses--;
          left.textContent = `${guesses} guesses left`;
          const rank = ranked.indexOf(e);
          if (rank >= 0 && rank < TOP) {
            found.add(e.id);
            score += 60 + (TOP - rank) * 8;
            rows[rank].classList.add('hit');
            rows[rank].querySelector('.rank-name')!.textContent = e.name + (o.pid ? ` · ${formatFact(o.pid, num(e, o.pid)!)}` : '');
          } else {
            misses.append(h('span.miss', null, `${e.name} (#${rank + 1})`));
          }
          if (found.size === TOP || guesses === 0) finish();
        });
        const t = timer(SECONDS, finish);
        el.append(t.el, h('div.topn', null, list, h('div.side', null, input, left, misses)));
        input.focus();
      },
    };
  },
};
