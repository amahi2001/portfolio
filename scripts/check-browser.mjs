import assert from 'node:assert/strict';
import { chromium, webkit, devices } from 'playwright';

const server = Bun.serve({
  // Keep connections open through the long scrolls. WebKit reports a closed one as lost.
  hostname: '127.0.0.1', port: 0, idleTimeout: 120,
  fetch(req) {
    const { pathname } = new URL(req.url);
    if (pathname === '/stats/script.js') return new Response('', { headers: { 'Content-Type': 'text/javascript' } });
    if (pathname === '/') return new Response(Bun.file('out/index.html'), {
      headers: { 'Content-Security-Policy': "script-src 'self'; style-src 'self'" },
    });
    return new Response(Bun.file('out' + pathname));
  },
});

async function scrollFromEnd(page, offset) {
  await page.evaluate(async offset => {
    scrollTo({ top: document.documentElement.scrollHeight - innerHeight - offset, behavior: 'instant' });
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, offset);
}

async function checkLanding(page, before) {
  const { gap, top, height } = await page.evaluate(async () => {
    // Measure at rest: the impact shakes the deck for 420ms.
    const shake = document.querySelector('.berth').getAnimations().filter(a => !(a instanceof CSSAnimation));
    await Promise.allSettled(shake.map(a => a.finished));
    const pad = document.querySelector('.berth img').getBoundingClientRect();
    const crab = document.querySelector('.crab').getBoundingClientRect();
    const hull = document.querySelector('.sub').getBoundingClientRect();
    if (!crab.width || crab.left < pad.left || crab.right >= hull.left) throw new Error('Crab did not clear the landing pad');
    // The deck is 124 pixels below the top of the 400px-wide sprite.
    return { gap: pad.top + pad.width * 124 / 400 - hull.bottom, top: pad.top, height: document.documentElement.scrollHeight };
  });
  assert(Math.abs(gap) < 2, `Hull missed the deck by ${gap}px`);
  if (before) {
    assert(Math.abs(top - before.top) < 1, `Sonar moved the deck by ${top - before.top}px`);
    assert.equal(height, before.height, 'Sonar changed the document height');
  }
  return { top, height };
}

async function checkLayout(page) {
  const issues = await page.evaluate(() => {
    const rect = s => document.querySelector(s).getBoundingClientRect();
    const issues = [];
    if (document.documentElement.scrollWidth > innerWidth) issues.push('horizontal overflow');
    // The landing shakes the scene by up to 4 pixels.
    const scene = document.querySelector('.abyss .ocean');
    scene.style.translate = '4px';
    if (document.documentElement.scrollWidth > innerWidth) issues.push('landing shake widens the page');
    scene.style.translate = '';
    for (const el of document.querySelectorAll('.feat, .strip li, .strip a, .sounder')) {
      if (el.scrollWidth > el.clientWidth + 1) issues.push('clipped ' + el.textContent.trim());
    }
    if (rect('.brand').right > rect('.sounder').left || rect('.sounder').right > rect('nav').left ||
        rect('nav').right > innerWidth) issues.push('header overlap');
    for (const el of document.querySelectorAll('.brand, nav a, .strip a, .actions a, .controls button')) {
      if (!el.getClientRects().length) continue;
      const box = el.getBoundingClientRect();
      if (box.width < 44 || box.height < 44) issues.push('small target ' + el.textContent);
    }
    for (const art of document.querySelectorAll('.landscape')) {
      // Reduced motion stretches the scene over the whole zone instead.
      if (getComputedStyle(art.parentElement).position === 'absolute') continue;
      const short = art.offsetHeight - parseFloat(getComputedStyle(art).backgroundSize) / 512 * 341;
      if (short > 1) issues.push(`art ${Math.round(short)}px short in ${art.closest('.zone').className}`);
    }
    for (const zone of document.querySelectorAll('.twilight, .abyss')) {
      const band = getComputedStyle(zone, '::before');
      const text = getComputedStyle(zone.previousElementSibling.querySelector('.walk'));
      if (parseFloat(band.top) < 0 || Number(band.zIndex) >= Number(text.zIndex)) issues.push('covered text before ' + zone.className);
    }
    return issues;
  });
  assert.deepEqual(issues, []);
}

// Runs `fn` with an extra stylesheet, which the page's own CSP allows.
async function withStyle(page, css, fn) {
  await page.evaluate(css => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    document.adoptedStyleSheets = [sheet];
  }, css);
  const result = await fn();
  await page.evaluate(() => { document.adoptedStyleSheets = []; });
  return result;
}

// Compares the opening text with the scenery behind it. Text shadows do not count.
async function checkContrast(page) {
  const texts = await page.evaluate(async () => {
    await Promise.allSettled(document.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished));
    return [['.origin', 4.5], ['.lead', 3], ['.lead mark', 3], ['.pitch', 4.5]].map(([name, min]) => {
      const el = document.querySelector(name), range = document.createRange();
      range.selectNodeContents(el);
      const rects = [...range.getClientRects()].filter(r => r.width > 4 && r.bottom < innerHeight).map(r => [r.x, r.y, r.width, r.height]);
      return { name, min, color: getComputedStyle(el).color, rects };
    });
  });
  const bare = '.surface-name *, .surface-intro * { color:transparent !important; text-shadow:none !important; transition:none !important; } mark { background:none !important; } .org img { visibility:hidden; }';
  const shot = await withStyle(page, bare, () => page.screenshot({ scale: 'css' }));
  const issues = await page.evaluate(async ({ shot, texts }) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + shot;
    await img.decode();
    const ctx = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d');
    ctx.drawImage(img, 0, 0);
    const linear = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
    const light = ([r, g, b]) => .2126 * linear(r) + .7152 * linear(g) + .0722 * linear(b) + .05;
    return texts.flatMap(({ name, min, color, rects }) => {
      const text = light(color.match(/[\d.]+/g).map(Number)), ratios = [];
      for (const rect of rects) {
        const { data } = ctx.getImageData(...rect);
        for (let i = 0; i < data.length; i += 16) {
          const back = light(data.subarray(i, i + 3));
          ratios.push(Math.max(text, back) / Math.min(text, back));
        }
      }
      // Skip the worst 5%: plankton and light shafts drift behind the text.
      const worst = ratios.sort((a, b) => a - b)[Math.floor(ratios.length * .05)];
      return worst < min ? [`${name} contrast ${worst.toFixed(2)}, needs ${min}`] : [];
    });
  }, { shot: shot.toString('base64'), texts });
  assert.deepEqual(issues, []);
}

