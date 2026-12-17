import './style.css';
import { Combiner, MAX_INPUTS } from './engine/combine';
import { FREE_PLAY_START, RARITY_POINTS } from './engine/decks';
import { Forge } from './engine/forge';
import { LogicEngine, type KgBundle, type Reason } from './engine/logic';
import { EditEngine, type CardAttrs } from './engine/edits';
import { TIERS } from './engine/tiers';
import type { CardBundle, Category, GameData, Rarity, Riddle, Theme } from './engine/types';
import { GAUNTLET, Game, type Mode } from './game';
import { cardBack, cardEl, getRarity, iconSvg, setIcons, setRarityLookup, themeIcon, type CardSize, type IconBundle } from './ui/card';
import { Particles } from './ui/particles';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const els = {
  play: $('#play'),
  altar: $('#altar'),
  slots: [...document.querySelectorAll<HTMLElement>('.slot')],
  forge: $<HTMLButtonElement>('#forge'),
  stage: $('#result-stage'),
  clues: $('#clues'),
  toast: $('#toast'),
  deck: $('#deck'),
  filter: $<HTMLInputElement>('#filter'),
  chips: $('#chips'),
  deckCount: $('#deck-count'),
  objective: $('#objective'),
  stats: $('#stats'),
  tierProgress: $('#tier-progress'),
  tpCurrent: $('#tp-current'),
  tpNext: $('#tp-next'),
  tpFill: $('#tp-fill'),
  preview: $('#preview'),
  modal: $('#modal'),
  loading: $('#loading'),
};

let combiner: Combiner;
let forge: Forge;
let categories = new Map<string, Category>();
let data: GameData;
let game: Game;
let particles: Particles;
let busy = false;
let catFilter: string | null = null;
let freshIds = new Set<string>();
let ending = false;

// ───────────── boot ─────────────

async function boot() {
  const [bundle, vecBuf, gameData, kg, icons, attrs] = await Promise.all([
    fetch('data/cards.json').then((r) => r.json() as Promise<CardBundle>),
    fetch('data/vectors.bin').then((r) => r.arrayBuffer()),
    fetch('data/game.json').then((r) => r.json() as Promise<GameData>),
    fetch('data/kg.json').then((r) => r.json() as Promise<KgBundle>),
    fetch('data/icons.json').then((r) => r.json() as Promise<IconBundle>),
    fetch('data/attributes.json').then((r) => r.json() as Promise<Record<string, CardAttrs>>),
  ]);
  combiner = new Combiner(bundle, new Float32Array(vecBuf));
  forge = new Forge(combiner, new LogicEngine(bundle.cards, kg), new EditEngine(combiner, attrs));
  categories = new Map(bundle.categories.map((c) => [c.id, c]));
  data = gameData;
  setRarityLookup((id) => data.rarity[id] ?? 'common');
  setIcons(icons);
  particles = new Particles($<HTMLCanvasElement>('#fx'));
  bindInput();
  setInterval(tick, 100);
  els.loading.remove();
  startGame({ kind: 'free' }, FREE_PLAY_START, false);
  showMenu();
}

const card = (id: string) => combiner.card(id);
const cat = (id: string) => categories.get(card(id).category)!;
const makeCard = (id: string, size: CardSize = 'md') => cardEl(card(id), cat(id), size);
const points = (id: string) => RARITY_POINTS[getRarity(id)];
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Index of the highest tier reached for a theme score (-1 = none yet). */
const tierIndex = (theme: Theme, score: number) => theme.thresholds.reduce((best, t, i) => (score >= t ? i : best), -1);

// ───────────── game lifecycle ─────────────

function startGame(mode: Mode, start: string[], begin = true) {
  game = new Game(forge, mode, start, points);
  freshIds = new Set();
  catFilter = null;
  ending = false;
  els.filter.value = '';
  els.stage.innerHTML = '';
  renderObjective();
  renderClues();
  renderAltar();
  renderDeck();
  if (begin) game.start();
  tick();
}

