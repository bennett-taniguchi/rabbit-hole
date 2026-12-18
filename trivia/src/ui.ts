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

/** Line icons (24×24, stroke = currentColor) for games and controls. */
const ICON_PATHS: Record<string, string> = {
  reveal: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  connections: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
  world: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  yearguess: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  oddone: '<circle cx="7" cy="7" r="3"/><circle cx="17" cy="7" r="3"/><circle cx="7" cy="17" r="3"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  matchup: '<path d="M9 7H6a4 4 0 0 0 0 8h3M15 7h3a4 4 0 0 1 0 8h-3M8 11h8"/>',
  sortit: '<path d="M4 4h6v16H4zM14 4h6v16h-6z"/><path d="m7 9 0 6M17 9v6"/>',
  closeness: '<path d="M12 3c3 4 6 6.5 6 10a6 6 0 0 1-12 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3 0-5.5 2-8.5z"/>',
  topn: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>',
  nomatch: '<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
  higherlower: '<path d="m7 10 5-5 5 5M7 14l5 5 5-5"/>',
  timeline: '<path d="M3 12h18"/><circle cx="6" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18" cy="12" r="2"/>',
  realfake: '<path d="m5 12 4 4 10-10"/>',
  hint: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  skip: '<path d="m5 5 8 7-8 7zM17 5v14"/>',
};

export function icon(name: string, cls = 'icon'): HTMLElement {
  return h(`span.${cls}`, { 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name] ?? ''}</svg>` });
}

/**
 * Hint and skip buttons for a game. `hint` returns false when no hints are left; the
 * label shows what the next hint costs. Either button can be left out.
 */
export function tools(opts: { hint?: () => boolean | void; hintLabel?: string; skip?: () => void; skipLabel?: string }) {
  const hintBtn = opts.hint ? h('button.tool', { type: 'button' }, icon('hint'), h('span', null, opts.hintLabel ?? 'Hint')) : null;
  const skipBtn = opts.skip ? h('button.tool', { type: 'button' }, icon('skip'), h('span', null, opts.skipLabel ?? 'Skip')) : null;
  hintBtn?.addEventListener('click', () => {
    if (opts.hint!() === false) hintBtn.disabled = true;
  });
  skipBtn?.addEventListener('click', () => opts.skip!());
  const el = h('div.tools', null, hintBtn, skipBtn);
  return {
    el,
    /** turn both off, e.g. while an answer is showing */
    lock(on = true) {
      for (const b of [hintBtn, skipBtn]) if (b) b.toggleAttribute('data-locked', on);
    },
    setHintLabel(text: string) {
      if (hintBtn) hintBtn.lastElementChild!.textContent = text;
    },
    disableHint() {
      if (hintBtn) hintBtn.disabled = true;
    },
  };
}

/** Animates a number in an element from one value to another. */
export function countUp(el: HTMLElement, from: number, to: number, ms = 700, fmt = (n: number) => n.toLocaleString('en-US')) {
  const t0 = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / ms);
    el.textContent = fmt(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
