import assert from 'node:assert/strict';
import { chromium, webkit, devices } from 'playwright';

const server = Bun.serve({
  hostname: '127.0.0.1', port: 0,
  fetch(req) {
    const { pathname } = new URL(req.url);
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
  const { gap, top, height } = await page.evaluate(() => {
    const pad = document.querySelector('.berth img').getBoundingClientRect();
    const hull = document.querySelector('.sub').getBoundingClientRect();
    // The deck is 124 pixels below the top of the 400px-wide sprite.
    return { gap: pad.top + pad.width * 124 / 400 - hull.bottom, top: pad.top, height: document.documentElement.scrollHeight };
  });
  assert(Math.abs(gap) < 2, `Hull missed the deck by ${gap}px`);
  if (before) {
    // The impact animation can still be settling by a fraction of a CSS pixel.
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
    for (const el of document.querySelectorAll('.feat, .strip li, .strip a, .sounder')) {
      if (el.scrollWidth > el.clientWidth + 1) issues.push('clipped ' + el.textContent.trim());
    }
    if (rect('.brand').right > rect('.sounder').left || rect('.sounder').right > rect('nav').left ||
        rect('nav').right > innerWidth) issues.push('header overlap');
    for (const el of document.querySelectorAll('.brand, nav a, .proof a, .strip a, .actions a, .controls button')) {
      if (!el.getClientRects().length) continue;
      const box = el.getBoundingClientRect();
      if (box.width < 44 || box.height < 44) issues.push('small target ' + el.textContent);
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

async function checkPage(browser, width, height, sky, mode = '') {
  const page = await browser.newPage({
    ...(width < 768 ? devices['iPhone 13'] : {}), viewport: { width, height },
    reducedMotion: mode === 'reduce' ? 'reduce' : 'no-preference', javaScriptEnabled: mode !== 'no-js',
  });
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.setDefaultTimeout(8000);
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
          ? css.replace(/([\d.]+)svh\b/g, (_, n) => Number(n) * 7.6 + 'px')
          : css.replace(/@supports\s*\(animation-timeline:\s*view\(\)\)/g, '@supports (unknown: test)');
        assert.notEqual(body, css);
        await route.fulfill({ response, body });
      });
    }
    await page.goto(new URL('/?sky=' + sky, server.url).href);
    if (mode === 'no-js') {
      // With scripting off, WebKit does not run page animation-frame callbacks.
      await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
      await page.waitForTimeout(250);
      const meter = page.locator('.sounder');
      if (await meter.isVisible()) assert.equal(await meter.evaluate(el => getComputedStyle(el).getPropertyValue('--depth').trim()), '3800');
      return;
    }
    await page.evaluate(() => document.fonts.ready);
    const meter = page.locator('.sounder b');
    assert.equal(await meter.innerText(), '0 m');
    await page.waitForFunction(sky => (document.documentElement.dataset.sky || 'dusk') === sky, sky);
    await page.locator('.traveler').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
    for (const hash of ['#work', '#contact']) {
      const box = await page.locator(`.surface-intro .actions a[href="${hash}"]`).boundingBox();
      assert(box.y + box.height <= height, 'Opening action below the fold');
    }
    if (mode === 'toolbar') {
      await page.locator('.proof a[href="#agents"]').click();
      await page.waitForFunction(() => {
        const start = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
        return Math.abs(document.querySelector('#agents').getBoundingClientRect().top - start) < 2;
      });
      assert.equal(await page.locator('nav [aria-current]').getAttribute('href'), '#work');
    }
    await scrollFromEnd(page, 4);
    assert.match(await meter.innerText(), /^3,79\d m$/);
    assert.equal(await page.locator('.sub.landed').count(), 0);
    await scrollFromEnd(page, 0);
    assert.equal(await meter.innerText(), '3,800 m');
    await checkLayout(page);
    if (mode === 'reduce') {
      assert(await page.locator('.berth').evaluate(el => {
        const sub = getComputedStyle(el, '::before');
        return sub.backgroundImage.includes('sub.webp') && Math.abs(parseFloat(sub.top) + parseFloat(sub.height) - el.offsetWidth * .31) < 2;
      }), 'Missing static sub on deck');
      assert(await page.locator('.sub').evaluate(el => el.getBoundingClientRect().bottom < 0));
      return;
    }
    const before = await checkLanding(page);
    if (mode === 'depart') {
      await scrollFromEnd(page, 500);
      // Wait through the original 350ms impact and 450ms sonar delays.
      await page.waitForTimeout(1100);
      assert.equal(await page.locator('.sonar-lit').count(), 0);
      assert.equal(await page.locator('.contact .button').evaluate(el => el.getAnimations().length), 0);
      return;
    }
    const pulse = page.locator('.berth img.sonar-lit');
    await pulse.waitFor();
    await checkLanding(page, before);
    await pulse.waitFor({ state: 'detached' });
    await checkLanding(page, before);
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
  } finally {
    await page.close();
    assert.deepEqual(errors, []);
  }
}

try {
  for (const engine of [webkit, chromium]) {
    const browser = await engine.launch();
    try {
      for (const test of [
        [320, 568, 'day'], [390, 844, 'night', 'toolbar'], [402, 874, 'night'], [414, 896, 'dawn', 'depart'],
        [768, 1024, 'dusk'], [1440, 900, 'night'], [390, 844, 'day', 'fallback'],
        [390, 844, 'day', 'reduce'], [390, 844, 'dusk', 'no-js'],
      ]) {
        console.log(engine.name(), ...test);
        await checkPage(browser, ...test);
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  server.stop(true);
}