function renderObjective() {
  const { mode } = game;
  els.tierProgress.hidden = mode.kind !== 'theme';
  let iconHtml = '';
  let kicker = '';
  let title = '';
  let count = '';
  if (mode.kind === 'theme') {
    iconHtml = themeIcon(mode.theme.id, 'obj-icon');
    kicker = `Theme Rush · ${esc(mode.theme.name)}`;
    title = `Make things that are <em>${esc(mode.theme.prompt)}</em>`;
  } else if (mode.kind === 'gauntlet' && game.objective) {
    const o = game.objective;
    iconHtml = themeIcon(o.theme.id, 'obj-icon');
    kicker = `Gauntlet · Stage ${game.stagesCleared + 1}`;
    title = `Make ${o.need} that ${o.need === 1 ? 'is' : 'are'} <em>${esc(o.theme.prompt)}</em>`;
    count = `<div class="obj-count"><b>${o.got}</b>/${o.need}</div>`;
  } else if (mode.kind === 'riddle') {
    iconHtml = iconSvg('uncertainty', 'obj-icon') || iconSvg('magnifying-glass', 'obj-icon');
    kicker = 'Riddle';
    title = 'Forge the hidden card';
  } else {
    iconHtml = iconSvg('anvil', 'obj-icon');
    kicker = 'Sandbox';
    title = 'Free Play';
  }
  els.objective.innerHTML = `${iconHtml}<div class="obj-text"><div class="obj-kicker">${kicker}</div><div class="obj-title">${title}</div></div>${count}`;
}

function renderStats() {
  const { mode } = game;
  const stat = (label: string, value: string, cls = '') => `<div class="stat ${cls}"><span class="stat-label">${label}</span><span class="stat-value">${value}</span></div>`;
  if (mode.kind === 'theme' || mode.kind === 'gauntlet') {
    const left = game.remaining();
    const urgent = game.startedAt > 0 && left <= 10 && left > 0 ? 'urgent' : '';
    const second = mode.kind === 'theme' ? stat('Score', String(game.score)) : stat('Stages', String(game.stagesCleared));
    els.stats.innerHTML = stat('Time', formatTime(Math.ceil(left)), urgent) + second + stat('Found', String(game.found.length));
  } else if (mode.kind === 'riddle') {
    els.stats.innerHTML = stat('Forges', `${game.forgesLeft()}`, game.forgesLeft() <= 1 ? 'urgent' : '') + stat('Par', String(mode.riddle.par)) + stat('Time', formatTime(game.elapsed()));
  } else {
    els.stats.innerHTML = stat('Time', formatTime(game.elapsed())) + stat('Created', String(game.creations)) + stat('Found', `${game.deck.length}/${combiner.cards.length}`);
  }
}

function tick() {
  if (!game) return;
  renderStats();
  if (game.mode.kind === 'theme') updateTierProgress(game.mode.theme);
  if ((game.mode.kind === 'theme' || game.mode.kind === 'gauntlet') && game.over && !ending && game.startedAt) endTimedRun();
}

function updateTierProgress(theme: Theme) {
  const i = tierIndex(theme, game.score);
  const cur = i >= 0 ? TIERS[i] : null;
  const next = TIERS[i + 1];
  els.tpCurrent.textContent = cur ? cur.label : 'Unranked';
  els.tpCurrent.style.color = cur?.color ?? '';
  if (next) {
    const lo = i >= 0 ? theme.thresholds[i] : 0;
    const hi = theme.thresholds[i + 1];
    els.tpFill.style.width = `${Math.min(100, ((game.score - lo) / (hi - lo)) * 100)}%`;
    els.tpFill.style.background = next.color;
    els.tpNext.textContent = `${next.label} ${hi}`;
  } else {
    els.tpFill.style.width = '100%';
    els.tpNext.textContent = 'Max';
  }
}

// ───────────── riddle clue panel ─────────────

function renderClues() {
  const r = game.riddle;
  els.clues.hidden = !r;
  els.play.classList.toggle('has-clues', !!r);
  if (!r) return;
  const shown = game.cluesShown();
  els.clues.innerHTML = `<div class="clues-head">Hidden card</div><div class="clues-card"></div>
    <ol class="clue-list">${r.clues
      .map((c, i) => (i < shown ? `<li>${esc(c)}</li>` : `<li class="locked">Unlocks after ${i - shown + 1} more forge${i - shown ? 's' : ''}</li>`))
      .join('')}</ol>
    <div class="pips">${Array.from({ length: r.budget }, (_, i) => `<span class="pip${i < game.attempts ? ' used' : ''}"></span>`).join('')}</div>`;
  els.clues.querySelector('.clues-card')!.append(game.won ? makeCard(r.target, 'sm') : cardBack('sm'));
}

// ───────────── deck ─────────────

function visibleDeck() {
  const q = els.filter.value.trim().toLowerCase();
  return game.deck.filter((id) => {
    const c = card(id);
    if (catFilter && c.category !== catFilter) return false;
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || cat(id).label.toLowerCase().includes(q);
  });
}

