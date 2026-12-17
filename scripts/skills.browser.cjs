// Run from the repository root with node scripts/skills.browser.cjs.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function checkPage(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  let signedIn = false;
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const request = route.request();
    const { host, pathname } = new URL(request.url());
    if (host !== 'example.test') return route.abort();
    if (pathname === '/skills') return route.fulfill({ path: 'public/skills.html', contentType: 'text/html' });
    if (pathname === '/styles/site-nav.css') return route.fulfill({ path: 'public/styles/site-nav.css', contentType: 'text/css' });
    if (pathname === '/styles/base.css') return route.fulfill({ path: 'public/styles/base.css', contentType: 'text/css' });
    if (pathname === '/api/digest-auth') {
      signedIn = request.method() === 'POST';
      if (signedIn) assert.equal(request.postDataJSON().returnTo, '/skills');
      else assert.equal(request.method(), 'DELETE');
      return route.fulfill({ json: { url: 'https://example.test/skills' } });
    }
    if (pathname === '/api/skills/session') {
      return route.fulfill({ json: { expiresAt: signedIn ? Math.floor(Date.now() / 1000) + 900 : null } });
    }
    if (pathname === '/api/skills/summary') {
      return route.fulfill({ json: { skill_entries: 142, departments: 8, context_entries: 21 } });
    }
    if (request.method() !== 'GET') errors.push('Unexpected write to ' + pathname);
    if (!signedIn) errors.push('Unexpected signed-out request to ' + pathname);
    if (pathname === '/api/skills/matches') {
      const status = new URL(request.url()).searchParams.get('status');
      const matches = ['approved', 'rejected', 'rejected']
        .filter(value => !status || value === status)
        .map((review_status, id) => ({ id, review_status, match_type: 'similar' }));
      return route.fulfill({ json: { matches } });
    }
    return route.fulfill({ json: {} });
  });

  await page.goto('https://example.test/skills');
  await page.waitForSelector('#figures');
  assert.equal(await page.isVisible('#mainApp'), false);
  assert.equal(await page.textContent('#skill_entries'), '142');
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const demo = page.getByRole('link', { name: 'Schedule an i360 demo' });
  assert.equal(await demo.getAttribute('href'), 'https://calendly.com/jb-synergi/30min');
  assert(await demo.isVisible());
  const owner = page.getByRole('button', { name: 'Owner sign in with Google' });
  const bounds = await owner.boundingBox();
  assert(bounds.y < 56 && bounds.x > width / 2 && bounds.x + bounds.width <= width);
  await owner.click();
  await page.waitForSelector('#mainApp');
  assert(await page.locator('#login').isHidden());
  assert(await page.locator('#demo').isHidden());
  for (const name of ['skills', 'matches', 'suggestions', 'sources', 'dashboard']) {
    await page.click(`[data-section="${name}"]`);
    await page.waitForSelector('#section-' + name);
    if (name === 'matches') {
      for (const [label, count] of [['Pending', 0], ['Rejected', 2], ['Approved', 1], ['All', 3]]) {
        await page.locator('.status-tab', { hasText: label }).click();
        await page.locator('.status-tab.active', { hasText: label }).waitFor();
        assert.equal(await page.locator('.match-card').count(), count);
        assert.deepEqual(await page.locator('#matchTabs .count').allTextContents(), ['3', '0', '1', '2']);
      }
    }
  }
  await page.click('.sidebar-footer button:last-child');
  await page.waitForSelector('#syncModal.active');
  const choose = (content, name = 'registry.json') => page.setInputFiles('#fileInput', {
    name, mimeType: 'application/json', buffer: Buffer.from(content),
  });
  const valid = JSON.stringify({ skills: [{ name: 'Example' }], sources: [{ name: 'Test' }] });
  const sync = page.locator('#syncBtn');
  const status = page.locator('#syncStatus');
  assert(await sync.isDisabled());
  await choose(valid);
  await page.waitForSelector('#syncBtn:enabled');
  assert.match(await status.innerText(), /registry.json loaded/);
  await choose('{');
  await status.getByText('Invalid JSON file').waitFor();
  assert(await sync.isDisabled());
  await choose('{}');
  await status.getByText(/non-empty skills/).waitFor();
  assert(await sync.isDisabled());

  // Finish an older read after a replacement has failed.
  await page.evaluate(() => {
    const read = File.prototype.text;
    File.prototype.text = function () {
      if (this.name !== 'slow.json') return read.call(this);
      return new Promise(resolve => { window.finishRead = () => read.call(this).then(resolve); });
    };
  });
  await choose(valid, 'slow.json');
  await choose('{');
  await status.getByText('Invalid JSON file').waitFor();
  await page.evaluate(() => window.finishRead());
  assert(await sync.isDisabled());
  assert.equal(await status.innerText(), 'Invalid JSON file');
  await choose(valid);
  await page.waitForSelector('#syncBtn:enabled');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.click('.sidebar-footer button:last-child');
  assert(await sync.isDisabled());
  assert.equal(await status.textContent(), '');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.click('#logout');
  await page.waitForSelector('#figures');
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const width of [1280, 768, 661, 390, 320]) await checkPage(browser, width);
  } finally {
    await browser.close();
  }
})();
