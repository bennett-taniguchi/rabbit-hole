# Rabbit Hole

A trivia show built from Wikidata, Wikipedia and Wikimedia Commons. Shows are six rounds of the
easier, tile-based games: Picture Reveal, Hidden Connections, Around the World, Match Up,
Sort It, What Year? and Odd One Out. Each has a Hint button (which costs points) and a way to
skip a question you have no idea about. Harder games (Hot or Cold, Top Ten, Don't Match, Higher or Lower, Timeline,
Real or Fake) are under "More games" on the home screen.

Nothing is labeled by hand or by a model. Every question is generated from structured fields:
- members and popularity come from Wikidata queries (`scripts/categories.ts`);
- answers come from labels, aliases and Wikipedia redirects;
- groups come from shared property values;
- numbers, dates and coordinates come from typed statements (`src/props.ts`);
- clues are article sentences with the answer's names blanked out;
- difficulty is the quarter of its category an entry falls in by Wikipedia page views (last 60 days).

## Run

```sh
npm install
npm run data   # fetch → text → images → views → build-data (cached; reruns only fetch what's new)
npm run dev
```

| Step | Writes |
| --- | --- |
| `npm run fetch [-- cats…]` | `data/raw/*.json`, `data/labels.json` |
| `npm run text` | `.cache/text/` (article text and redirects) |
| `npm run images` | `data/credits.json`, `public/img/` (500px Commons thumbnails, git-ignored) |
| `npm run views` | `.cache/views.json` (60-day page views, for difficulty) |
| `npm run build-data` | `public/data/*.json` |

To add or change a category, edit `scripts/categories.ts`. Each category has a few SPARQL
membership queries and the properties that define its subcategories. Properties the game
understands, with their units and fact sentences, are listed in `src/props.ts`.

Restart `npm run dev` after downloading new pictures: the dev server doesn't watch the image folder.

Players can filter by year, difficulty and category in the sidebar. The Daily Show ignores filters so everyone gets the same questions.

## Licenses

- Wikidata: CC0.
- Wikipedia text (clues): CC BY-SA 4.0.
- Commons images: each image's author and license are shown under the picture.