function renderDeck() {
  const scroll = els.deck.scrollLeft;
  els.deck.innerHTML = '';
  const ids = visibleDeck();
  for (const id of ids) {
    const el = makeCard(id, 'sm');
    el.classList.toggle('in-altar', game.altar.includes(id));
    el.classList.toggle('fresh', freshIds.has(id));
    if (game.found.includes(id)) el.classList.add('on-theme');
    enableDrag(el, id);
    enablePreview(el, id);
    els.deck.append(el);
  }
  if (!ids.length) els.deck.innerHTML = `<div class="deck-empty">No cards match “${esc(els.filter.value)}”</div>`;
  els.deck.scrollLeft = scroll;
  els.deckCount.textContent = `${ids.length}${ids.length !== game.deck.length ? ` of ${game.deck.length}` : ''} cards`;
  renderChips();
}

function renderChips() {
  const present = [...new Set(game.deck.map((id) => card(id).category))];
  const order = [...categories.keys()];
  present.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  els.chips.innerHTML = '';
  const chip = (label: string, id: string | null, color?: string) => {
    const b = document.createElement('button');
    b.className = 'chip' + (catFilter === id ? ' active' : '');
    b.innerHTML = `${color ? `<i style="background:${color}"></i>` : ''}${esc(label)}`;
    b.onclick = () => {
      catFilter = catFilter === id ? null : id;
      renderDeck();
    };
    els.chips.append(b);
  };
  chip('All', null);
  for (const id of present) chip(categories.get(id)!.label, id, categories.get(id)!.color);
}

// ───────────── hover preview ─────────────

function enablePreview(el: HTMLElement, id: string) {
  el.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse' || busy || document.querySelector('.ghost')) return;
    showPreview(el, id);
  });
  el.addEventListener('pointerleave', hidePreview);
  el.addEventListener('pointerdown', hidePreview);
}

function showPreview(anchor: HTMLElement, id: string) {
  els.preview.innerHTML = '';
  els.preview.append(makeCard(id, 'lg'));
  const r = anchor.getBoundingClientRect();
  const w = 230;
  els.preview.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
  els.preview.style.bottom = `${innerHeight - r.top + 12}px`;
  els.preview.classList.add('show');
}

function hidePreview() {
  els.preview.classList.remove('show');
}

// ───────────── drag & drop ─────────────

function enableDrag(el: HTMLElement, id: string) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || busy) return;
    const sx = e.clientX;
    const sy = e.clientY;
    let ghost: HTMLElement | null = null;
    const overPlay = (x: number, y: number) => {
      const r = els.play.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (!ghost) {
        if (Math.hypot(dx, dy) < 8) return;
        // On touch, horizontal motion means "scroll the deck", not "drag".
        if (ev.pointerType === 'touch' && Math.abs(dx) > Math.abs(dy)) return cleanup();
        ghost = makeCard(id, 'md');
        ghost.classList.add('ghost');
        document.body.append(ghost);
        el.classList.add('drag-src');
        els.play.classList.add('drop-ready');
      }
      ghost.style.left = `${ev.clientX}px`;
      ghost.style.top = `${ev.clientY}px`;
      els.play.classList.toggle('drop-hover', overPlay(ev.clientX, ev.clientY));
    };
    const up = (ev: PointerEvent) => {
      if (!ghost) placeInAltar(id, el.getBoundingClientRect());
      else if (overPlay(ev.clientX, ev.clientY)) placeInAltar(id, ghost.getBoundingClientRect());
      cleanup();
    };
    const cleanup = () => {
      ghost?.remove();
      el.classList.remove('drag-src');
      els.play.classList.remove('drop-ready', 'drop-hover');
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', cleanup);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', cleanup);
  });
}

function placeInAltar(id: string, from?: DOMRect) {
  if (busy || game.over) return;
  const res = game.addToAltar(id);
  if (res === 'dup') {
    const slot = els.slots.find((s) => s.firstElementChild?.getAttribute('data-id') === id);
    shake(slot?.firstElementChild as HTMLElement);
    toast('That card is already on the altar');
    return;
  }
  if (res === 'full') {
    shake(els.altar);
    toast(`Up to ${MAX_INPUTS} cards per combination`);
    return;
  }
  renderAltar(id, from);
  markDeckAltar();
}

function markDeckAltar() {
  for (const el of els.deck.querySelectorAll<HTMLElement>('.card')) el.classList.toggle('in-altar', game.altar.includes(el.dataset.id!));
}

// ───────────── altar ─────────────

