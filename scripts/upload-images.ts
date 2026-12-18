// Uploads media/img to the Cloudflare R2 bucket the production site loads pictures from.
// Uses R2's S3-compatible API with the keys in .env (see .env.example). Files already in the
// bucket with the same size are skipped, so reruns only send new pictures.
//   npm run upload-images [-- --dry-run]
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname } from 'node:path';
import { ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { loadEnv, pool, progress } from './lib';

const TYPES: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const DIR = 'media/img';
const dryRun = process.argv.includes('--dry-run');

const env = loadEnv(['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET']);
const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
});

// what's already there: key → size
const existing = new Map<string, number>();
let token: string | undefined;
do {
  const page = await s3.send(new ListObjectsV2Command({ Bucket: env.R2_BUCKET, Prefix: 'img/', ContinuationToken: token }));
  for (const o of page.Contents ?? []) existing.set(o.Key!, o.Size ?? 0);
  token = page.NextContinuationToken;
} while (token);

const files = readdirSync(DIR).filter((f) => TYPES[extname(f).toLowerCase()]);
const todo = files.filter((f) => existing.get(`img/${f}`) !== statSync(`${DIR}/${f}`).size);
console.log(`${files.length} pictures locally, ${existing.size} in the bucket, ${todo.length} to upload${dryRun ? ' (dry run)' : ''}`);
if (dryRun || !todo.length) process.exit(0);

const tick = progress('uploaded', todo.length, 500);
let failed = 0;
await pool(todo, 16, async (f) => {
  try {
    await s3.send(new PutObjectCommand({
      Bucket: env.R2_BUCKET,
      Key: `img/${f}`,
      Body: readFileSync(`${DIR}/${f}`),
      ContentType: TYPES[extname(f).toLowerCase()],
      // names never change (one per Wikidata id), so browsers can keep them for a year
      CacheControl: 'public, max-age=31536000, immutable',
    }));
  } catch (err) {
    failed++;
    console.warn(`  ! ${f}: ${(err as Error).message.slice(0, 100)}`);
  }
  tick();
});
console.log(failed ? `${failed} failed; run again to retry them` : 'all uploaded');
