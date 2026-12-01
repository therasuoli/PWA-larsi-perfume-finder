#!/usr/bin/env python3
"""
Larsi Perfume Finder — data fix for duplicate images across same-name perfumes.

Problem (item 1 of the UX audit):
  9 "Victorio & Lucchino" records (scraped under the misspelling "Victio & Lucchino")
  reuse the Fragrantica image of their Basmni Perfumes counterparts (same perfume name,
  different brand). Two different perfumes must never share an image.

Fix:
  1. Correct the brand spelling  "Victio & Lucchino"  ->  "Victorio & Lucchino"
     (also the Persian brandFa if present).
  2. Clear the wrong `image` and `images` fields on those 9 records so the UI shows
     the generated bottle placeholder instead of another brand's photo.
  3. Generalise: for ANY image URL shared by records of two DIFFERENT brands, keep the
     image on the original (numeric fragranticaId) record and clear it on the clone.

The patched data/perfumes.json is then rebuilt into chunks via `node scripts/build-data.mjs`.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'data' / 'perfumes.json'

def main():
    data = json.loads(SRC.read_text(encoding='utf-8'))
    if not isinstance(data, list):
        sys.exit('perfumes.json is not a JSON array')

    # --- build image -> records map to find cross-brand duplicates ---
    from collections import defaultdict
    by_img = defaultdict(list)
    for p in data:
        img = p.get('image')
        if isinstance(img, str) and img:
            by_img[img].append(p)

    cleared = 0
    for img, recs in by_img.items():
        if len(recs) < 2:
            continue
        brands = {(p.get('brand') or '').strip().lower() for p in recs}
        if len(brands) <= 1:
            continue  # same brand sharing an image is fine (flankers/sizes)
        # Cross-brand duplicate. Keep the image on the record whose id is a numeric
        # fragranticaId (the original scrape), clear it on slug-id clones.
        for p in recs:
            pid = str(p.get('id') or '')
            is_numeric = pid.isdigit()
            if not is_numeric:
                p['image'] = ''
                p['images'] = []
                cleared += 1

    # --- brand spelling fix: Victio & Lucchino -> Victorio & Lucchino ---
    brand_fixed = 0
    brandfa_fixed = 0
    for p in data:
        b = p.get('brand')
        if b == 'Victio & Lucchino':
            p['brand'] = 'Victorio & Lucchino'
            brand_fixed += 1
        bf = p.get('brandFa')
        if isinstance(bf, str) and 'ویتیو' in bf:
            p['brandFa'] = bf.replace('ویتیو', 'ویکتوریو')
            brandfa_fixed += 1

    SRC.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
    print(f'patched {SRC}')
    print(f'  images cleared on clone records: {cleared}')
    print(f'  brand spelling fixed (Victio->Victorio): {brand_fixed}')
    print(f'  brandFa spelling fixed: {brandfa_fixed}')
    print(f'  total records: {len(data)}')

if __name__ == '__main__':
    main()
