// Picture Reveal: name the picture before its letters fill in. Faster = more points.
import { known } from '../data';
import { matches } from '../match';
import type { Entity } from '../types';
import { guessBox, h, picture, toast, tools } from '../ui';
import type { Mode } from './types';

const IMAGES = 3;
const SECONDS = 24;

export const reveal: Mode = {
  id: 'reveal',
  name: 'Picture Reveal',
  blurb: 'Name the picture as its letters appear. Faster is better.',
  build({ cat, rng }) {
    if (!cat.images) return null;
    const pool = known(cat, 0.3, 40).filter((e) => e.img && e.name.length <= 28 && /[a-z]/i.test(e.name));
    if (pool.length < IMAGES * 3) return null;
    const picks = rng.sample(pool, IMAGES);
    return {
      subtitle: cat.label,
      goal: `Name each picture before the letters fill in. ${IMAGES} pictures.`,
      mount(el, done) {
        let i = 0;
        let total = 0;
        const stage = h('div.rv');
        el.append(stage);
        const next = () => {
          const e: Entity = picks[i];
          const letters = [...e.name];
          const hiddenIdx = rng.shuffle(letters.map((c, k) => (/[\p{L}\p{N}]/u.test(c) ? k : -1)).filter((k) => k >= 0));
          const shown = new Set<number>();
          const blanks = h('div.rv-blanks');
          const draw = () =>
            blanks.replaceChildren(...letters.map((c, k) => h(`span.rv-slot${/\s/.test(c) ? '.space' : ''}`, null, !/[\p{L}\p{N}]/u.test(c) || shown.has(k) ? c : '')));
          const step = (SECONDS * 1000) / (hiddenIdx.length + 1);
          let finished = false;
          const end = (won: boolean) => {
            if (finished) return;
            finished = true;
            clearInterval(iv);
            input.disabled = true;
            bar.lock();
            letters.forEach((_, k) => shown.add(k));
            draw();
            const pts = won ? Math.round(150 + 850 * Math.max(0, (hiddenIdx.length - revealed) / hiddenIdx.length)) : 0;
            total += pts;
            note.textContent = won ? `${e.name}! +${pts}` : `It was ${e.name}.`;
            note.className = `rv-note ${won ? 'good' : 'bad'}`;
            setTimeout(() => {
              i++;
              if (i >= picks.length) done({ score: Math.round(total / picks.length), summary: `${Math.round(total / picks.length)} avg` });
              else next();
            }, 1800);
          };
          let revealed = 0;
          const iv = setInterval(() => {
            if (revealed >= hiddenIdx.length) return end(false);
            shown.add(hiddenIdx[revealed++]);
            draw();
          }, step);
          // a hint fills in a fifth of the letters, which costs what waiting for them would
          const bar = tools({
            hint: () => {
              const n = Math.max(1, Math.round(hiddenIdx.length * 0.2));
              for (let k = 0; k < n && revealed < hiddenIdx.length - 1; k++) shown.add(hiddenIdx[revealed++]);
              draw();
              input.focus();
              return revealed < hiddenIdx.length - 1;
            },
            hintLabel: 'Hint: more letters',
            skip: () => end(false),
            skipLabel: "I don't know",
          });
          const note = h('div.rv-note', null, `Picture ${i + 1} of ${picks.length}`);
          const input = guessBox('What is it?', (text) => (matches(text, e) ? end(true) : toast(el, 'Nope', 'bad')));
          draw();
          stage.replaceChildren(picture(e, 'large'), blanks, input, bar.el, note);
          input.focus();
        };
        next();
      },
    };
  },
};
