import type { Card, Category, Rarity } from '../engine/types';
import { RARITY_POINTS } from '../engine/decks';

export type CardSize = 'xs' | 'sm' | 'md' | 'lg';

export interface IconBundle {
  cards: Record<string, string>;
  themes: Record<string, string>;
  bodies: Record<string, string>;
  size: number;
}

let rarityOf: (id: string) => Rarity = () => 'common';
let icons: IconBundle = { cards: {}, themes: {}, bodies: {}, size: 512 };

export const setRarityLookup = (fn: (id: string) => Rarity) => (rarityOf = fn);
export const setIcons = (b: IconBundle) => (icons = b);
export const getRarity = (id: string) => rarityOf(id);

/** Inline SVG for a game-icons.net icon (inherits `color`). */
export function iconSvg(name: string | undefined, cls = 'icon') {
  const body = name && icons.bodies[name];
  if (!body) return '';
  return `<svg class="${cls}" viewBox="0 0 ${icons.size} ${icons.size}" aria-hidden="true">${body}</svg>`;
}

export const themeIcon = (themeId: string, cls?: string) => iconSvg(icons.themes[themeId], cls);

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Color cards are tinted with their own color rather than the category's. */
const SWATCH: Record<string, string> = {
  red: '#c8423f', orange: '#d9772b', yellow: '#d6b42c', green: '#3f9a52', blue: '#3a6fc4',
  purple: '#7c4ec0', pink: '#d0659a', black: '#2a2a2e', white: '#cfd2d8', brown: '#7a5436',
};

export function cardEl(card: Card, cat: Category, size: CardSize = 'md'): HTMLElement {
  const rarity = rarityOf(card.id);
  const el = document.createElement('div');
  el.className = `card card-${size} rarity-${rarity} kind-${card.kind}`;
  el.dataset.id = card.id;
  el.style.setProperty('--cat', (card.category === 'color' && SWATCH[card.id]) || cat.color);

  const art = `<div class="card-art">${iconSvg(icons.cards[card.id], 'card-icon')}</div>`;
  if (size === 'xs') {
    el.innerHTML = `<div class="card-inner">${art}</div>`;
    el.title = card.name;
    return el;
  }

  el.innerHTML = `
    <div class="card-inner">
      <div class="card-frame">
        ${art}
        <div class="card-points" title="${rarity} · ${RARITY_POINTS[rarity]} pt">${RARITY_POINTS[rarity]}</div>
        <div class="card-banner"><span class="card-name">${esc(card.name)}</span></div>
        <div class="card-gem" title="${rarity}"></div>
        <div class="card-text">${esc(card.desc)}</div>
        <div class="card-type">${esc(cat.label)}</div>
      </div>
      <div class="card-holo"></div>
      <div class="card-sparkle"></div>
      <div class="card-glare"></div>
    </div>`;
  fitName(el.querySelector('.card-name')!, card.name);
  attachTilt(el);
  return el;
}

/** A face-down card (riddle target). */
export function cardBack(size: CardSize = 'lg'): HTMLElement {
  const el = document.createElement('div');
  el.className = `card card-${size} card-back`;
  el.innerHTML = `<div class="card-inner"><div class="card-frame"><div class="back-mark">?</div></div></div>`;
  return el;
}

/** Long names shrink so they stay on the banner. */
function fitName(el: HTMLElement, name: string) {
  if (name.length > 22) el.style.fontSize = '0.52em';
  else if (name.length > 16) el.style.fontSize = '0.62em';
  else if (name.length > 12) el.style.fontSize = '0.74em';
  else if (name.length > 9) el.style.fontSize = '0.86em';
}

/** 2.5D tilt following the pointer; also drives holo + glare positions via CSS vars. */
function attachTilt(el: HTMLElement) {
  const inner = el.firstElementChild as HTMLElement;
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    inner.style.setProperty('--ry', `${(x - 0.5) * 16}deg`);
    inner.style.setProperty('--rx', `${(0.5 - y) * 16}deg`);
    inner.style.setProperty('--mx', `${x * 100}%`);
    inner.style.setProperty('--my', `${y * 100}%`);
    inner.style.setProperty('--hyp', `${Math.min(1, Math.hypot(x - 0.5, y - 0.5) * 2)}`);
    el.classList.add('tilting');
  });
  el.addEventListener('pointerleave', () => {
    inner.style.setProperty('--rx', '0deg');
    inner.style.setProperty('--ry', '0deg');
    el.classList.remove('tilting');
  });
}
