const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');
const { PDFParse } = require('living-book-pdf');
const { getData } = require('living-book-pdf/worker');

PDFParse.setWorker(getData());

async function pdfText(download, filename) {
  assert.equal(download.suggestedFilename(), filename);
  const bytes = await fs.readFile(await download.path());
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  const parser = new PDFParse({ data: new Uint8Array(bytes) });
  try {
    const output = await parser.getText();
    return { pages: output.total, content: output.text.replace(/\s+/g, ' ') };
  } finally {
    await parser.destroy();
  }
}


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
    page.on('request', req => network.push({ url: req.url(), method: req.method(), body: req.postData() }));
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
    await page.getByLabel('Work outcome', { exact: true }).fill('Reduce onboarding time <fast> & steadily');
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
    assert.deepEqual(network, [], 'editing and copying make no requests');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download HTML' }).click(),
    ]);
    assert.equal(download.suggestedFilename(), 'synergi-90-day-work-plan.html');
    const personalReport = await fs.readFile(await download.path(), 'utf8');
    assert.match(personalReport, /Year-end work outcome[\s\S]*Seven-business-day onboarding[\s\S]*Reduce onboarding time/);
    assert.match(personalReport, /&lt;fast&gt; &amp; steadily/);
    assert.doesNotMatch(personalReport, /Private family evidence|Private follow-up|Private authority|Sample · Maya/);
    assert.ok(network.every(({ url, method, body }) => {
      const requested = new URL(url);
      return requested.origin === new URL(origin).origin && !requested.search && method === 'GET' && body === null &&
        (requested.pathname.startsWith('/living-book-assets/') || requested.pathname === '/styles/living-book-brand.css');
    }), 'the report only fetches public brand assets');
    const [personalPdf] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download PDF' }).click(),
    ]);
    const personalPdfText = await pdfText(personalPdf, 'synergi-90-day-work-plan.pdf');
    assert.match(personalPdfText.content, /Seven-business-day onboarding.*Reduce onboarding time <fast> & steadily/);
    assert.doesNotMatch(personalPdfText.content, /Private family evidence|Private follow-up|Private authority|SAMPLE/);
    assert.ok(network.every(({ method, body }) => method === 'GET' && body === null));
    const savedDraft = await page.evaluate(() => localStorage.getItem('synergi-year-ahead:v1'));
    await page.getByRole('button', { name: 'Try Maya’s example' }).click();
    assert.ok(await page.getByRole('button', { name: 'Clear this draft' }).isHidden());
    assert.equal(await page.getByLabel('Leadership role').inputValue(), 'executive');
    await continueButton.click();
    await page.getByText(/Maya’s role · Executive or owner/).waitFor();
    assert.match(await page.getByLabel('At work', { exact: true }).inputValue(), /Revenue grew 14%/);
    assert.ok(await page.getByLabel('At work', { exact: true }).evaluate(input => input.readOnly));
    for (const [name, inputId, expected] of [
      ['Understand', 'patterns', /sign-off/],
      ['Judge', 'evidence', /Twelve of the 20/],
      ['Evaluate', 'options', /without adding fixed cost/],
      ['Decide', 'yaAnnualOutcome', /seven business days/],
      ['Act', 'priority-0-owner', /Operations lead/],
    ]) {
      await continueButton.click();
      assert.match(await page.locator('.ya-step-tag').textContent(), new RegExp(name + '$'));
      assert.match(await page.locator('#' + inputId).inputValue(), expected);
    }
    await page.getByRole('button', { name: 'View sample plan' }).click();
    const [samplePdf] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download PDF' }).click(),
    ]);
    const samplePdfText = await pdfText(samplePdf, 'synergi-maya-90-day-work-plan.pdf');
    assert.equal(samplePdfText.pages, 1);
    assert.match(samplePdfText.content, /SAMPLE.*YEAR-END WORK OUTCOME.*seven business days.*Pilot delegated approvals/);
    assert.doesNotMatch(samplePdfText.content, /Tuesday and Thursday|buy-in|Private family evidence/);
    if (process.env.YEAR_AHEAD_SAMPLE_PDF_PATH) await samplePdf.saveAs(process.env.YEAR_AHEAD_SAMPLE_PDF_PATH);
    const [pdfTab] = await Promise.all([
      page.waitForEvent('popup'),
      page.getByRole('button', { name: 'Open PDF in browser' }).click(),
    ]);
    await page.getByText('PDF opened in a new tab.', { exact: true }).waitFor();
    await pdfTab.waitForURL(url => url.protocol === 'blob:');
    await pdfTab.close();
    const [sample] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download HTML' }).click(),
    ]);
    assert.equal(sample.suggestedFilename(), 'synergi-maya-90-day-work-plan.html');
    const sampleReport = await fs.readFile(await sample.path(), 'utf8');
    assert.match(sampleReport, /Sample · Maya’s bookkeeping firm/);
    assert.match(sampleReport, /Year-end work outcome[\s\S]*seven business days[\s\S]*Pilot delegated approvals/);
    assert.doesNotMatch(sampleReport, /Tuesday and Thursday|buy-in|Private family evidence/);
    assert.equal(await page.evaluate(() => localStorage.getItem('synergi-year-ahead:v1')), savedDraft);
    await page.getByRole('button', { name: 'Return to my workbook' }).click();
    assert.equal(await page.locator('pre.ya-preview').textContent(), preview);
    assert.equal(await page.evaluate(() => localStorage.getItem('synergi-year-ahead:v1')), savedDraft);

    const reportPage = await context.newPage();
    try {
      await context.setOffline(true);
      const reportRequests = [];
      reportPage.on('request', request => reportRequests.push(request.url()));
      await reportPage.setContent(sampleReport);
      await reportPage.getByRole('heading', { name: '90-day work plan', exact: true }).waitFor();
      assert.ok(await reportPage.getByRole('img', { name: 'Synergi AI' }).evaluate(img => img.complete && img.naturalWidth > 0));
      assert.equal(await reportPage.evaluate(async () => (await document.fonts.load('700 30pt Prompt')).length), 1);
      assert.deepEqual(reportRequests, [], 'the downloaded report loads all assets offline');
      if (process.env.YEAR_AHEAD_SAMPLE_PATH) await sample.saveAs(process.env.YEAR_AHEAD_SAMPLE_PATH);
    } finally {
      await reportPage.close();
      await context.setOffline(false);
    }

    await page.getByRole('button', { name: 'Try Maya’s example' }).click();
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
