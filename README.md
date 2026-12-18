# Rabbit Hole

A trivia show built from Wikipedia, Wikidata and Wikimedia Commons: 16 categories and about
20,000 entries, from animals and dinosaurs to novels and space missions.

## Playing

- **Games:** Picture Reveal, Hidden Connections, Around the World, Match Up, Sort It, What Year?
  and Odd One Out. Each has a Hint button, which costs points, and a skip for when you have no idea.
- **Daily Show:** six rounds built from today's date in history (events, birthdays and deaths).
  It's the same for everyone and ignores filters.
- **Quick Show:** six rounds mixed across your categories.
- **Categories:** six rounds from one category.
- **Filters** (sidebar): a year range (type `500 BC` or `-500` for BC), difficulty and categories.
  Difficulty is the quarter of its category an entry falls in by Wikipedia page views; Easy is
  the most viewed.
- **More games:** harder games at the bottom of the home page (Hot or Cold, Top Ten,
  Don't Match, Higher or Lower, Timeline, Real or Fake).

## How questions are made

Nothing is labeled by hand or by a model. Everything comes from structured data:

- members and popularity come from Wikidata queries (`scripts/categories.ts`);
- answers come from labels, aliases and Wikipedia redirects;
- groups come from shared property values (same country, same author, same decade);
- numbers, dates and coordinates come from typed statements (`src/props.ts`);
- clues are article sentences with the answer's names blanked out;
- the Daily Show uses Wikipedia's "On this day" lists.

## Running it

```sh
npm install
npm run images   # download the pictures (about 1.3 GB, not in the repo)
npm run dev
```

The generated game data (`public/data/`) is in the repo, so that's all you need to play.
Pictures go in `media/img/` (git-ignored), which the dev server serves at `/img/`.

## Rebuilding the data

`npm run data` runs every step. Each step caches what it downloads, so reruns only fetch what's new.

| Step | Writes |
| --- | --- |
| `npm run fetch [-- cats…]` | `data/raw/*.json`, `data/labels.json` |
| `npm run text` | `.cache/text/` (article text and redirects) |
| `npm run images` | `data/credits.json`, `media/img/` (500px Commons thumbnails) |
| `npm run views` | `.cache/views.json` (60-day page views, for difficulty) |
| `npm run onthisday` | `.cache/onthisday/` (366 dates, with people ranked by page views) |
| `npm run build-data` | `public/data/*.json`, `public/data/days/*.json` |

To add or change a category, edit `scripts/categories.ts`. Each category has a few SPARQL
membership queries and the properties that define its subcategories. The properties the game
understands, with their units and fact sentences, are listed in `src/props.ts`.

## Deploying to Cloudflare

The site is static: Cloudflare Pages serves the app and `public/data/`, and an R2 bucket serves
the pictures (16,000+ files, too many to bundle with the site). Free tiers cover both.

One-time setup on Cloudflare:

1. **R2 bucket:** R2 > Create bucket, named `rabbit-hole-img`. (Turning on R2 asks for a payment
   method even on the free tier.)
2. **Make it public:** the bucket's Settings > Public access. Either connect a custom domain (it
   must be on Cloudflare), or turn on the `r2.dev` address, which is rate-limited but fine to start.
3. **API token for uploads:** R2 > Manage API tokens > Create API token, with "Object Read & Write"
   on that bucket. Note the access key ID, the secret, and your account ID from the R2 overview page.
4. Copy `.env.example` to `.env` and fill it in: `VITE_IMG_BASE` is the public address from step 2,
   with a trailing slash.

Then, from this folder:

```sh
npm run upload-images                                   # pictures → R2 (reruns send only new ones)
npx wrangler login                                      # once, opens the browser
npx wrangler pages project create rabbit-hole --production-branch main   # once
npm run deploy                                          # build and publish
```

The site is then at `https://rabbit-hole.pages.dev` (a custom domain can be added under the Pages
project's Custom domains). Rerun `npm run deploy` to publish changes.

To deploy on every push instead, connect the GitHub repo under Workers & Pages > Create >
Pages > Connect to Git, with build command `npm run build`, output directory `dist`, and an
environment variable `VITE_IMG_BASE`. Pictures still go up with `npm run upload-images`.

## Licenses

- Wikidata: CC0.
- Wikipedia text (clues and "On this day"): CC BY-SA 4.0.
- Commons images: each picture links to its source, which names the author and license.
