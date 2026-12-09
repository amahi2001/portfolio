"""Build the harbor's dawn, day and night from the art in art/.

    uv run --no-project --with pillow python scripts/sky.py

art/harbor-{dawn,day,night}.png are Codex image edits of the sunset harbor
(public/assets/surface.webp), drawn at 3x on the same pixel grid. This script
brings them back to 1x and splits out the parts the page animates:

- night: half the stars, with a reflection each on the water, go to
  surface-night-twinkle.webp; half the lit windows go to three
  surface-night-lit-*.webp layers; the tower gets a red beacon; the moon moves
  down so it clears the name.
- every sky: the Statue of Liberty and the Staten Island ferry, as sprites on
  canvases the size of the art so they share its grid.

Seeded, so a rerun gives the same picture.
"""
import random

from PIL import Image

W, H, HORIZON = 512, 341, 161   # HORIZON: first water row
MOON_DROP = 34                  # art pixels the night moon moves down

h = lambda s: tuple(int(s[i:i + 2], 16) for i in (1, 3, 5))
lum = lambda c: .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
warm = lambda c: c[0] > 170 and c[1] > 110 and c[0] - c[2] > 70
save = lambda im, name: im.save(f'public/assets/{name}.webp', 'WEBP', lossless=True, quality=100, method=6)

STATUE = (140, """
..T........
.TT........
..#........
..#........
..#..#.#...
..#.#####..
..##.###...
...#.###...
...######..
...#######.
....######.
....######.
....#####..
....#####..
...######..
...######..
...#######.
...#######.
..PPPPPPPP.
...PPPPPP..
...PPPPPP..
...PPPPPP..
..PPPPPPPP.
.PPPPPPPPPP
PPPPPPPPPPP
""".split())
FERRY = (100, """
............SS............
.....HH.....SS.....HH.....
....HHHHHHHHHHHHHHHHHH....
...HWHWHWHWHWHWHWHWHWHH...
..HHHHHHHHHHHHHHHHHHHHHH..
.HHWHWHWHWHWHWHWHWHWHWHHH.
HHHHHHHHHHHHHHHHHHHHHHHHHH
.SSSSSSSSSSSSSSSSSSSSSSSS.
""".split())
# Per sky: statue, pedestal, torch, ferry hull, ferry windows, ferry trim.
HARBOR = {
    'dusk': ('#6f4682', '#7d4f88', '#ffd98a', '#e9803a', '#6a3d6e', '#5a3568'),
    'dawn': ('#4f4a86', '#5a558f', '#ffe2bd', '#ee9550', '#4a4478', '#3f3a6c'),
    'day': ('#5f9c8c', '#9aa6b8', '#ffd24a', '#f08a24', '#2b3b5c', '#33405e'),
    'night': ('#0a1230', '#0c1534', '#ffd98a', '#a85a24', '#ffe39a', '#070d24'),
}



def sprite(name, x0, bottom, rows, colours):
    im = Image.new('RGBA', (W, H))
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch in colours:
                im.putpixel((x0 + i, bottom - len(rows) + 1 + j), h(colours[ch]) + (255,))
    save(im, name)


for name, (body, base, torch, hull, glass, trim) in HARBOR.items():
    rows = [('.' * 6 + row + '.' * 6) for row in STATUE[1]] + ['..' + 'P' * 19 + '..', 'P' * 23]  # last two rows: the island
    sprite(f'statue-{name}', STATUE[0] - 6, HORIZON, rows, {'#': body, 'P': base, 'T': torch})
    sprite(f'ferry-{name}', FERRY[0], HORIZON + 3, FERRY[1], {'H': hull, 'W': glass, 'S': trim})

for name in ('dawn', 'day', 'night'):
    big = Image.open(f'art/harbor-{name}.png').convert('RGB')
    im = Image.new('RGB', (W, H))
    im.putdata([big.getpixel((3 * x + 1, 3 * y + 1)) for y in range(H) for x in range(W)])
    if name == 'night':
        px, rng = im.load(), random.Random(name)
        # Move the moon down: lift its pixels, patch the hole from the sky beside it.
        moon = [(x, y) for y in range(40, 100) for x in range(190, 270) if lum(px[x, y]) > 120]
        x0, x1 = min(x for x, _ in moon) - 2, max(x for x, _ in moon) + 2
        disc = {(x, y): px[x, y] for x, y in moon}
        for y in range(min(y for _, y in moon) - 2, max(y for _, y in moon) + 3):
            for x in range(x0, x1 + 1):
                px[x, y] = px[x0 - 1 - (x - x0), y]
        for (x, y), c in disc.items():
            px[x, y + MOON_DROP] = c
        moved = {(x, y + MOON_DROP) for x, y in moon}

        twinkle = Image.new('RGBA', (W, H))
        wins = {k: Image.new('RGBA', (W, H)) for k in 'abc'}
        for y in range(1, HORIZON):
            for x in range(1, W - 1):
                c = px[x, y]
                if warm(c) and (x, y) not in moved:           # a lit window
                    if rng.random() < .5:
                        wins[rng.choice('abc')].putpixel((x, y), c + (255,))
                        px[x, y] = next(px[x - d, y] for d in range(1, 9) if not warm(px[x - d, y]))
                elif lum(c) > 130 and (x, y) not in moved and lum(px[x, y - 1]) < 80 and lum(px[x - 1, y]) < 80:  # a star
                    if rng.random() < .5:
                        twinkle.putpixel((x, y), c + (255,))
                        px[x, y] = px[x, y - 1]
                        ry = HORIZON + 3 + round((HORIZON - y) * .22)
                        for d in (0, 1):
                            twinkle.putpixel((x + d, ry), h('#9fb6e0') + (130,))
        # The torch burns on the shimmering layer.
        for dx, dy in ((2, 0), (1, 1), (2, 1)):
            twinkle.putpixel((STATUE[0] + dx, HORIZON - len(STATUE[1]) - 1 + dy), h('#ffe9a8') + (255,))
        save(twinkle, 'surface-night-twinkle')
        for k, layer in wins.items():
            save(layer, f'surface-night-lit-{k}')
        # Aircraft beacon on the tallest spire: the highest dark pixel above the city.
        sky = px[300, 60]
        by, bx = min((y, x) for x in range(350, 390) for y in range(60, HORIZON) if lum(px[x, y]) < lum(px[x - 6, y]) - 8 and lum(px[x, y]) < 45)
        beacon = Image.new('RGBA', (W, H))
        beacon.putpixel((bx, by - 1), h('#ff4d5e') + (255,))
        for dx, dy in ((1, 0), (-1, 0), (0, -1)):
            beacon.putpixel((bx + dx, by - 1 + dy), h('#ff4d5e') + (90,))
        save(beacon, 'surface-night-lit-beacon')
        print('moon', len(moon), 'beacon', (bx, by))
    save(im, f'surface-{name}')
    print(name)
