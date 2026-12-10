const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');

(async () => {
  const origin = process.env.YEAR_AHEAD_ORIGIN || 'http://localhost:3000';
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  });
  try {
    const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'], colorScheme: 'light' });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.origin === new URL(origin).origin ? route.continue() : route.abort();
    });
    await page.goto(origin);
    await page.getByRole('link', { name: /Synergi Year Ahead/ }).click();
    await page.waitForURL('**/year-ahead');
    const network = [];
    page.on('request', req => network.push(req.url()));
    await page.getByRole('heading', { name: 'What role are you planning from?' }).waitFor();
    assert.ok(await page.locator('.ya-kicker img').evaluate(img => img.complete && img.naturalWidth > 0));
    const steps = page.getByRole('navigation', { name: 'Review and planning steps' });
    const continueButton = page.getByRole('button', { name: 'Continue', exact: true });
    await page.getByLabel('Leadership role').selectOption('manager');
    await continueButton.click();
    await page.getByText(/What changed in your team’s delivery/).waitFor();
    await steps.getByRole('button', { name: 'Role & scope' }).click();
    await page.getByLabel('Leadership role').selectOption('executive');
    await page.getByLabel(/What can you decide directly/).fill('Private authority: approve staffing');
    await continueButton.click();
    await page.getByRole('heading', { name: 'What actually happened?' }).waitFor();
    await page.getByText(/Which company results/).waitFor();
    await page.getByLabel('At work', { exact: true }).fill('Private work evidence');
    await page.getByLabel('Outside work').fill('Private family evidence');
    assert.equal(await steps.getByRole('button').allTextContents().then(x => x.join('|')), 'Role & scope|Experience|Understand|Judge|Evaluate|Decide|Act|Plan preview');
    for (const heading of ['What pattern do you see?', 'Does your explanation hold up?', 'What is worth choosing?', 'What will you commit to?']) {
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      await page.getByRole('heading', { name: heading, exact: true }).waitFor();
    }
    await page.getByText('Revisit your decision authority · private').click();
    await page.getByText('Private authority: approve staffing').waitFor();
    await page.getByLabel('Personal year-end outcome').fill('Private annual goal: protect evenings');
    await page.getByLabel('Year-end work outcome').fill('Seven-business-day onboarding');
    await continueButton.click();
    await page.getByRole('heading', { name: 'Build your first 90 days' }).waitFor();
    await page.getByText('Seven-business-day onboarding', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Edit year-end outcome' }).click();
    assert.ok(await page.getByLabel('Year-end work outcome').evaluate(el => el === document.activeElement));
    await continueButton.click();
    assert.equal(await page.getByLabel('Work outcome', { exact: true }).inputValue(), '');
    await page.getByLabel('Plan start date').fill('2027-01-01');
    assert.equal(await page.getByLabel('90-day review date').inputValue(), '2027-04-01');
    await page.getByLabel('Work outcome', { exact: true }).fill('Reduce onboarding time');
    await page.getByLabel('Sign of progress').fill('Under two days');
    await page.getByLabel('First action').fill('Map handoffs');
    await page.getByLabel('Owner', { exact: true }).fill('Ops lead');
    await page.getByLabel('If–then plan').fill('If blocked, test with one client.');
    await page.getByRole('button', { name: 'Add a work priority' }).click();
    await page.getByRole('button', { name: 'Add a work priority' }).click();
    assert.equal(await page.getByRole('button', { name: 'Add a work priority' }).count(), 0);
    await page.getByRole('button', { name: 'Remove priority 3' }).click();
    await page.getByRole('button', { name: 'Preview work plan' }).click();
    await page.getByLabel('Private check-in notes').fill('Private follow-up');
    const preview = await page.locator('pre.ya-preview').textContent();
    assert.match(preview, /Year-end work outcome: Seven-business-day onboarding[\s\S]*Reduce onboarding time/);
    assert.doesNotMatch(preview, /Private|Executive or owner/);
    await page.getByRole('button', { name: 'Copy work plan' }).click();
    await page.getByText('Work plan copied.', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), preview);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download work plan' }).click(),
    ]);
    assert.equal(await fs.readFile(await download.path(), 'utf8'), preview);
    assert.deepEqual(network, [], 'editing, copying and downloading should make no requests');

    await page.reload();
    assert.equal(await page.getByLabel('Private check-in notes').inputValue(), 'Private follow-up');
    assert.equal(await page.locator('pre.ya-preview').textContent(), preview);
    await steps.getByRole('button', { name: 'Experience' }).click();
    assert.equal(await page.getByLabel('Outside work').inputValue(), 'Private family evidence');
    await page.getByRole('button', { name: 'Toggle theme' }).click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
    await page.setViewportSize({ width: 375, height: 812 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Clear this draft' }).click();
    assert.equal(await page.getByLabel('Leadership role').inputValue(), '');
    assert.equal(await page.evaluate(() => localStorage.getItem('synergi-year-ahead:v1')), null);
    await page.reload();
    assert.equal(await page.getByLabel('Leadership role').inputValue(), '');
    await continueButton.click();
    assert.equal(await page.getByLabel('Outside work').inputValue(), '');
    assert.deepEqual(errors, []);
    console.log('Year Ahead browser flow passed.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
