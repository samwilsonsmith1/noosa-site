// The website's own copies of the app's small photos, in img/photos/<size>/<path>.
//
// Why: the free Supabase plan allows 5 GB of photo downloads a month for everything, and every
// visitor and search robot on this site was using it up (Dec 2026). Served from here, each
// photo leaves Supabase once, when it's new.
//
// build-pages.mjs uses it in two places: `own(html)` on each page as it's saved points the page
// at our copy, and `fetchOwn(owners)` at the end of the build downloads the copies we don't
// have yet and removes the ones nothing uses any more.
//
// The app also reads from here: when Supabase won't hand over a photo, it shows the biggest
// copy at https://noosaapp.com.au/img/photos/<size>/<path> (src/lib/photoSizes.ts in the app's
// repo). So the biggest copy of every published photo is kept, used on a page or not, and the
// folder's name and layout must not change.
//
// img/photos/<size>/free/, /gallery/ and /ours/ are different: those files only exist here
// (scripts/free-photos.mjs and scripts/gallery-photos.mjs).
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const DIR = 'img/photos/';
const AT_ONCE = 8;
const TRIES = 3;

export function ownPhotos({ PHOTOS, SITE, ROOT }) {
  const COPIES = `${PHOTOS}copies/`;
  const link = new RegExp(`${COPIES.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\d+/[\\w./-]+)`, 'g');
  const used = new Set(); // "<size>/<path>"
  const fileOf = (copy) => new URL(DIR + copy, ROOT);

  /** The page with every small photo pointed at our own copy: from the root in a tag, in full in the data for search engines. */
  function own(html) {
    const at = (base) => (_, copy) => {
      used.add(copy);
      return `${base}/${DIR}${copy}`;
    };
    return html.replace(/<(?:img|source)\b[^>]*>/g, (tag) => tag.replace(link, at(''))).replace(link, at(SITE));
  }

  async function download(copy) {
    for (let n = 1; ; n++) {
      try {
        const res = await fetch(COPIES + copy, { signal: AbortSignal.timeout(30000) });
        if (!res.ok) throw new Error(`${res.status}`);
        const bytes = Buffer.from(await res.arrayBuffer());
        // A JPEG from its first bytes to its last, so half a photo is never kept.
        if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) throw new Error('not a whole JPEG');
        const file = fileOf(copy);
        mkdirSync(new URL('.', file), { recursive: true });
        writeFileSync(file, bytes);
        return;
      } catch (e) {
        if (n >= TRIES) throw e;
        await new Promise((r) => setTimeout(r, 1000 * n));
      }
    }
  }

  /**
   * Downloads what's missing: the copies the pages use, and the biggest copy of every photo on
   * `owners` (places and big events) for the app. `pages` are the files that may use one: a
   * photo that can't be fetched goes back to its Supabase link there, so it still shows.
   */
  async function fetchOwn(owners, pages) {
    const keep = new Set(used);
    for (const owner of owners) {
      for (const p of owner.owned_photos ?? []) {
        if (typeof p?.url !== 'string' || !p.url.startsWith(PHOTOS) || !p.sizes?.length) continue;
        keep.add(`${Math.max(...p.sizes)}/${p.url.slice(PHOTOS.length)}`);
      }
    }

    const missing = [...keep].filter((copy) => !existsSync(fileOf(copy)));
    const failed = [];
    const queue = [...missing];
    await Promise.all(
      Array.from({ length: AT_ONCE }, async () => {
        for (let copy = queue.shift(); copy; copy = queue.shift()) {
          await download(copy).catch((e) => failed.push(`${copy} (${e.message})`));
        }
      }),
    );

    const lost = failed.map((f) => f.split(' ')[0]).filter((copy) => used.has(copy));
    if (lost.length) {
      for (const page of pages) {
        if (!existsSync(page)) continue;
        const html = readFileSync(page, 'utf8');
        const back = lost.reduce(
          (text, copy) => text.replaceAll(`${SITE}/${DIR}${copy}`, COPIES + copy).replaceAll(`/${DIR}${copy}`, COPIES + copy),
          html,
        );
        if (back !== html) writeFileSync(page, back);
      }
    }

    // A photo taken out of the app leaves the website too.
    const root = new URL(DIR, ROOT);
    const gone = existsSync(root)
      ? readdirSync(root, { recursive: true, withFileTypes: true })
          .filter((e) => e.isFile())
          .map((e) => `${e.parentPath}/${e.name}`.replaceAll('//', '/').split(`/${DIR}`)[1])
          // free/, gallery/ and ours/ hold the website's own files, which Supabase doesn't have.
          .filter((copy) => !keep.has(copy) && !/^\d+\/(free|gallery|ours)\//.test(copy))
      : [];
    for (const copy of gone) rmSync(fileOf(copy));

    return { kept: keep.size - failed.length, fresh: missing.length - failed.length, gone: gone.length, failed };
  }

  return { own, fetchOwn };
}
