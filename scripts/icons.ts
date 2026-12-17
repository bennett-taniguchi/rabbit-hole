// Assigns every card a game-icons.net silhouette (CC BY 3.0, bundled via
// @iconify-json/game-icons — offline, no API). Auto-matches by name, then
// applies data/icon-map.ts overrides, then falls back to a category icon.
// Writes public/data/icons.json { cardId: svgPathBody } and prints misses.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { CATEGORIES } from '../data/cards';
import { ICON_OVERRIDES, CATEGORY_ICONS } from '../data/icon-map';
import { slug } from '../src/engine/slug';
import { THEMES } from '../data/themes';
import generatedCards from '../data/generated-cards.json';

const GENERATED_ICONS = new Map((generatedCards as { name: string; icon?: string }[]).filter((g) => g.icon).map((g) => [g.name, g.icon!]));

const require = createRequire(import.meta.url);
const set = JSON.parse(readFileSync(require.resolve('@iconify-json/game-icons/icons.json'), 'utf8'));
const icons: Record<string, { body: string }> = set.icons;
const names = Object.keys(icons);
const nameSet = new Set(names);

function autoMatch(name: string): { icon: string; score: number } | null {
  const s = slug(name);
  const words = s.split('-').filter((w) => w.length > 2);
  let best: { icon: string; score: number } | null = null;
  const offer = (icon: string, score: number) => {
    // prefer shorter names on ties
    const adj = score - icon.length * 0.05;
    if (!best || adj > best.score) best = { icon, score: adj };
  };
  if (nameSet.has(s)) offer(s, 100);
  for (const icon of names) {
    const toks = icon.split('-');
    if (words.length && words.every((w) => toks.includes(w))) offer(icon, 80);
    else if (words.some((w) => toks[0] === w)) offer(icon, 55);
    else if (words.some((w) => toks.includes(w))) offer(icon, 45);
  }
  return best;
}

const out: Record<string, string> = {};
const report: string[] = [];
const used = new Set<string>();
for (const cat of CATEGORIES) {
  for (const [name] of cat.cards) {
    const id = slug(name);
    let icon: string | undefined = ICON_OVERRIDES[name] ?? GENERATED_ICONS.get(name);
    let how = 'override';
    if (icon && !nameSet.has(icon)) {
      report.push(`  ! override for ${name} → "${icon}" is not an icon`);
      icon = undefined;
    }
    if (!icon) {
      const m = autoMatch(name);
      if (m && m.score >= 50) {
        icon = m.icon;
        how = 'auto';
      } else {
        icon = CATEGORY_ICONS[cat.id];
        how = 'category';
      }
    }
    out[id] = icon!;
    used.add(icon!);
    if (how !== 'override') report.push(`  ${how.padEnd(8)} ${name.padEnd(28)} ${icon}`);
  }
}

/** Icons the UI itself uses (menu, objective). */
const UI_ICONS = ['stopwatch', 'stairs-goal', 'uncertainty', 'anvil', 'calendar', 'magnifying-glass'];
for (const i of UI_ICONS) {
  if (!nameSet.has(i)) throw new Error(`unknown UI icon "${i}"`);
  used.add(i);
}

const themeIcons: Record<string, string> = {};
for (const t of THEMES) {
  if (!nameSet.has(t.icon)) throw new Error(`theme ${t.id}: unknown icon "${t.icon}"`);
  themeIcons[t.id] = t.icon;
  used.add(t.icon);
}

const bodies: Record<string, string> = {};
for (const icon of used) {
  if (!icons[icon]) throw new Error(`unknown icon "${icon}" (fix data/icon-map.ts)`);
  bodies[icon] = icons[icon].body;
}
writeFileSync('public/data/icons.json', JSON.stringify({ cards: out, themes: themeIcons, bodies, size: set.width ?? 512 }));
if (process.argv.includes('--report')) console.log(report.join('\n'));
console.log(`Icons: ${Object.keys(out).length} cards, ${used.size} distinct icons, ${report.filter((r) => r.includes('category')).length} category fallbacks.`);
