import type { Entity } from './types';

type Attrs = Record<string, string | number | boolean | EventListener | undefined>;

/** Tiny element builder: h('div.card.big', { onclick }, child, 'text'). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K | `${K}.${string}`, attrs: Attrs | null = null, ...children: (Node | string | null | false | undefined)[]): HTMLElementTagNameMap[K] {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name as K);
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'html') el.innerHTML = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c !== null && c !== false && c !== undefined) el.append(c);
  return el;
}

/** Image with a small attribution line (Commons licenses ask for it). */
export function picture(e: Entity, cls = ''): HTMLElement {
  if (!e.img) return h(`div.pic.none${cls ? `.${cls}` : ''}`, null, h('span', null, e.name[0]));
  const fig = h(`figure.pic${cls ? `.${cls}` : ''}`, null, h('img', { src: e.img, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }));
  if (e.credit) fig.append(h('figcaption', null, h('a', { href: e.credit[2], target: '_blank', rel: 'noopener' }, `${e.credit[0]} · ${e.credit[1]}`)));
  return fig;
}

/** A guess box: Enter submits; returns the input so callers can focus/disable it. */
export function guessBox(placeholder: string, onGuess: (text: string) => void): HTMLInputElement {
  const input = h('input.guess', { placeholder, autocomplete: 'off', spellcheck: 'false' });
  input.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter') return;
    const v = input.value.trim();
    if (!v) return;
    input.value = '';
    onGuess(v);
  });
  return input;
}

/** Countdown bar. Calls onEnd once; stop() cancels. */
export function timer(seconds: number, onEnd: () => void, onTick?: (left: number) => void) {
  const bar = h('div.timer', null, h('div.timer-fill'));
  const fill = bar.firstElementChild as HTMLElement;
  const t0 = performance.now();
  let raf = 0;
  let stopped = false;
  const step = () => {
    if (stopped) return;
    const left = Math.max(0, seconds - (performance.now() - t0) / 1000);
    fill.style.transform = `scaleX(${left / seconds})`;
    bar.classList.toggle('low', left < Math.min(5, seconds * 0.25));
    onTick?.(left);
    if (left <= 0) {
      stopped = true;
      onEnd();
      return;
    }
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return {
    el: bar,
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
    },
    left: () => Math.max(0, seconds - (performance.now() - t0) / 1000),
  };
}

export function flash(el: HTMLElement, cls: 'good' | 'bad' | 'meh') {
  el.classList.remove('good', 'bad', 'meh');
  void el.offsetWidth;
  el.classList.add(cls);
}

export function toast(parent: HTMLElement, text: string, cls: 'good' | 'bad' | 'meh' = 'meh') {
  const t = h(`div.toast.${cls}`, null, text);
  parent.append(t);
  setTimeout(() => t.remove(), 1600);
}
