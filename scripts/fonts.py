"""Cut the fonts in art/fonts down to what the page uses.

    uv run --no-project --with fonttools --with brotli python scripts/fonts.py

Keeps ASCII and the marks in EXTRA, and the 400 to 700 weights of Plex Sans.
Writes the characters it kept to art/fonts/kept.txt. scripts/check.mjs fails when
the page uses one that is not there, so add it to EXTRA and run this again.
"""
import io
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

EXTRA = '\u00a0©°·×äéöü–—‘’“”•…↑↓'
kept = set()

for src in sorted(Path('art/fonts').glob('*.woff2')):
    font = TTFont(src, recalcTimestamp=False)
    if 'fvar' in font:
        font = instancer.instantiateVariableFont(font, {'wght': (400, 700)})
        # A round trip, because the subsetter cannot read a freshly cut variable font.
        font.flavor = None
        font.save(raw := io.BytesIO())
        font = TTFont(raw, recalcTimestamp=False)
        for glyph in font['glyf'].glyphs:
            font['gvar'].variations.setdefault(glyph, [])
    options = subset.Options(layout_features=['*'], name_IDs=['*'], notdef_outline=True)
    cut = subset.Subsetter(options)
    cut.populate(text=''.join(map(chr, range(0x20, 0x7f))) + EXTRA)
    cut.subset(font)
    font.flavor = 'woff2'
    out = Path('src/assets', src.name)
    font.save(out)
    kept |= {chr(c) for c in font.getBestCmap() if c > 0x7e}
    print(f'{src.name}: {src.stat().st_size} -> {out.stat().st_size}')

Path('art/fonts/kept.txt').write_text(''.join(sorted(kept)))
