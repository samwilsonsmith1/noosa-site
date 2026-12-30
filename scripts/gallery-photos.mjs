// Photos of a gallery's art that live on this website, not in Supabase (30 Dec 2026).
//
// Why: a gallery's photos change with every show, Supabase's free storage is nearly full, and
// this way the weekly check can swap them by itself. In the app's listings such a photo is
// { url: 'https://noosaapp.com.au/img/gallery/<name>.jpg', ... } with no `sizes`, so the app
// loads that file as it is. Here it also has small copies, img/photos/<size>/gallery/<name>.jpg.
//
// Add one with scripts/gallery-photo.py, publish the site, and only then add it to the place's
// `owned_photos`. The rules:
// - only photos the gallery has said we may use, credited to the gallery;
// - every one names the work and its artist: caption "Artwork: <title> by <artist>". One that
//   doesn't is left off this website.
import { existsSync } from 'node:fs';

const SIZES = [200, 300, 400];

/** Swaps each such photo for one the page scripts can read, and leaves out any with a file missing or no artist. */
export function galleryPhotos(places, { PHOTOS, SITE, ROOT }) {
  const base = `${SITE}/img/gallery/`;
  let shown = 0;
  for (const place of places.values()) {
    if (!(place.owned_photos ?? []).some((p) => p?.url?.startsWith?.(base))) continue;
    place.owned_photos = place.owned_photos.flatMap((p) => {
      if (!p?.url?.startsWith?.(base)) return [p];
      const file = p.url.slice(base.length);
      const there = /^[a-z0-9-]+\.jpg$/.test(file) && [`img/gallery/${file}`, ...SIZES.map((s) => `img/photos/${s}/gallery/${file}`)].every((path) => existsSync(new URL(path, ROOT)));
      const named = /^Artwork: .+ by .+/.test(p.caption ?? '');
      if (!there || !named) {
        console.log(`gallery photos: ${place.id} ${file} left off (${there ? 'no artist named' : 'a file is missing'})`);
        return [];
      }
      shown += 1;
      return [{ ...p, url: `${PHOTOS}gallery/${file}`, sizes: SIZES, whole: `img/gallery/${file}` }];
    });
  }
  return shown;
}