// At both ends of the crossing the visible ship must stay clear of the hull.
async function checkFerry(page, touch) {
  const ship = page.getByRole('button', { name: 'Sound the ferry horn' });
  const clip = await ship.evaluate(el => {
    const crossing = el.getAnimations()[0], sub = document.querySelector('.sub');
    crossing.pause();
    const { delay, duration } = crossing.effect.getTiming();
    for (const end of [0, 1]) {
      crossing.currentTime = delay + (2 + end) * duration;
      const r = el.getBoundingClientRect();
      if (r.left < 0 || r.right > sub.getBoundingClientRect().left || r.height < 44 ||
          !el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) {
        throw new Error('Ferry cannot be reached at the end of its route');
      }
    }
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x, y, width, height };
  });
  const only = 'body * { visibility:hidden !important; }';
  const empty = await withStyle(page, only, () => page.screenshot({ clip }));
  const ferry = await withStyle(page, only + '.ferry span { visibility:visible !important; }', () => page.screenshot({ clip }));
  assert(!ferry.equals(empty), 'Ferry sprite missing');
  await page.evaluate(() => { window.reeds = 0; window.played = []; });
  if (touch) await ship.tap();
  else await ship.press('Enter');
  assert.equal(await page.evaluate(() => window.reeds), 2);
  assert(await page.evaluate(() => window.played.some(el => el.matches('.ferry span'))), 'Ferry did not rock');
  await ship.evaluate(el => el.getAnimations()[0].play());
}

// The night name is as pale as the moon, so the two must not overlap.
async function checkMoon(page) {
  const { width, height } = page.viewportSize(), issues = [];
  for (const [w, h] of [[1280, 720], [1366, 768], [1536, 730], [1920, 1080], [1920, 900], [width, height]]) {
    await page.setViewportSize({ width: w, height: h });
    const bright = await page.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const img = new Image();
      img.src = getComputedStyle(document.querySelector('.surface')).getPropertyValue('--sky').match(/url\("?([^")]+)/)[1];
      await img.decode();
      const el = document.querySelector('.surface .landscape'), harbor = getComputedStyle(el), px = parseFloat(harbor.backgroundSize) / 512;
      const [x, y] = harbor.backgroundPosition.split(' ').map(n => parseFloat(n) / 100);
      const box = el.getBoundingClientRect(), range = document.createRange();
      range.selectNodeContents(document.querySelector('#abrar'));
      const name = range.getBoundingClientRect();
      const ctx = Object.assign(document.createElement('canvas'), { width: 512, height: 341 }).getContext('2d');
      ctx.drawImage(img, 0, 0);
      const { data } = ctx.getImageData(Math.floor((name.x - (box.width - px * 512) * x) / px), Math.floor((name.y - box.top - (box.height - px * 341) * y) / px),
        Math.ceil(name.width / px), Math.ceil(name.height / px));
      let bright = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 390) bright++;
      return bright;
    });
    // A few stars behind the name are fine. The moon is about 280 pixels.
    if (bright > 30) issues.push(`moon behind the name at ${w}x${h} (${bright} bright pixels)`);
  }
  assert.deepEqual(issues, []);
}

// Zooming out changes the size of an effect pixel but not always how many fit, and the canvas must still fill the screen.
async function checkCanvas(page) {
  const { width, height } = page.viewportSize();
  for (const [w, h] of [[960, 600], [1440, 900], [width, height]]) {
    await page.setViewportSize({ width: w, height: h });
    const short = await page.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const { width, height } = document.querySelector('.fx.color').getBoundingClientRect();
      return Math.max(Math.abs(width - innerWidth), Math.abs(height - innerHeight));
    });
    assert(short < 6, `Effects canvas is ${short}px off at ${w}x${h}`);
  }
}

