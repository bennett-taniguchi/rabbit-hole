// Don't Match: name members of a subcategory without matching the hidden answer or what
// the other players say. Solo, the rivals are bots that answer like typical players do
// (popular answers far more often), which makes obscure-but-valid answers the safe play.
import { byPopularity, members, scope, subtitle } from '../data';
import { AnswerIndex } from '../match';
import type { Entity } from '../types';
import { guessBox, h, timer, toast } from '../ui';
import type { Mode } from './types';

const ANSWERS = 3;
const SECONDS = 40;
const BOTS = ['Ada', 'Bram', 'Cleo'];

export const noMatch: Mode = {
  id: 'nomatch',
  name: 'Don’t Match',
  blurb: 'Name one nobody else will. Match the hidden answer or a rival and you’re out.',
  build({ cat, rng }) {
    const groups = Object.entries(cat.groups).filter(([, n]) => n >= 15).map(([g]) => g);
    const group = groups.length ? rng.pick(groups) : null;
    const pool = group ? members(cat, group) : cat.entities;
    if (pool.length < 15) return null;
    const ranked = byPopularity(pool);
    const weight = (e: Entity) => e.sl ** 2;
    const hidden = rng.weighted(ranked.slice(0, 30), weight);
    const bots = BOTS.map((name) => {
      const picks = new Set<Entity>();
      while (picks.size < ANSWERS) picks.add(rng.weighted(ranked, weight));
      return { name, picks: [...picks] };
    });
    return {
      subtitle: subtitle(cat, group),
      goal: `Name ${ANSWERS} ${scope(cat, group)}. Match the hidden answer or a rival and you’re out. Rarer answers score more.`,
      mount(el, done) {
        const index = new AnswerIndex(pool);
        const mine: Entity[] = [];
        const list = h('ol.nm-mine');
        const finish = () => {
          t.stop();
          input.disabled = true;
          reveal();
        };
        const input = guessBox('Type an answer…', (text) => {
          const e = index.find(text);
          if (!e) return toast(el, 'Not on the list', 'bad');
          if (mine.includes(e)) return toast(el, 'Already said that', 'meh');
          mine.push(e);
          list.append(h('li', null, e.name));
          if (mine.length === ANSWERS) finish();
        });
        const t = timer(SECONDS, finish);
        el.append(t.el, h('div.nm', null, input, list));
        input.focus();

        const reveal = () => {
          const board = h('div.nm-board', null,
            ...bots.map((b) => h('div.nm-bot', null, h('b', null, b.name), ...b.picks.map((p) => h('span', null, p.name)))),
            h('div.nm-bot.hidden-answer', null, h('b', null, 'Hidden answer'), h('span', null, hidden.name)),
          );
          el.append(board);
          let score = 0;
          let out = false;
          const lines: HTMLElement[] = [];
          for (const e of mine) {
            const clash = e === hidden ? 'the hidden answer' : bots.find((b) => b.picks.includes(e))?.name;
            if (out) break;
            if (clash) {
              out = true;
              lines.push(h('li.bad', null, `${e.name} — matched ${clash}. You're out.`));
              continue;
            }
            const rarity = 1 - ranked.indexOf(e) / ranked.length;
            const pts = Math.round(120 + 213 * rarity);
            score += pts;
            lines.push(h('li.good', null, `${e.name} — unique, +${pts}`));
          }
          list.replaceChildren(...lines);
          setTimeout(() => done({ score: Math.min(1000, score), summary: out ? `Out after ${lines.length}` : `${mine.length} unique answers` }), 3500);
        };
      },
    };
  },
};
