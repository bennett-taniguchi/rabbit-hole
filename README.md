# Concept Forge

Combine 2–4 cards to forge new ones.

- **Theme Rush**: two minutes to make as many cards as possible that fit a theme. Rarer cards score more; the score maps to a tier from Cardboard to Expert.
- **Gauntlet**: a chain of objectives ("make 3 that are red"); each clear adds time and raises the count.
- **Riddles**: a hidden card described by clues. Limited forges, and a combination that makes nothing still costs one. Includes a daily riddle.
- **Free Play**: sandbox.

## How combining works

`src/engine/forge.ts`, in order:

1. **Recipes**: hand-authored in `data/overrides.ts`.
2. **Knowledge graph** (`src/engine/logic.ts`): the result must be justified by *every* input, either by a direct relation (*ketchup — made of → tomato*) or a specific shared fact (*both are condiments*). Facts shared by many cards or vague ones don't count, and a fact all inputs already share doesn't count. Cards from one set (all Pokémon) can only produce another card from that set through direct relations, which is what stops spamming combos.
3. **Word vectors**: only as a strict fallback (score ≥ 0.55), never "more of the same set".

Every result shows its reasons on screen.

## Run

```sh
npm install
npm run dev
```

## Data pipeline (offline, no rate-limited APIs in the hot path)

```sh
npm run wiki      # Wikipedia intro text per card (cached; only used to sharpen word vectors)
npm run kg        # knowledge graph: ConceptNet dump + Wikidata facts → data/kg.json
npm run icons     # game-icons.net icon per card → public/data/icons.json (add -- --report to review)
npm run vectors   # embeddings + exports cards.json, vectors.bin, kg.json for the browser
npm run game      # rarity, Theme Rush decks + calibrated tiers, Gauntlet deck, riddles → game.json
npm run try -- "ketchup+yellow" "pikachu+squirtle"   # see results and reasons
npm run eval      # vector scoring vs. the hand-written recipes
```

`npm run kg` needs the ConceptNet dump (498 MB, one download from S3, no rate limit):

```sh
curl -o .cache/kg/conceptnet.csv.gz https://s3.amazonaws.com/conceptnet/downloads/2019/edges/conceptnet-assertions-5.7.0.csv.gz
```

It's streamed once and the filtered edges are cached in `.cache/kg/`.

### Review loop (cheap model reviewers)

1. `npm run audit` writes `.cache/review/batch-N.json` (compact) and `cards.txt`. Each batch holds:
   - non-recipe results from pairs inside real starting decks,
   - fizzles from those pairs,
   - cards nothing can make.
2. Give each batch to a small model (we used Haiku subagents in Claude Code, ~130 items ≈ 55k tokens each). Each one writes `.cache/review/out-N.json` in the schema the batch prompt describes.
3. `npm run apply-review` validates every name and merges the answers into `data/reviewed.json`:
   - bad results get the reviewer's better result, or are blocked so they fizzle;
   - unreachable cards get recipes.

   Hand-written `data/overrides.ts` always wins, and a recipe always beats a block.
4. `npm run vectors && npm run game` to rebuild.

`npx tsx scripts/bridges.ts` lists ConceptNet concepts that link many cards (candidates for new cards).

| File | What to edit |
|---|---|
| `data/cards.ts` | Cards and their descriptions. |
| `data/overrides.ts` | Recipes that always win. |
| `data/themes.ts` | Themes (also used as Gauntlet objectives). |
| `data/icon-map.ts` | Card → icon overrides. |
| `data/wiki-titles.ts` | Card → Wikipedia/Wikidata article fixes. |
| `src/engine/logic.ts` | `LOGIC` knobs (minimum link, fact specificity, hub penalty). |
| `src/engine/forge.ts` | `FORGE.vectorFallback`. |
| `src/game.ts` | `GAUNTLET` timing, riddle clue pacing. |

## Licenses

Icons: game-icons.net (CC BY 3.0). Relations: ConceptNet 5.7 (CC BY-SA 4.0). Facts: Wikidata (CC0). Article text: Wikipedia (CC BY-SA 4.0). See the in-game Credits screen.

## Controls

Drag (or click) cards onto the altar · click an altar card to remove it · hover a deck card for a big preview · **Space** forge · **/** filter (Enter adds the first match) · **Backspace** pop last · **Esc** clear altar · **M** menu