// The solid sub faces right in the harbor, turns to the text below, and spins when dragged.
async function checkSub(page, touch) {
  const turned = (from, to) => page.waitForFunction(([from, to]) => {
    const turn = Number(document.querySelector('.sub .solid')?.dataset.turn);
    return turn >= from && turn <= to;
  }, [from, to], { timeout: 15000 }); // The spin runs on page time, which slows with the frame rate.
  // Without a cursor in the window the sub keeps its own heading.
  const leave = () => page.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent('pointerleave')));
  await leave();
  await turned(-68, -68);
  const [still, solid] = await page.evaluate(() => ['.sub img', '.sub .solid'].map(s => {
    const { x, y, width, height } = document.querySelector(s).getBoundingClientRect();
    return [x, y, width, height].map(Math.round);
  }));
  assert.deepEqual(still, solid, 'The still and the solid sub sit in different places');
  const hull = await page.locator('.sub').boundingBox(), x = hull.x + hull.width / 2, y = hull.y + hull.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  assert.equal(await page.locator('.sub.pressed').count(), 1, 'Press should compress the hull');
  const recoiling = () => document.querySelector('.sub').getAnimations().some(a => !(a instanceof CSSAnimation || a instanceof CSSTransition));
  assert(!await page.evaluate(recoiling), 'Sonar fired before release');
  await page.mouse.move(x - 120, y, { steps: 8 });
  await turned(-220, -100);
  await page.mouse.up();
  assert(!await page.evaluate(recoiling), 'Drag fired sonar');
  assert.equal(await page.locator('.sub.pressed').count(), 0);
  // The lit career line reaches two thirds of the way down the screen, wherever the reader is.
  const tip = await page.evaluate(async () => {
    const log = document.querySelector('.timeline');
    scrollTo({ top: log.getBoundingClientRect().top + scrollY - innerHeight * .3, behavior: 'instant' });
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (!document.documentElement.classList.contains('no-sdt')) {
      const line = getComputedStyle(log, '::before');
      return (log.getBoundingClientRect().top + parseFloat(line.height) * new DOMMatrix(line.transform).d) / innerHeight;
    }
  });
  if (tip) assert(Math.abs(tip - .66) < .02, `Career line ends at ${tip} of the screen`);
  // The fish follows the cursor and the sub watches it, but the hull keeps its lane. Without a cursor it faces the text.
  await leave();
  await turned(40, 70);
  if (!touch) {
    const at = await page.locator('.sub').boundingBox(), cx = at.x + at.width / 2, cy = at.y + at.height / 2;
    await page.mouse.move(20, cy);
    await turned(72, 92);
    await page.mouse.move(cx, cy);
    await turned(-8, 8);
    await page.mouse.move(cx + 60, cy);
    await turned(-70, -24);
    // Compare centres with some slack: the hull bobs by an art pixel, and a ping squashes it in place.
    await checkFish(page);
    const now = await page.locator('.sub').boundingBox();
    assert(Math.hypot(now.x + now.width / 2 - cx, now.y + now.height / 2 - cy) < 8, 'The sub left its lane to follow the cursor');
  }
  await leave();
  if (touch) await checkEscort(page);
  await turned(40, 70);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
}

// The fish arrives a moment after the cursor, the periscope lights up, and the fish leaves with the cursor.
async function checkFish(page) {
  const gap = (x, y) => page.locator('.minnow').evaluate((el, [x, y]) => {
    const r = el.getBoundingClientRect();
    return Math.hypot(r.x + r.width / 2 - x, r.y + r.height / 2 - y);
  }, [x, y]);
  const { width, height } = page.viewportSize(), x = width * .3, y = height * .75;
  await page.mouse.move(width * .75, height * .3);
  await page.waitForFunction(() => !document.querySelector('.minnow').hidden);
  await page.waitForTimeout(1500);
  await page.mouse.move(x, y);
  assert(await gap(x, y) > 120, 'The fish jumps to the cursor');
  const lit = page.waitForFunction(() => {
    const sub = document.querySelector('.sub .solid'), { data } = sub.getContext('2d').getImageData(0, 0, sub.width, sub.height);
    for (let i = 0; i < data.length; i += 4) if (data[i] === 0xff && data[i + 1] === 0xf8 && data[i + 2] === 0xd2) return true;
  });
  // It circles the cursor, and bolts when the light catches it.
  for (const end = Date.now() + 5000; await gap(x, y) > 110;) {
    assert(Date.now() < end, 'The fish lost the cursor');
    await page.waitForTimeout(50);
  }
  await lit;
  await page.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent('pointerleave')));
  await page.waitForFunction(() => document.querySelector('.minnow').hidden);
}

// Without a mouse the fish keeps the sub company, comes to a tap on open water, then goes back.
async function checkEscort(page) {
  const within = (selector, reach) => page.waitForFunction(([selector, reach]) => {
    const middle = el => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
    const fish = document.querySelector('.minnow'), [x, y] = middle(fish), [cx, cy] = middle(document.querySelector(selector));
    return !fish.hidden && Math.hypot(x - cx, y - cy) < reach;
  }, [selector, reach]);
  await within('.sub', 90);
  const role = page.locator('.timeline .role').first(), box = await role.boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await within('.timeline .role', 70);
  await within('.sub', 90);
}

// Pixel cursors load, and links, text and the sub keep the shapes readers expect.
async function checkCursor(page, still) {
  const issues = await page.evaluate(async () => {
    if (!matchMedia('(pointer:fine)').matches) return [];
    const issues = [];
    for (const [selector, art, fallback] of [['h1', 'arrow', 'default'], ['.lead', 'text', 'text'], ['.button', 'link', 'pointer'], ['nav a', 'link', 'pointer'], ['.sub', 'grab', 'grab']]) {
      const { cursor, pointerEvents } = getComputedStyle(document.querySelector(selector));
      if (pointerEvents === 'none') continue;
      const url = cursor.match(/url\("?([^")]+)/)?.[1];
      if (!url?.includes('cursor-' + art) || !cursor.endsWith(fallback)) { issues.push(`${selector} shows ${cursor}`); continue; }
      const img = new Image();
      img.src = url;
      await img.decode();
      // Browsers may refuse anything over 32 CSS pixels.
      if (img.width !== 64 || img.height !== 64) issues.push(art + ' is the wrong size');
    }
    return issues;
  });
  assert.deepEqual(issues, []);
  if (still) return;
  // Counts bright spray above the waterline and bubbles below it, around the crossing.
  const { x, sea } = await page.evaluate(() => {
    const art = document.querySelector('.surface .landscape');
    return { x: innerWidth * .52, sea: art.getBoundingClientRect().top + art.offsetHeight * .47 };
  });
  const drawn = () => page.evaluate(([x, sea]) => {
    const canvas = document.querySelector('.fx.color'), k = canvas.width / canvas.getBoundingClientRect().width;
    const count = (top, height) => {
      const { data } = canvas.getContext('2d').getImageData((x - 40) * k, top * k, 80 * k, height * k);
      let n = 0;
      for (let i = 3; i < data.length; i += 4) n += data[i] === 255; // light is see-through
      return n;
    };
    return { above: count(sea - 60, 54), below: count(sea + 12, 100) };
  }, [x, sea]);
  await page.mouse.move(x, sea - 80);
  await page.waitForTimeout(200);
  const dry = await drawn();
  let most = { above: 0, below: 0 };
  for (let i = 0; i < 24; i++) {
    await page.mouse.move(x, sea + (i % 8 < 4 ? 1 : -1) * 20 * (i % 4 + 1));
    await page.waitForTimeout(40);
    const now = await drawn();
    most = { above: Math.max(most.above, now.above), below: Math.max(most.below, now.below) };
  }
  assert(most.above > dry.above + 6, 'The cursor does not splash');
  assert(most.below > dry.below + 6, 'The cursor leaves no bubbles');
}

