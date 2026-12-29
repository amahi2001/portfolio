"""Build the sub's two files from the original drawing, art/sub.webp.

    uv run --no-project --with pillow python scripts/sub.py

- sub-side.webp: a 96-pixel side view, the paint for the solid sub.
- sub.webp: a still of the solid sub in its harbor pose, for the first paint,
  reduced motion and readers without JavaScript.
"""
import subprocess
from PIL import Image

art = Image.open('art/sub.webp').convert('RGBA')
size = 96, round(96 * art.height / art.width)
small = art.resize(size, Image.BOX)
side = small.convert('RGB').quantize(48, kmeans=3, dither=Image.NONE).convert('RGBA')
side.putalpha(small.getchannel('A').point(lambda a: 255 if a > 140 else 0))
side.save('src/assets/sub-side.webp', lossless=True, quality=100, method=6)

draw = '''
import { subRenderer } from './src/scripts/sub-draw.ts';
import { buildSub } from './src/scripts/sub-model.ts';
const side = new Uint8Array(await Bun.stdin.arrayBuffer());
const [w, h] = process.argv.slice(-2).map(Number), sub = subRenderer(buildSub(side, w, h));
await Bun.write(Bun.stdout, new Uint8Array(sub.draw(-68, 0, 0, 0).buffer));
'''
raw = subprocess.run(['bun', '-e', draw, *map(str, size)], input=side.tobytes(), stdout=subprocess.PIPE, check=True).stdout
edge = round((len(raw) / 4) ** .5)
Image.frombytes('RGBA', (edge, edge), raw).save('src/assets/sub.webp', lossless=True)
