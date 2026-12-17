import { existsSync, readFileSync } from 'node:fs';
import { Combiner } from '../src/engine/combine';
import { Forge } from '../src/engine/forge';
import { EditEngine, type CardAttrs } from '../src/engine/edits';
import { LogicEngine, type KgBundle } from '../src/engine/logic';
import type { CardBundle } from '../src/engine/types';

export function loadCombiner({ noOverrides = false } = {}) {
  const bundle: CardBundle = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
  if (noOverrides) bundle.overrides = [];
  const buf = readFileSync('public/data/vectors.bin');
  const vectors = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  const combiner = new Combiner(bundle, vectors);
  const kg: KgBundle | null = existsSync('public/data/kg.json') ? JSON.parse(readFileSync('public/data/kg.json', 'utf8')) : null;
  const logic = kg ? new LogicEngine(bundle.cards, kg) : null;
  const attrs: Record<string, CardAttrs> | null = existsSync('public/data/attributes.json') ? JSON.parse(readFileSync('public/data/attributes.json', 'utf8')) : null;
  const edits = attrs ? new EditEngine(combiner, attrs) : null;
  return { bundle, combiner, logic, forge: new Forge(combiner, logic, edits) };
}
