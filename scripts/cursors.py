"""Draws the pixel cursors and writes them to src/assets/cursor-*.png.

Each art pixel is 2 CSS pixels. The files hold twice that, so they stay sharp on dense screens.
Run: uv run --no-project --with pillow python scripts/cursors.py
"""
from pathlib import Path
from PIL import Image

INK = {'#': '#04101c', 'o': '#ffffff', 's': '#b5dfe0', 'a': '#ffd08b', 'b': '#e09a4a'}
ART = {
    # Browsers may refuse cursors over 32 CSS pixels, so 16 art pixels is the limit.
    'arrow': '''
##
###
##o#
##oo#
##ooo#
##oooo#
##ooooo#
##oooooo#
##ooooooo#
##oooooooo#
##ooooosssss#
##oooos######
##ooos#######
##oos###
##os###
#####''',
    'link': '''
.....##
....#oo#
....#oo#
....#oo#
....#oo###
....#oo#oo###
.##.#oo#oo#oo##
#oo##oo#oo#oo#o#
#ooo#oooooooooo#
.#oo#ooooooooos#
..#ooooooooooos#
..#ooooooooooos#
...#ooooooooos#
....#ssssssss#
....#aaaaaaab#
....##########''',
    'grab': '''
.......##
...##.#oo###
..#oo##oo#oo#
..#oo##oo#oo#.#
...#oo#oo#oo##o#
...#oo#oo#oo#oo#
.##.#ooooooo#oo#
#oo##oooooooooo#
#ooo#oooooooos#
.#oooooooooooo#
..#ooooooooooo#
..#oooooooooos#
...#ooooooooo#
....#ssssssss#
....#aaaaaaab#
....##########''',
    'hold': '''




....##.##.##
...#oo#oo#oo##
...#oooooooo#o#
....#ooooooooo#
..###ooooooooo#
.#oo#ooooooooo#
.#oooooooooooo#
..#oooooooooos#
...#ooooooooo#
....#ssssssss#
....#aaaaaaab#
....##########''',
    'text': '''

...###.###
..#ooo#ooo#
...###o###
.....#o#
.....#o#
.....#o#
.....#o#
.....#o#
.....#o#
.....#o#
.....#o#
...###o###
..#ooo#ooo#
...###.###''',
}
out = Path(__file__).parent.parent / 'src/assets'
for name, art in ART.items():
    img = Image.new('RGBA', (16, 16))
    for y, row in enumerate(art.split('\n')[1:]):
        for x, c in enumerate(row):
            if c in INK:
                img.putpixel((x, y), tuple(bytes.fromhex(INK[c][1:])) + (255,))
    img.resize((64, 64), Image.NEAREST).quantize(8).save(out / f'cursor-{name}.png', optimize=True)
