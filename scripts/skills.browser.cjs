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
    if (!signedIn) errors.push('Unexpected signed-out request to ' + pathname);
    return route.fulfill({ json: {} });
  });

  await page.goto('https://example.test/skills');
  await page.waitForSelector('#figures');
  assert.equal(await page.isVisible('#mainApp'), false);
  assert.equal(await page.textContent('#skill_entries'), '142');
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.click('#login');
  await page.waitForSelector('#mainApp');
  for (const name of ['skills', 'matches', 'suggestions', 'sources', 'dashboard']) {
    await page.click(`[data-section="${name}"]`);
    await page.waitForSelector('#section-' + name);
  }
  await page.click('.sidebar-footer button:last-child');
  await page.waitForSelector('#syncModal.active');
  await page.evaluate(() => closeSyncModal());
  await page.click('#logout');
  await page.waitForSelector('#figures');
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (const width of [1280, 390]) await checkPage(browser, width);
  } finally {
    await browser.close();
  }
})();
