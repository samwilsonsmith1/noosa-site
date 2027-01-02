// Photos that live on this website, not in Supabase: a gallery's art (30 Dec 2026), in
// img/gallery/, and our own shots (Jasmin's, 2 Jan 2027), in img/ours/.
//
// Why: a gallery's photos change with every show, Supabase's free storage is nearly full, and
// this way the weekly check can swap them by itself. In the app's listings such a photo is
// { url: 'https://noosaapp.com.au/img/gallery/<name>.jpg', ... } with no `sizes` (img/ours/ the
// same). It also has small copies, img/photos/<size>/gallery/<name>.jpg, which the app finds by
// that address (`siteSizes` in its src/lib/photoSizes.ts), so the folders must not move.
//
// Add one with scripts/gallery-photo.py, publish the site, and only then add it to the place's
// `owned_photos`. The rules for a gallery's:
// - only photos the gallery has said we may use, credited to the gallery;
// - every one names the work and its artist: caption "Artwork: <title> by <artist>". One that
//   doesn't is left off this website.
// Ours need neither: no credit or caption on them.
import { existsSync } from 'node:fs';

const SIZES = [200, 300, 400];

/** Swaps each such photo for one the page scripts can read, and leaves out any with a file missing, or a gallery's with no artist. */
export function galleryPhotos(places, { PHOTOS, SITE, ROOT }) {
  const folderOf = (p) => ['gallery', 'ours'].find((f) => p?.url?.startsWith?.(`${SITE}/img/${f}/`));
  let shown = 0;
  for (const place of places.values()) {
    if (!(place.owned_photos ?? []).some(folderOf)) continue;
    place.owned_photos = place.owned_photos.flatMap((p) => {
      const folder = folderOf(p);
      if (!folder) return [p];
      const file = p.url.slice(`${SITE}/img/${folder}/`.length);
      const there = /^[a-z0-9-]+\.jpg$/.test(file) && [`img/${folder}/${file}`, ...SIZES.map((s) => `img/photos/${s}/${folder}/${file}`)].every((path) => existsSync(new URL(path, ROOT)));
      const named = folder === 'ours' || /^Artwork: .+ by .+/.test(p.caption ?? '');
      if (!there || !named) {
        console.log(`photos of our own: ${place.id} ${file} left off (${there ? 'no artist named' : 'a file is missing'})`);
        return [];
      }
      shown += 1;
      return [{ ...p, url: `${PHOTOS}${folder}/${file}`, sizes: SIZES, whole: `img/${folder}/${file}` }];
    });
  }
  return shown;
}