// The lamp must light the hull after a jump, which fires a single scroll event.
async function checkLamp(page) {
  await page.evaluate(() => document.querySelector('#contact').scrollIntoView({ behavior: 'instant' }));
  await page.waitForFunction(() => document.querySelector('.dark').style.getPropertyValue('--lx'), null, { timeout: 5000 });
  const [dx, dy] = await page.evaluate(async () => {
    await new Promise(resolve => setTimeout(resolve, 300));
    const dark = document.querySelector('.dark'), at = dark.getBoundingClientRect(), hull = document.querySelector('.sub').getBoundingClientRect();
    return [at.left + parseFloat(dark.style.getPropertyValue('--lx')) - (hull.left + hull.width * .4),
      at.top + parseFloat(dark.style.getPropertyValue('--ly')) - (hull.top + hull.height * .5)];
  });
  assert(Math.hypot(dx, dy) < 8, `Lamp is ${Math.round(dx)}, ${Math.round(dy)} px from the hull`);
}

// Drifting flakes must not land on text, where they read as punctuation.
async function checkFlakes(page) {
  await page.evaluate(async () => {
    document.querySelector('#work').scrollIntoView({ behavior: 'instant' });
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  const { on, off } = await page.evaluate(() => {
    const canvas = document.querySelector('.fx.color'), scale = canvas.width / canvas.getBoundingClientRect().width;
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    // Only the colours of snow and plankton. Bubbles and sonar rings may cross the text.
    const flakes = new Set([0x4f7f8c, 0x6f9ea5, 0x93bfbd, 0x1e6e86, 0x4de3ff, 0xeffffb]);
    const drawn = (x, y, w, h) => {
      let n = 0;
      for (let j = Math.max(0, Math.floor(y)); j < Math.min(canvas.height, y + h); j++)
        for (let i = Math.max(0, Math.floor(x)); i < Math.min(canvas.width, x + w); i++) {
          const p = (j * canvas.width + i) * 4;
          n += data[p + 3] > 0 && flakes.has(data[p] << 16 | data[p + 1] << 8 | data[p + 2]);
        }
      return n;
    };
    let on = 0;
    const range = document.createRange(), texts = document.createTreeWalker(document.querySelector('#work'), NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      range.selectNodeContents(texts.currentNode);
      for (const r of range.getClientRects()) on += drawn(r.x * scale, r.y * scale, r.width * scale, r.height * scale);
    }
    return { on, off: drawn(0, 0, canvas.width, canvas.height) };
  });
  assert(off > 0, 'No flakes to check');
  assert.equal(on, 0, 'Flakes drift over the text');
}

// Every key phrase turns amber once seen, and flares when a ping passes over it.
const amber = () => [...document.querySelectorAll('mark')].every(el => getComputedStyle(el).color === 'rgb(255, 208, 139)');
async function checkMarks(page) {
  await page.evaluate(() => { window.played = []; });
  await page.keyboard.press('p');
  assert(await page.evaluate(() => window.played.includes(document.querySelector('.lead mark'))), 'Ping skips the key phrases');
  assert(!await page.evaluate(amber), 'Key phrases light up before they are seen');
  await page.evaluate(async () => {
    for (const el of document.querySelectorAll('mark')) {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      for (let i = 0; i < 30 && !el.classList.contains('locked'); i++) await new Promise(requestAnimationFrame);
    }
    // Leave the deck before the sub lands, and let the page notice.
    scrollTo({ top: 0, behavior: 'instant' });
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.waitForFunction(amber);
}

// The log fills as animals are met, and the count beside the email button agrees with it.
async function checkLog(page, met) {
  const log = await page.evaluate(() => ({
    slots: document.querySelectorAll('.slots .met').length,
    names: [...document.querySelectorAll('.contact-log .met span')].map(el => el.textContent),
    hidden: [...document.querySelectorAll('.contact-log .slot:not(.met) span')].map(el => el.textContent),
    says: document.querySelector('.contact-log p').textContent,
  }));
  assert.deepEqual(log.names, met);
  assert.equal(log.slots, met.length);
  assert(log.hidden.length === 6 - met.length && log.hidden.every(name => name === '???'), 'The log gives away a name');
  assert.equal(log.says, `${met.length} of 6 met. ` + (met.length === 6 ? 'The crab is impressed.' : 'Someone is still hiding.'));
}

// Chromium redraws the whole window on every frame for a blended layer, or for a tilted one outside a parent with a filter.
async function checkLayers(page) {
  assert.deepEqual(await page.evaluate(async () => {
    const found = new Set();
    for (const top of [innerHeight * .4, document.querySelector('.twilight').offsetTop + innerHeight * .6, document.documentElement.scrollHeight - innerHeight * 1.3]) {
      scrollTo({ top, behavior: 'instant' });
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      for (const el of document.body.querySelectorAll('*')) {
        const { mixBlendMode, transform, rotate } = getComputedStyle(el);
        const contained = () => { for (let up = el.parentElement; up; up = up.parentElement) if (getComputedStyle(up).willChange === 'filter') return true; };
        if (mixBlendMode !== 'normal') found.add('blend ' + el.className);
        if ((rotate !== 'none' || transform !== 'none' && Math.abs(new DOMMatrix(transform).b) > .001) && !contained()) found.add('tilt ' + el.className);
      }
    }
    scrollTo({ top: 0, behavior: 'instant' });
    return [...found];
  }), []);
}

// A ping by hand frames the results on screen and sounds. The sub's own pings do neither.
async function checkProof(page) {
  const frames = () => page.evaluate(() => {
    const canvas = document.querySelector('.fx.color');
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    const catches = [...document.querySelectorAll('.catch')].filter(el => { const r = el.getBoundingClientRect(); return r.top > 80 && r.bottom < innerHeight - 20; });
    const scale = canvas.width / canvas.getBoundingClientRect().width;
    return catches.map(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect(), x = Math.round(r.left * scale) - 3, y = Math.round(r.top * scale) - 1;
      return [0, 1, 2, 3].every(i => { const p = (y * canvas.width + x + i) * 4; return data[p] === 0xff && data[p + 1] === 0xd0 && data[p + 2] === 0x8b; });
    });
  });
  const before = await page.evaluate(() => { window.tracked = []; return window.reeds || 0; });
  await page.locator('#work').evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
  await litUp(page, '.reef .creature');
  assert(!(await frames()).includes(true), 'The automatic ping framed a result');
  assert.equal(await page.evaluate(() => window.reeds || 0), before, 'The automatic ping made a sound');
  await page.locator('.reef .creature.sonar-lit').waitFor({ state: 'detached' });
  await page.keyboard.press('p');
  // The ring needs a second to cross a wide screen, and the frames hold for longer than that.
  let framed;
  for (const deadline = Date.now() + 5000; Date.now() < deadline && !(framed?.length && framed.every(Boolean));) {
    await page.waitForTimeout(100);
    framed = (await frames()).map((on, i) => on || !!framed?.[i]);
  }
  assert(framed.length && framed.every(Boolean), 'A ping missed a result');
  assert(await page.evaluate(() => window.reeds) > before, 'The sonar is silent');
  await page.waitForTimeout(400);
  await page.keyboard.press('p');
  assert.deepEqual(await page.evaluate(() => window.tracked), [['Sonar ping', { zone: 'Sunlit' }]], 'Count one ping per zone');
  await page.waitForTimeout(1000);
}

// The console is fullest on laptops, so nothing in it may push into the page margin.
async function checkConsole(page) {
  const { width, height } = page.viewportSize();
  for (const w of [1152, 1280, 1366, 1409, 1440, 1473, 1536, width]) {
    await page.setViewportSize({ width: w, height });
    const spill = await page.evaluate(() => {
      const helm = document.querySelector('.helm'), rect = s => helm.querySelector(s).getBoundingClientRect();
      const edge = innerWidth - parseFloat(getComputedStyle(helm).paddingRight);
      return Math.max(rect('nav').right - edge, rect('.brand').right - rect('.instruments').left, rect('.instruments').right - rect('nav').left);
    });
    assert(spill < 1, `Console spills ${Math.round(spill)}px at ${w}`);
  }
}

// The flippers and head pull at the shell's front rim, which must never bend.
async function checkShell(page) {
  const bent = await page.locator('.reef .creature').evaluate(async el => {
    const canvas = el.querySelector('.puppet'), art = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height });
    // The canvas is the painting with 8 pixels of room on every side.
    art.getContext('2d').drawImage(el.querySelector('img'), 8, 8);
    const rim = c => c.getContext('2d').getImageData(8 + 56, 8 + 20, 14, 21).data.join(), still = rim(art);
    for (let i = 0; i < 20; i++) {
      if (rim(canvas) !== still) return true;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    return false;
  });
  assert(!bent, 'The turtle’s shell bends');
}

// Forgets past lights, then waits for a sonar light, which may have gone out again. Returns how it looked as it came on.
const forgetLights = page => page.evaluate(() => window.lit.clear());
const litUp = async (page, selector) => (await page.waitForFunction(selector => {
  for (const [el, look] of window.lit) if (el.matches(selector)) return look;
}, selector)).jsonValue();

// A painted animal moves in whole pixels, in place of the still painting.
async function checkPuppet(page, animal) {
  const moved = await page.locator(animal).evaluate(async el => {
    const canvas = el.querySelector('.puppet'), ctx = canvas.getContext('2d');
    const read = () => ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const before = read(), colors = new Set(new Uint32Array(before.buffer));
    for (let i = 0; i < 120; i++) {
      await new Promise(requestAnimationFrame);
      const now = read();
      if (now.some((v, i) => v !== before[i])) return { still: getComputedStyle(el.querySelector('img')).visibility, blur: [...new Set(new Uint32Array(now.buffer))].filter(c => !colors.has(c)).length };
    }
  });
  assert(moved, animal + ' does not move');
  assert.equal(moved.still, 'hidden', 'The still painting shows behind ' + animal);
  assert(moved.blur < 3, animal + ' blurs as it moves');
}

// Starting at any chapter and scrolling up meets the animals on the way, and only those.
async function checkAscent(page) {
  const fresh = async hash => {
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForFunction(() => document.querySelector('.sounder b').textContent === '0 m');
    await page.reload();
    await page.locator('.sub.is-solid').waitFor();
    await page.evaluate(hash => document.querySelector(hash).scrollIntoView({ behavior: 'instant' }), hash);
  };
  const met = () => page.evaluate(() => [...document.querySelectorAll('.contact-log .met span')].map(el => el.textContent));
  const climb = to => page.evaluate(async to => {
    // About 0.8 screens a second, a reading scroll.
    const stop = to ? document.querySelector(to).getBoundingClientRect().top + scrollY : 0;
    for (let last = performance.now(); scrollY > stop + 1;) {
      const now = await new Promise(requestAnimationFrame);
      scrollTo({ top: Math.max(stop, scrollY - innerHeight * .8 * Math.min(.05, (now - last) / 1000)), behavior: 'instant' });
      last = now;
    }
  }, to);
  await fresh('#career');
  await climb('#work');
  assert.deepEqual(await met(), ['Turtle', 'Whale'], 'Climbing from Career');
  await fresh('#contact');
  await climb('#work');
  // The jump can end at the dock, where the crab may answer first.
  assert.deepEqual((await met()).filter(name => name !== 'Crab'), ['Turtle', 'Whale', 'Oarfish', 'Angler', 'Octopus'], 'Climbing from the dock');
}

// The sound device must not stay awake after the last reply.
async function checkQuiet(page) {
  await page.waitForFunction(() => window.contexts.every(c => c.state !== 'running'));
}

async function checkReactions(page, touch) {
  // Earlier checks have already scrolled through the dive. Start with fresh encounters.
  const atSurface = () => page.waitForFunction(() => document.querySelector('.sounder b').textContent === '0 m');
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await atSurface();
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.sub.is-solid').waitFor();
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await atSurface();
  await checkLog(page, []);
  await checkProof(page);
  await checkQuiet(page);
  await checkLog(page, ['Turtle']);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await atSurface();
  await page.reload();
  await page.locator('.sub.is-solid').waitFor();
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await atSurface();
  const encounter = async actor => {
    await page.locator(actor).evaluate(el => {
      const zone = el.closest('.zone'), [from, to] = zone.dataset.depth.split(' ').map(Number);
      const start = zone.getBoundingClientRect().top + scrollY - innerHeight * .6;
      const length = zone.nextElementSibling ? zone.offsetHeight : document.documentElement.scrollHeight - innerHeight - start;
      scrollTo({ top: start + length * (Number(el.dataset.pingAt) + 5 - from) / (to - from), behavior: 'instant' });
    });
    await litUp(page, actor);
    assert(await page.locator(actor).evaluate(el => {
      const pixels = el.getContext('2d').getImageData(0, 0, el.width, el.height).data;
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && pixels.some(value => value > 0);
    }), actor + ' missing or clipped');
    await page.locator(actor + '.sonar-lit').waitFor({ state: 'detached' });
  };
  for (const zone of ['.reef', '.twilight', '.abyss']) {
    if (zone === '.abyss') await encounter('.oarfish');
    await page.locator(zone + ' .log').evaluate(el => el.scrollIntoView({ behavior: 'instant', block: 'start' }));
    const lit = page.locator(zone + ' .creature.sonar-lit');
    assert((await litUp(page, zone + ' .creature')).clear, zone + ' reaction dimmed or clipped');
    await checkPuppet(page, zone + ' .creature');
    if (zone === '.reef') await checkShell(page);
    await lit.waitFor({ state: 'detached' });
    // Even after the automatic encounter a hull tap must still work.
    // The octopus can already be swimming alongside the Lab on tall displays.
    if (zone === '.abyss') await encounter('.octopus');
    const sub = await page.locator('.sub').boundingBox();
    const x = sub.x + sub.width / 2, y = sub.y + sub.height / 2;
    await forgetLights(page);
    if (touch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await litUp(page, zone + ' .creature');
    await lit.waitFor({ state: 'detached' });
  }
  await page.locator('#server dt.locked').first().waitFor();
  await checkLog(page, ['Turtle', 'Whale', 'Oarfish', 'Angler', 'Octopus']);
  assert.equal(await page.locator('.work-list dt.locked').count(), 0);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await atSurface();
  await page.locator('#work').evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
  const repeat = await page.locator('.sub').evaluate(async el => {
    for (let i = 0; i < 35; i++) {
      await new Promise(requestAnimationFrame);
      if (el.getAnimations().some(a => !(a instanceof CSSAnimation || a instanceof CSSTransition))) return true;
    }
    return false;
  });
  assert(!repeat, 'Repeated descent fired sonar');
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
}

async function checkPage(browser, width, height, sky, mode = '') {
  const page = await browser.newPage({
    ...(width < 768 ? devices['iPhone 13'] : {}), viewport: { width, height },
    reducedMotion: mode === 'reduce' ? 'reduce' : 'no-preference', javaScriptEnabled: mode !== 'no-js',
  });
  // WebKit can restore an old scroll position on reload, which would meet animals early.
  await page.addInitScript(() => {
    history.scrollRestoration = 'manual';
    // Note brief effects as they start, so a busy machine cannot look too late.
    window.played = [];
    window.lit = new Map();
    const { animate } = Element.prototype;
    Element.prototype.animate = function (...args) { window.played.push(this); return animate.apply(this, args); };
    new MutationObserver(changes => {
      for (const { target } of changes) {
        if (!target.classList.contains('sonar-lit')) continue;
        const box = target.getBoundingClientRect();
        window.lit.set(target, { clear: Number(getComputedStyle(target).opacity) > .9 && box.left >= 0 && box.right <= innerWidth });
      }
    }).observe(document, { subtree: true, attributeFilter: ['class'] });
  });
  // Exercise the horn and the sonar without playing through the test machine’s speakers.
  await page.addInitScript(() => {
    if (!window.AudioContext) return;
    window.AudioContext = class extends AudioContext {
      constructor() {
        super();
        (window.contexts ??= []).push(this);
        const gain = this.createGain();
        gain.gain.value = 0;
        gain.connect(this.destination);
        Object.defineProperty(this, 'destination', { value: gain });
      }
      createOscillator() { window.reeds = (window.reeds || 0) + 1; return super.createOscillator(); }
    };
    window.tracked = [];
    window.umami = { track: (...event) => window.tracked.push(event) };
  });
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  const timeout = 8000;
  page.setDefaultTimeout(timeout);
  // Pages open slowly on a busy machine, and that is not what these checks are for.
  page.setDefaultNavigationTimeout(30000);
  try {
    if (mode === 'fallback' || mode === 'reduce') {
      await page.addInitScript(() => {
        const supports = CSS.supports.bind(CSS);
        CSS.supports = (...args) => !args[0].includes('animation-timeline') && supports(...args);
      });
    }
    if (mode === 'toolbar' || mode === 'fallback' || mode === 'reduce') {
      // Model a collapsed toolbar, or an engine without scroll timelines.
      await page.route('**/*.css', async route => {
        const response = await route.fetch();
        const css = await response.text();
        const body = mode === 'toolbar'
          ? css.replace(/([\d.]+)svh\b/g, (_, n) => Number(n) * height * .009 + 'px')
          : css.replace(/@supports\s*\(animation-timeline:\s*view\(\)\)/g, '@supports (unknown: test)');
        assert.notEqual(body, css);
        await route.fulfill({ response, body });
      });
    }
    await page.goto(new URL('/?sky=' + sky, server.url).href);
    const badLinks = await page.evaluate(() => [...document.links].filter(link => {
      const href = link.getAttribute('href');
      if (href.startsWith('#') || href.startsWith('mailto:')) return link.target !== '';
      return link.target !== '_blank' || !link.relList.contains('noopener');
    }).map(link => link.href));
    assert.deepEqual(badLinks, [], 'Unexpected link targets');
    if (mode === 'no-js') {
      await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
      // WebKit updates the CSS timeline after scrolling. With scripting off, poll from the test process.
      const meter = page.locator('.sounder');
      if (await meter.isVisible()) {
        const deadline = Date.now() + timeout;
        const depth = () => meter.evaluate(el => getComputedStyle(el).getPropertyValue('--depth').trim());
        while (await depth() !== '3800' && Date.now() < deadline) await page.waitForTimeout(50);
        assert.equal(await depth(), '3800');
      }
      assert(await page.evaluate(amber), 'Key phrases need no script');
      return;
    }
    await page.evaluate(() => document.fonts.ready);
    const meter = page.locator('.sounder b');
    assert.equal(await meter.innerText(), '0 m');
    await page.waitForFunction(sky => (document.documentElement.dataset.sky || 'dusk') === sky, sky);
    await page.locator('.traveler').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
    await checkContrast(page);
    if (width >= 768 || mode === 'reduce') await checkCursor(page, mode === 'reduce');
    if (mode !== 'reduce') await checkFerry(page, width < 768);
    if (mode === 'reduce') assert(await page.evaluate(amber), 'Key phrases need no motion');
    else {
      await checkMarks(page);
      await checkSub(page, width < 768);
      if (sky === 'night' && !mode) { await checkReactions(page, width < 768); await checkAscent(page); }
    }
    if (sky === 'night' && width >= 1280) { await checkMoon(page); await checkCanvas(page); await checkConsole(page); }
    if (mode === 'fallback') await checkLamp(page);
    if (!mode && width >= 768) { await checkFlakes(page); await checkLayers(page); }
    await page.evaluate(async () => {
      scrollTo({ top: 0, behavior: 'instant' });
      // The lamp check can end on the deck, so let the page notice the sub has left.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const meterLeft = await page.locator('.sounder').evaluate(el => el.getBoundingClientRect().left);
    for (const hash of ['#work', '#contact']) {
      const box = await page.locator(`.surface-intro .actions a[href="${hash}"]`).boundingBox();
      assert(box.y + box.height <= height, 'Opening action below the fold');
    }
    if (mode === 'toolbar') {
      await page.locator('.surface-intro .actions a[href="#work"]').click();
      await page.waitForFunction(() => {
        const start = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
        return Math.abs(document.querySelector('#work').getBoundingClientRect().top - start) < 2;
      });
      await page.evaluate(async () => {
        // A jump made mid-glide lands the leftover pixels too low.
        for (let y = -1; y !== scrollY;) { y = scrollY; await new Promise(resolve => setTimeout(resolve, 100)); }
      });
      assert.equal(await page.locator('nav [aria-current]').getAttribute('href'), '#work');
    }
    // One pixel before the two-pixel landing threshold, regardless of how the heading wraps.
    if (mode !== 'reduce') await page.evaluate(() => {
      // Keep a count even if an engine finishes the short jump between frames.
      const animate = Element.prototype.animate;
      window.impacts = [];
      Element.prototype.animate = function (frames, options) {
        if (this.matches('.berth, .crab')) window.impacts.push(this.className);
        return animate.call(this, frames, options);
      };
    });
    await scrollFromEnd(page, 3);
    assert.match(await meter.innerText(), /^3,79\d m$/);
    assert.equal(await page.locator('.sub.landed').count(), 0);
    // Browser zoom can leave a fraction of a pixel that no scroll reaches.
    await scrollFromEnd(page, 1);
    assert.equal(await meter.innerText(), '3,800 m');
    await scrollFromEnd(page, 0);
    assert.equal(await meter.innerText(), '3,800 m');
    const shift = await page.locator('.sounder').evaluate((el, left) => el.getBoundingClientRect().left - left, meterLeft);
    assert(Math.abs(shift) < 1, `Header moved ${shift}px between zones`);
    assert.equal(await page.locator('nav [aria-current]').getAttribute('href'), '#contact');
    await checkLayout(page);
    if (mode === 'reduce') {
      assert(await page.locator('.berth').evaluate(el => {
        const sub = getComputedStyle(el, '::before');
        return /\/sub\.[\w-]+\.webp/.test(sub.backgroundImage) && Math.abs(parseFloat(sub.top) + parseFloat(sub.height) * .865 - el.offsetWidth * .31) < 2;
      }), 'Missing static sub on deck');
      assert.equal(await page.locator('.sub .solid').count(), 0, 'The still page needs no solid sub');
      assert(await page.locator('.sub').evaluate(el => el.getBoundingClientRect().bottom < 0));
      return;
    }
    assert.deepEqual(await page.evaluate(() => window.impacts), ['berth', 'crab']);
    const before = await checkLanding(page);
    if (mode === 'depart') {
      // Let the first landing play out, then touch down and lift off again before its ping is due.
      await page.waitForTimeout(1100);
      await scrollFromEnd(page, 60);
      const answered = await page.evaluate(async () => {
        const root = document.documentElement, berth = document.querySelector('.berth');
        const away = async offset => {
          scrollTo({ top: root.scrollHeight - innerHeight - offset, behavior: 'instant' });
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        };
        await away(0);
        if (!document.querySelector('.sub.landed')) return 'no landing';
        await away(60);
        // Animals in view may still get a ping of their own. Only the docking ping lights the berth.
        let lit = false;
        const watch = new MutationObserver(() => { lit ||= !!berth.parentElement.querySelector('.berth.sonar-lit, .berth .sonar-lit'); });
        watch.observe(berth, { subtree: true, attributes: true, childList: true });
        await new Promise(resolve => setTimeout(resolve, 1100));
        watch.disconnect();
        return lit;
      });
      assert.equal(answered, false, 'The docking ping fired after the sub had left');
      assert.equal(await page.locator('.berth .sonar-lit').count(), 0);
      assert.equal(await page.locator('.contact .button').evaluate(el => el.getAnimations().length), 0);
      // A saved pause should not fetch or build the voxel model until Resume.
      await page.locator('.hold').click();
      const hullRequests = [];
      page.on('request', req => {
        if (/\/_astro\/sub-(3d|worker|side)[.-]/.test(req.url())) hullRequests.push(req.url());
      });
      await page.reload();
      await page.locator('html.still').waitFor();
      await page.evaluate(() => new Promise(resolve => (window.requestIdleCallback ?? setTimeout)(resolve)));
      assert.deepEqual(hullRequests, []);
      await page.locator('.hold').click();
      await page.locator('.sub.is-solid').waitFor();
      return;
    }
    const pulse = page.locator('.berth img.sonar-lit');
    await litUp(page, '.berth img');
    await checkLanding(page, before);
    await pulse.waitFor({ state: 'detached' });
    await checkLanding(page, before);
    // The crab joins the log where a reader at the dock can see it, and answers a tap of its own.
    assert(await page.locator('.contact-log .met').last().evaluate(el => {
      const box = el.getBoundingClientRect();
      return el.textContent === 'Crab' && box.top >= document.querySelector('.helm').offsetHeight && box.bottom <= innerHeight;
    }), 'The crab is missing from the log on screen');
    // The sub greets animals in view about now, and a tap within 300 ms of any ping is ignored.
    await page.waitForTimeout(800);
    await forgetLights(page);
    const crab = await page.locator('.crab').boundingBox();
    await page.mouse.click(crab.x + crab.width / 2, crab.y + crab.height / 2);
    await litUp(page, '.berth img');
    await pulse.waitFor({ state: 'detached' });
    await page.locator('.hold').click();
    assert.equal(await page.locator('.hold .word').textContent(), 'Resume');
    assert(await page.locator('.ping').isDisabled());
    if (sky === 'night') assert.equal(await page.locator('.lit.a').evaluate(el => getComputedStyle(el).animationPlayState), 'paused');
    await page.keyboard.press('p');
    assert.equal(await page.locator('.sub').evaluate(el => el.getAnimations().length), 0);
    await page.locator('.hold').click();
    assert(await page.locator('.ping').isEnabled());
    await scrollFromEnd(page, 4);
    assert.equal(await page.locator('.sub.landed').count(), 1, 'Small bounce re-armed the landing');
    assert.deepEqual(await page.evaluate(() => window.impacts), ['berth', 'crab']);
    await scrollFromEnd(page, 180);
    await scrollFromEnd(page, 0);
    assert.deepEqual(await page.evaluate(() => window.impacts), ['berth', 'crab', 'berth', 'crab']);
  } finally {
    await page.close();
    assert.deepEqual(errors, []);
  }
}

const tests = [
  [320, 568, 'day'], [390, 844, 'night', 'toolbar'], [360, 672, 'day', 'toolbar'], [402, 874, 'night'], [414, 896, 'dawn', 'depart'],
  [768, 1024, 'dusk'], [900, 700, 'day'], [1440, 900, 'night'], [390, 844, 'day', 'fallback'],
  [390, 844, 'day', 'reduce'], [390, 844, 'dusk', 'no-js'],
];
let failed = 0;

async function checkEngine(engine) {
  const browser = await engine.launch(), queue = [...tests];
  // Three pages at a time: more would slow the animations the checks wait for.
  await Promise.all([1, 2, 3].map(async () => {
    for (let test; test = queue.shift();) {
      const name = [engine.name(), ...test].join(' ');
      try {
        await checkPage(browser, ...test);
        console.log('ok  ', name);
      } catch (err) {
        failed++;
        console.error('FAIL', name + '\n' + err.message);
      }
    }
  }));
  await browser.close();
}

await Promise.all([webkit, chromium].map(checkEngine));
server.stop(true);
console.log(`${tests.length * 2 - failed} of ${tests.length * 2} pages passed`);
process.exit(failed ? 1 : 0);