function renderAltar(flyId?: string, from?: DOMRect) {
  els.slots.forEach((slot, i) => {
    slot.innerHTML = '';
    const id = game.altar[i];
    slot.classList.toggle('filled', !!id);
    if (!id) return;
    const el = makeCard(id, 'md');
    el.addEventListener('click', () => {
      if (busy) return;
      game.removeFromAltar(id);
      renderAltar();
      markDeckAltar();
    });
    slot.append(el);
    if (id === flyId && from) flyFrom(el, from);
  });
  els.forge.classList.toggle('ready', game.altar.length >= 2 && !game.over);
}

/** FLIP: animate an element from a previous screen rect to where it is now. */
function flyFrom(el: HTMLElement, from: DOMRect) {
  const to = el.getBoundingClientRect();
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width})` }, { transform: 'none' }], {
    duration: 320,
    easing: 'cubic-bezier(.2,.8,.3,1)',
  });
}

// ───────────── forge ─────────────

function altarCenter() {
  const r = els.altar.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

const RARITY_COLORS: Record<Rarity, string> = { common: '#c9ced8', rare: '#5aa7f0', epic: '#a77ef0', legendary: '#e8b84a' };

async function doForge() {
  if (busy || game.over) return;
  if (game.altar.length < 2) {
    shake(els.forge);
    toast('Place at least 2 cards on the altar');
    return;
  }
  if (!game.startedAt) game.start();
  busy = true;
  hidePreview();
  const colors = game.altar.map((id) => cat(id).color);
  const c = altarCenter();
  els.forge.classList.add('pressed');
  setTimeout(() => els.forge.classList.remove('pressed'), 160);

  for (const slot of els.slots) {
    const el = slot.firstElementChild as HTMLElement | null;
    if (!el) continue;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--tx', `${c.x - (r.left + r.width / 2)}px`);
    el.style.setProperty('--ty', `${c.y - (r.top + r.height / 2)}px`);
    el.classList.add('merging');
  }
  particles.implode(c.x, c.y, colors, 32);
  await sleep(380);

  const out = game.forgeAltar();
  if (out.kind === 'fizzle') {
    particles.smoke(c.x, c.y);
    for (const slot of els.slots) slot.firstElementChild?.classList.remove('merging');
    shake(els.altar);
    toast(game.riddle ? 'No result. One forge used.' : 'No result');
    renderClues();
    busy = false;
    if (out.lost) endRiddle();
    return;
  }
  if (out.kind !== 'new' && out.kind !== 'known') {
    busy = false;
    return;
  }

  const id = out.id;
  const isNew = out.kind === 'new';
  const rarity = getRarity(id);
  particles.burst(c.x, c.y, [RARITY_COLORS[rarity], cat(id).color, '#fff'], isNew ? 60 : 24, isNew ? 8 : 4);

  els.slots.forEach((s) => (s.innerHTML = ''));
  els.stage.innerHTML = '';
  const reveal = makeCard(id, 'lg');
  reveal.classList.add('reveal', isNew ? 'is-new' : 'is-known');
  // A split (Strip) shows its second card next to the first.
  const extras = out.extra.map((x) => {
    const el = makeCard(x, 'lg');
    el.classList.add('reveal', out.newIds.includes(x) ? 'is-new' : 'is-known');
    return el;
  });
  const badge = document.createElement('div');
  badge.className = 'reveal-badge';
  if (out.won) badge.textContent = 'Solved';
  else if (out.onTheme) badge.textContent = `+${out.points}  ${rarity}`;
  else if (isNew && out.extra.length) badge.textContent = `New · ${out.newIds.map((x) => card(x).name).join(', ')}`;
  else if (isNew) badge.textContent = game.theme ? `New · not ${game.theme.prompt}` : `New · ${rarity}`;
  else badge.textContent = 'Already found';
  if (out.onTheme || out.won) badge.classList.add('scored');
  else if (!isNew || game.theme) badge.classList.add('muted');
  reveal.append(badge);
  (extras.at(-1) ?? reveal).append(reasonsEl(out.reasons));
  els.stage.append(reveal, ...extras);
  els.stage.classList.toggle('split', extras.length > 0);

  if (out.onTheme) floatText(`+${out.points}`, c.x - 160, c.y - 60, RARITY_COLORS[rarity]);
  if (isNew) {
    for (const nid of out.newIds) freshIds.add(nid);
    setTimeout(() => {
      for (const nid of out.newIds) {
        freshIds.delete(nid);
        els.deck.querySelector(`[data-id="${nid}"]`)?.classList.remove('fresh');
      }
    }, 4000);
    renderDeck();
    els.deck.scrollTo({ left: 0, behavior: 'smooth' });
  }
  if (out.stageCleared) {
    particles.confetti(90);
    toast(`Stage cleared · +${GAUNTLET.bonusSeconds}s`);
    game.nextObjective();
  }
  renderObjective();
  renderClues();
  tick();

  if (out.won) {
    particles.confetti();
    await sleep(1400);
    busy = false;
    endRiddle();
    return;
  }
  await sleep(isNew ? 1100 : 750);
  const from = reveal.getBoundingClientRect();
  els.stage.innerHTML = '';
  renderAltar(id, from);
  els.stage.classList.remove('split');
  markDeckAltar();
  busy = false;
  if (game.riddle && game.over) endRiddle();
}

function reasonsEl(reasons: Reason[]) {
  const el = document.createElement('div');
  el.className = 'reveal-reasons';
  el.innerHTML = reasons.map((r) => `<div>${esc(r.text)}</div>`).join('');
  return el;
}

// ───────────── feedback ─────────────

function shake(el?: HTMLElement | null) {
  el?.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 260 });
}

let toastTimer = 0;
function toast(msg: string) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => els.toast.classList.remove('show'), 1800);
}

function floatText(text: string, x: number, y: number, color: string) {
  const el = document.createElement('div');
  el.className = 'float-text';
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.color = color;
  document.body.append(el);
  el.addEventListener('animationend', () => el.remove());
}

// ───────────── modals ─────────────

function openModal(html: string, onMount?: (root: HTMLElement) => void, wide = false) {
  hidePreview();
  els.modal.innerHTML = `<div class="modal${wide ? ' wide' : ''}">${html}</div>`;
  els.modal.classList.add('open');
  onMount?.(els.modal.firstElementChild as HTMLElement);
}

function closeModal() {
  els.modal.classList.remove('open');
  els.modal.innerHTML = '';
}

const modalOpen = () => els.modal.classList.contains('open');
const on = (root: HTMLElement, sel: string, fn: () => void) => {
  const el = root.querySelector<HTMLElement>(sel);
  if (el) el.onclick = fn;
};

function showMenu() {
  const running = game?.startedAt && !game.over && game.mode.kind !== 'free';
  const mode = (id: string, icon: string, title: string, desc: string, meta: string) => `
    <button class="mode-card" data-mode="${id}">
      ${iconSvg(icon, 'mode-icon')}
      <span class="mode-title">${title}</span>
      <span class="mode-desc">${desc}</span>
      <span class="mode-meta">${meta}</span>
    </button>`;
  const solved = data.riddles.filter((r) => getBest(r.id)?.forges !== undefined).length;
  openModal(
    `<div class="menu-head"><h1 class="wordmark">Concept Forge</h1><p class="sub">Combine cards to make new ones.</p></div>
     <div class="mode-grid">
       ${mode('rush', 'stopwatch', 'Theme Rush', 'Two minutes. Make as many cards as you can that fit one theme.', `${data.themes.length} themes`)}
       ${mode('gauntlet', 'stairs-goal', 'Gauntlet', 'Clear objective after objective. Each clear adds time.', `Best: ${getBest('gauntlet')?.stages ?? 0} stages`)}
       ${mode('riddle', 'uncertainty', 'Riddles', 'Deduce a hidden card from clues. Every forge counts.', `${solved} / ${data.riddles.length} solved`)}
       ${mode('free', 'anvil', 'Free Play', 'No clock. Discover everything.', `${combiner.cards.length} cards`)}
     </div>
     <div class="menu-foot">
       ${running ? '<button class="btn" id="resume">Resume</button>' : ''}
       <button class="link" id="credits">Credits &amp; licenses</button>
     </div>`,
    (root) => {
      root.querySelectorAll<HTMLElement>('.mode-card').forEach((b) => {
        b.onclick = () => {
          const m = b.dataset.mode;
          if (m === 'rush') showThemePicker();
          else if (m === 'gauntlet') showGauntletIntro();
          else if (m === 'riddle') showRiddlePicker();
          else (closeModal(), startGame({ kind: 'free' }, FREE_PLAY_START));
        };
      });
      on(root, '#resume', closeModal);
      on(root, '#credits', showCredits);
    },
    true,
  );
}

function backHeader(title: string, sub = '') {
  return `<div class="sub-head"><button class="back" id="back" aria-label="Back">‹</button><div><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}</div></div>`;
}

function showThemePicker() {
  openModal(
    `${backHeader('Theme Rush', 'Rarer cards score more: common 1, rare 2, epic 3, legendary 5.')}
     <div class="theme-grid">${data.themes
       .map((t) => {
         const best = getBest(`theme:${t.id}`);
         const bt = best?.score !== undefined ? tierIndex(t, best.score) : -1;
         return `<button class="theme-tile" data-id="${t.id}" ${bt >= 0 ? `style="--tier:${TIERS[bt].color}"` : ''}>
           ${themeIcon(t.id, 'tt-icon')}
           <span class="tt-name">${esc(t.name)}</span>
           <span class="tt-prompt">${esc(t.prompt)}</span>
           <span class="tt-best">${bt >= 0 ? `${TIERS[bt].label} · ${best!.score}` : '—'}</span>
         </button>`;
       })
       .join('')}</div>`,
    (root) => {
      on(root, '#back', showMenu);
      root.querySelectorAll<HTMLElement>('.theme-tile').forEach((b) => (b.onclick = () => showThemeIntro(data.themes.find((t) => t.id === b.dataset.id)!)));
    },
    true,
  );
}

function tierRow(theme: Theme, score?: number) {
  const reached = score === undefined ? -1 : tierIndex(theme, score);
  return `<div class="tier-row">${TIERS.map(
    (t, i) => `<div class="tier-cell${i <= reached ? ' got' : ''}" style="--tier:${t.color}"><span>${t.label}</span><b>${theme.thresholds[i]}</b></div>`,
  ).join('')}</div>`;
}

function deckPreview(ids: string[]) {
  return `<div class="label">Starting deck</div><div class="mini-deck">${ids.map(() => '<span></span>').join('')}</div>`;
}

function fillMiniDeck(root: HTMLElement, ids: string[]) {
  const spots = root.querySelectorAll('.mini-deck span');
  ids.forEach((id, i) => spots[i].replaceWith(makeCard(id, 'xs')));
}

function showThemeIntro(theme: Theme) {
  openModal(
    `${backHeader(esc(theme.name))}
     <div class="intro">${themeIcon(theme.id, 'intro-icon')}<p class="intro-prompt">Make things that are <em>${esc(theme.prompt)}</em></p>
     <p class="sub">${formatTime(theme.seconds)} on the clock</p></div>
     ${tierRow(theme)}
     ${deckPreview(theme.start)}
     <div class="actions"><button class="btn primary" id="go">Start</button></div>`,
    (root) => {
      fillMiniDeck(root, theme.start);
      on(root, '#back', showThemePicker);
      on(root, '#go', () => (closeModal(), startGame({ kind: 'theme', theme }, theme.start)));
    },
  );
}

let gauntletDeck = 0;

function showGauntletIntro(reroll = true) {
  const decks = data.gauntletDecks;
  if (reroll) gauntletDeck = (gauntletDeck + 1 + Math.floor(Math.random() * (decks.length - 1))) % decks.length;
  const start = decks[gauntletDeck];
  openModal(
    `${backHeader('Gauntlet')}
     <div class="intro">${iconSvg('stairs-goal', 'intro-icon')}
       <p class="intro-prompt">Each stage asks for a few cards of one kind.</p>
       <p class="sub">Start with ${GAUNTLET.startSeconds}s. Clearing a stage adds ${GAUNTLET.bonusSeconds}s and the next one asks for more.</p></div>
     ${deckPreview(start)}
     <div class="actions"><span class="deck-no">Deck ${gauntletDeck + 1} of ${decks.length}</span><button class="btn" id="reroll">New deck</button><button class="btn primary" id="go">Start</button></div>`,
    (root) => {
      fillMiniDeck(root, start);
      on(root, '#back', showMenu);
      on(root, '#reroll', () => showGauntletIntro(true));
      on(root, '#go', () => (closeModal(), startGame({ kind: 'gauntlet', themes: data.themes }, start)));
    },
  );
}

async function endTimedRun() {
  ending = true;
  while (busy) await sleep(50);
  renderAltar();
  toast('Time');
  await sleep(600);
  if (game.mode.kind === 'theme') endTheme(game.mode.theme);
  else endGauntlet();
}

function endTheme(theme: Theme) {
  const score = game.score;
  const reached = tierIndex(theme, score);
  const prev = getBest(`theme:${theme.id}`);
  saveBest(`theme:${theme.id}`, { score });
  if (reached >= 4) particles.confetti();
  const missed = theme.members.filter((m) => !game.found.includes(m) && !theme.start.includes(m));
  openModal(
    `<div class="result-head"><span class="kicker">${esc(theme.name)}</span><h2 class="result-title" ${reached >= 0 ? `style="color:${TIERS[reached].color}"` : ''}>${reached >= 0 ? TIERS[reached].label : 'Unranked'}</h2>
     <p class="sub"><b>${score}</b> points · ${game.found.length} found · ${game.attempts} forges${prev?.score !== undefined && score > prev.score ? ' · personal best' : ''}</p></div>
     ${tierRow(theme, score)}
     <div class="label">Found</div><div class="found-grid" id="found"></div>
     <details class="more"><summary>${missed.length} you could have made</summary><div class="found-grid" id="missed"></div></details>
     <div class="actions"><button class="btn" id="menu">Menu</button><button class="btn primary" id="retry">Play again</button></div>`,
    (root) => {
      const found = root.querySelector('#found')!;
      if (!game.found.length) found.innerHTML = '<p class="sub">None this time.</p>';
      for (const id of game.found) found.append(makeCard(id, 'sm'));
      for (const id of missed) root.querySelector('#missed')!.append(makeCard(id, 'sm'));
      on(root, '#menu', showMenu);
      on(root, '#retry', () => showThemeIntro(theme));
    },
    true,
  );
}

function endGauntlet() {
  const stages = game.stagesCleared;
  const prev = getBest('gauntlet');
  saveBest('gauntlet', { stages });
  openModal(
    `<div class="result-head"><span class="kicker">Gauntlet</span><h2 class="result-title">${stages} stage${stages === 1 ? '' : 's'}</h2>
     <p class="sub">${game.found.length} objective cards · ${game.attempts} forges${prev?.stages !== undefined && stages > prev.stages ? ' · personal best' : ''}</p></div>
     <div class="label">Found</div><div class="found-grid" id="found"></div>
     <div class="actions"><button class="btn" id="menu">Menu</button><button class="btn primary" id="retry">Play again</button></div>`,
    (root) => {
      for (const id of game.found) root.querySelector('#found')!.append(makeCard(id, 'sm'));
      on(root, '#menu', showMenu);
      on(root, '#retry', () => showGauntletIntro(true));
    },
    true,
  );
}

// ───────────── riddles ─────────────

function dailyRiddle() {
  const d = new Date();
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  return data.riddles[day % data.riddles.length];
}

function showRiddlePicker() {
  const daily = dailyRiddle();
  const row = (r: Riddle, i: number) => {
    const best = getBest(r.id);
    const done = best?.forges !== undefined;
    return `<button class="riddle-row" data-id="${r.id}"><span class="rr-num">${String(i + 1).padStart(3, '0')}</span>
      <span class="rr-diff d${r.par}">${r.par === 1 ? 'One step' : 'Two steps'}</span>
      <span class="rr-name">${done ? esc(card(r.target).name) : 'Unsolved'}</span>
      <span class="rr-best">${done ? `${best!.forges} forge${best!.forges === 1 ? '' : 's'}` : ''}</span></button>`;
  };
  openModal(
    `${backHeader('Riddles', 'A card is hidden. Clues describe it. You have a few forges, and a combination that makes nothing still costs one.')}
     <button class="daily" id="daily">${iconSvg('calendar', 'daily-icon')}<span><b>Daily riddle</b><br><span class="sub">Same puzzle for everyone today</span></span></button>
     <div class="riddle-list">${data.riddles.map(row).join('')}</div>`,
    (root) => {
      on(root, '#back', showMenu);
      on(root, '#daily', () => startRiddle(daily));
      root.querySelectorAll<HTMLElement>('.riddle-row').forEach((b) => (b.onclick = () => startRiddle(data.riddles.find((r) => r.id === b.dataset.id)!)));
    },
    true,
  );
}

function startRiddle(r: Riddle) {
  closeModal();
  startGame({ kind: 'riddle', riddle: r }, r.start);
}

function endRiddle() {
  const r = game.riddle!;
  const won = game.won;
  if (won) saveBest(r.id, { forges: game.attempts });
  renderClues();
  const next = data.riddles[(data.riddles.indexOf(r) + 1) % data.riddles.length];
  openModal(
    `<div class="result-head"><span class="kicker">Riddle</span><h2 class="result-title">${won ? 'Solved' : 'Out of forges'}</h2>
     <p class="sub">${won ? `${game.attempts} forge${game.attempts === 1 ? '' : 's'} · par ${r.par}` : 'The hidden card was'}</p></div>
     <div class="intro-target" id="target"></div>
     <div class="label">One way to make it</div>${routeHtml(r.solution)}
     <div class="actions"><button class="btn" id="menu">Riddles</button>${won ? '' : '<button class="btn" id="retry">Try again</button>'}<button class="btn primary" id="next">Next riddle</button></div>`,
    (root) => {
      root.querySelector('#target')!.append(makeCard(r.target, 'lg'));
      on(root, '#menu', showRiddlePicker);
      on(root, '#retry', () => startRiddle(r));
      on(root, '#next', () => startRiddle(next));
    },
  );
}

function routeHtml(steps: [string[], string][]) {
  const chip = (id: string) => `<span class="route-chip" style="--cat:${cat(id).color}">${esc(card(id).name)}</span>`;
  return `<ol class="route">${steps.map(([ins, out]) => `<li>${ins.map(chip).join('<b>+</b>')}<b>→</b>${chip(out)}</li>`).join('')}</ol>`;
}

function showCredits() {
  openModal(
    `${backHeader('Credits & licenses')}
     <ul class="credits">
       <li><b>Card icons</b> — <a href="https://game-icons.net" target="_blank" rel="noopener">game-icons.net</a> by Lorc, Delapouite and contributors, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>.</li>
       <li><b>Commonsense relations</b> — <a href="https://conceptnet.io" target="_blank" rel="noopener">ConceptNet 5.7</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>.</li>
       <li><b>Facts</b> — <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a>, CC0.</li>
       <li><b>Article summaries</b> used for word vectors — <a href="https://en.wikipedia.org" target="_blank" rel="noopener">Wikipedia</a>, CC BY-SA 4.0.</li>
       <li><b>Embedding model</b> — all-mpnet-base-v2 (sentence-transformers), Apache 2.0.</li>
       <li>Franchise and character names are trademarks of their owners and are used here only as references.</li>
     </ul>`,
    (root) => on(root, '#back', showMenu),
  );
}

// ───────────── best scores (per-browser convenience) ─────────────

type Best = { score?: number; stages?: number; forges?: number };

function loadBests(): Record<string, Best> {
  try {
    return JSON.parse(localStorage.getItem('cf-best-v2') ?? '{}');
  } catch {
    return {};
  }
}

const getBest = (id: string): Best | undefined => loadBests()[id];

function saveBest(id: string, run: Best) {
  const all = loadBests();
  const prev = all[id] ?? {};
  const max = (a?: number, b?: number) => (a === undefined ? b : b === undefined ? a : Math.max(a, b));
  const min = (a?: number, b?: number) => (a === undefined ? b : b === undefined ? a : Math.min(a, b));
  all[id] = { score: max(prev.score, run.score), stages: max(prev.stages, run.stages), forges: min(prev.forges, run.forges) };
  try {
    localStorage.setItem('cf-best-v2', JSON.stringify(all));
  } catch {
    /* storage unavailable */
  }
}

// ───────────── input ─────────────

function bindInput() {
  els.forge.addEventListener('click', doForge);
  $('#menu-btn').addEventListener('click', showMenu);
  els.modal.addEventListener('click', (e) => {
    if (e.target === els.modal && game) closeModal();
  });
  els.filter.addEventListener('input', renderDeck);
  els.filter.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const first = visibleDeck().find((id) => !game.altar.includes(id));
      if (first) placeInAltar(first, els.deck.querySelector(`[data-id="${first}"]`)?.getBoundingClientRect());
      els.filter.select();
    } else if (e.key === 'Escape') {
      els.filter.value = '';
      els.filter.blur();
      renderDeck();
    }
  });
  els.deck.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        els.deck.scrollLeft += e.deltaY;
        e.preventDefault();
        hidePreview();
      }
    },
    { passive: false },
  );
  addEventListener('keydown', (e) => {
    const typing = document.activeElement === els.filter;
    if (modalOpen()) {
      if (e.key === 'Escape' && game) closeModal();
      if (e.key === 'Enter') els.modal.querySelector<HTMLElement>('.btn.primary')?.click();
      return;
    }
    if (e.key === '/' && !typing) {
      e.preventDefault();
      els.filter.focus();
      els.filter.select();
    } else if ((e.key === ' ' || e.key === 'Enter') && !typing) {
      e.preventDefault();
      doForge();
    } else if (e.key === 'Backspace' && !typing && game.altar.length && !busy) {
      game.altar.pop();
      renderAltar();
      markDeckAltar();
    } else if (e.key === 'Escape' && !typing && !busy) {
      game.altar = [];
      renderAltar();
      markDeckAltar();
    } else if (e.key.toLowerCase() === 'm' && !typing) {
      showMenu();
    }
  });
}

boot().catch((err) => {
  els.loading.textContent = `Failed to load: ${err}`;
  console.error(err);
});
