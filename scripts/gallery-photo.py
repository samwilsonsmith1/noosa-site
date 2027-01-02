#!/usr/bin/env python3
"""Makes the website's files for a photo that lives here and not in Supabase (see gallery-photos.mjs).

    python3 -I scripts/gallery-photo.py <the photo> <name>
    e.g. python3 -I scripts/gallery-photo.py /tmp/go.jpg the-g-steve-rosendale-the-go-between
    python3 -I scripts/gallery-photo.py <the photo> <name> ours
    e.g. python3 -I scripts/gallery-photo.py /tmp/rail.jpg jasmin-noosa-boardwalk-3 ours

Writes img/gallery/<name>.jpg (at most 1600 px a side) and the small copies in
img/photos/<200|300|400>/gallery/<name>.jpg. With "ours" (Sam's, Jasmin's and so on) it's
img/ours/ and .../ours/, at the photo's own size up to 2576 px. All with nothing hidden in the files (no location,
no camera), and prints the width and height for `owned_photos`. Needs Pillow.
To take a photo away, remove it from `owned_photos` first, then delete its four files.
"""
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent


def main():
    if len(sys.argv) not in (3, 4) or sys.argv[3:] not in ([], ['ours']) or not re.fullmatch(r'[a-z0-9-]+', sys.argv[2]):
        sys.exit(__doc__)
    source, name = sys.argv[1:3]
    folder, most = ('ours', 2576) if sys.argv[3:] else ('gallery', 1600)
    photo = Image.open(source)
    colours = photo.info.get('icc_profile')
    photo = ImageOps.exif_transpose(photo).convert('RGB')
    w, h = photo.size
    if min(w, h) < 400:
        sys.exit(f'Too small to use ({w} x {h}).')

    def write(path, scale):
        size = (round(w * scale), round(h * scale))
        made = photo if scale >= 1 else photo.resize(size, Image.LANCZOS)
        path.parent.mkdir(parents=True, exist_ok=True)
        # Never progressive: the iPhone decodes those soft.
        made.save(path, 'JPEG', quality=90, progressive=False, optimize=True, **({'icc_profile': colours} if colours else {}))
        return made.size

    big = write(ROOT / 'img' / folder / f'{name}.jpg', min(1, most / max(w, h)))
    for short in (200, 300, 400):
        write(ROOT / 'img/photos' / str(short) / folder / f'{name}.jpg', short / min(w, h))
    print(f'https://noosaapp.com.au/img/{folder}/{name}.jpg  w {big[0]}  h {big[1]}')


main()
