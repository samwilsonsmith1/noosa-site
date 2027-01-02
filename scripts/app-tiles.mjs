// The app's mid-size photos, in img/tiles/<short side>/<path>: what Today's and Explore's photo
// cards load instead of a 1 to 2 MB original (Sam compared them on his iPhone, 28 Dec 2026).
//
// Made here from each original, which leaves Supabase once, when the photo is new. Only the photos
// a card can show: the first of each place and big event, and the covers of guides, events and
// the long weekend.
//
// The app (src/lib/photoSizes.ts, `tileUri`) works out these addresses for itself, so the folder's
// name, the sizes and MIN_GAIN must stay in step with it. A copy that isn't here costs the app one
// quick miss, then it loads the original. Quality 90, full colour detail, the colour profile kept:
// those are the settings Sam looked at, so don't lower them.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const DIR = 'img/tiles/';
const SIZES = [480, 640, 960];
const MIN_GAIN = 1.25; // the original's short side is at least this many times the copy's
const AT_ONCE = 4;

export async function appTiles({ PHOTOS, ROOT, places, bigEvents, guides, more = [] }) {
  const known = new Map();
  for (const owner of [...places, ...bigEvents]) for (const p of owner.owned_photos ?? []) if (p?.url) known.set(p.url, p);
  const wanted = new Set();
  for (const owner of [...places, ...bigEvents]) if (owner.owned_photos?.[0]?.url) wanted.add(owner.owned_photos[0].url);
  for (const owner of [...bigEvents, ...(guides ?? [])]) if (owner.cover_photo) wanted.add(owner.cover_photo);

  // The app's card for the long weekend.
  for (const url of more) wanted.add(url);

  const fileOf = (name) => new URL(DIR + name, ROOT);
  // Copies that came out no lighter than their original aren't kept; listed so they aren't tried again.
  const skipFile = fileOf('skipped.json');
  const skipped = new Set(existsSync(skipFile) ? JSON.parse(readFileSync(skipFile, 'utf8')) : []);

  const keep = new Set();
  const jobs = [];
  for (const url of wanted) {
    const p = known.get(url);
    // A gallery's art on this website (scripts/gallery-photos.mjs), or a free photo (free-photos.mjs), has no original in Supabase.
    if (!url.startsWith(PHOTOS) || p?.whole || p?.big || !p?.w || !p.h) continue;
    const path = url.slice(PHOTOS.length);
    const names = SIZES.filter((s) => Math.min(p.w, p.h) >= s * MIN_GAIN).map((s) => [s, `${s}/${path}`]);
    for (const [, name] of names) keep.add(name);
    const missing = names.filter(([, name]) => !skipped.has(name) && !existsSync(fileOf(name)));
    if (missing.length) jobs.push({ url, missing });
  }

  let sharp;
  const failed = [];
  if (jobs.length) {
    try {
      sharp = createRequire(`${(process.env.SHARP_FROM ?? '').replace(/\/+$/, '')}/`)('sharp');
    } catch (e) {
      failed.push(`all ${jobs.length} new ones (sharp didn't load: ${e.message.split('\n')[0]})`);
    }
  }
  let fresh = 0;
  const queue = sharp ? [...jobs] : [];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        try {
          const res = await fetch(job.url, { signal: AbortSignal.timeout(60000) });
          if (!res.ok) throw new Error(`${res.status}`);
          const original = Buffer.from(await res.arrayBuffer());
          for (const [size, name] of job.missing) {
            const { width, height } = await sharp(original).metadata();
            const copy = await sharp(original)
              .rotate()
              // The quick shrink sharp does by default loses fine detail (leaves, crowds).
              .resize({ ...(width <= height ? { width: size } : { height: size }), fastShrinkOnLoad: false })
              .keepIccProfile()
              .jpeg({ quality: 90, chromaSubsampling: '4:4:4' })
              .toBuffer();
            if (copy.length >= original.length) {
              skipped.add(name);
              continue;
            }
            mkdirSync(new URL('.', fileOf(name)), { recursive: true });
            writeFileSync(fileOf(name), copy);
            fresh++;
          }
        } catch (e) {
          failed.push(`${job.url.slice(PHOTOS.length)} (${e.message})`);
        }
      }
    }),
  );

  // A photo that no card can show any more goes from here too.
  const root = fileOf('');
  let gone = 0;
  // Not on a run where the guides couldn't be read: their covers would look unused.
  for (const size of guides?.length ? SIZES : []) {
    const at = new URL(`${size}/`, root);
    if (!existsSync(at)) continue;
    for (const e of readdirSync(at, { recursive: true, withFileTypes: true })) {
      if (!e.isFile()) continue;
      const name = `${e.parentPath}/${e.name}`.replaceAll('//', '/').split(`/${DIR}`)[1];
      if (keep.has(name)) continue;
      rmSync(fileOf(name));
      gone++;
    }
  }
  const still = [...skipped].filter((name) => !guides?.length || keep.has(name)).sort();
  if (existsSync(root) || still.length) {
    mkdirSync(root, { recursive: true });
    writeFileSync(skipFile, `${JSON.stringify(still, null, 1)}\n`);
  }
  return { kept: [...keep].filter((name) => existsSync(fileOf(name))).length, fresh, gone, failed };
}
