// Run against a static public/ server; the repository catalog needs no API.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const catalog = require('../public/data/synergi-skills.json');
const base = process.env.SKILLS_BASE_URL || 'http://127.0.0.1:3001';

(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.BROWSER_EXECUTABLE || undefined,
        headless: true,
        args: ['--no-sandbox'],
    });
    try {
        const page = await browser.newPage();
        const errors = [];
        const apiCalls = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('https://www.test.i360system.app/**', route => route.abort());
        await page.route('**/api/skills/**', route => {
            apiCalls.push(route.request().url());
            const endpoint = new URL(route.request().url()).pathname;
            const data = endpoint.endsWith('/dependencies') ? { dependencies: [] }
                : endpoint.endsWith('/dependents') ? { dependents: [] }
                : { skills: [{ slug: 'registry-only', name: 'Registry only', department: 'biz', category: 'skill' }] };
            return route.fulfill({ json: data });
        });
        await page.goto(`${base}/skills.html`);
        await page.waitForFunction(count => document.querySelectorAll('#skillsTableBody .skill-row-clickable').length === count, catalog.count);
        assert.equal(catalog.count, catalog.skills.length);
        assert.deepEqual(await page.locator('#skillsTableBody tr').evaluateAll(rows => rows.map(row => row.dataset.slug)), catalog.skills.map(skill => skill.slug));
        assert.equal(apiCalls.length, 0);

        for (const dept of ['i360', 'hr']) {
            await page.selectOption('#filterDept', dept);
            assert.equal(await page.locator('#skillsTableBody .skill-row-clickable').count(), catalog.skills.filter(skill => skill.department === dept).length);
        }
        await page.selectOption('#filterDept', '');
        await page.fill('#skillSearch', 'mkt-content');
        assert.equal(await page.locator('#skillsTableBody .skill-row-clickable').count(), 1);
        await page.locator('#skillsTableBody tr').click();
        await page.locator('#skillDrawer.open').waitFor();
        assert.equal(await page.locator('#drawerDescription').textContent(), catalog.skills.find(skill => skill.slug === 'mkt-content').description);
        assert.equal(await page.locator('#drawerSource a').getAttribute('href'), catalog.skills.find(skill => skill.slug === 'mkt-content').upstream_url);
        assert.equal(apiCalls.length, 0);
        await page.keyboard.press('Escape');
        await page.fill('#skillSearch', 'no-skill-with-this-name');
        assert.match(await page.locator('#skillsTableBody').textContent(), /No skills match/);
        await page.fill('#skillSearch', '');

        await page.selectOption('#catalogSource', 'registry');
        await page.locator('tr[data-slug="registry-only"]').waitFor();
        await page.locator('tr[data-slug="registry-only"]').click();
        await page.waitForFunction(() => document.querySelector('#drawerDepsCount').textContent === '0');
        assert.equal(await page.locator('#drawerSource a').count(), 0);
        assert.equal(apiCalls.length, 3);
        await page.keyboard.press('Escape');
        await page.selectOption('#catalogSource', 'repository');
        await page.waitForFunction(count => document.querySelectorAll('#skillsTableBody .skill-row-clickable').length === count, catalog.count);
        await page.route('**/api/skills/sources', route => route.fulfill({ json: { sources: [{ source_key: 'core-synergi', name: 'Old Source', last_scanned_at: null }] } }));
        await page.locator('.nav-item[data-section="sources"]').click();
        await page.locator('#sourcesList a').waitFor();
        assert.match(await page.locator('#sourcesList').textContent(), /Synergi Skills Repository/);
        assert.match(await page.locator('#sourcesList').textContent(), /204/);
        assert.equal(await page.locator('#sourcesList a').getAttribute('href'), catalog.repository);
        assert.doesNotMatch(await page.locator('#sourcesList').textContent(), /Old Source/);
        let syncCalls = 0;
        await page.route('**/api/admin/skills/sync-repository', route => {
            syncCalls++;
            assert.equal(route.request().method(), 'POST');
            assert.equal(route.request().postData(), null);
            return route.fulfill({ json: { skills_synced: catalog.count, revision: catalog.revision } });
        });
        await page.locator('.sidebar-footer button').click();
        await page.waitForFunction(() => !document.querySelector('#syncBtn').disabled);
        assert.match(await page.locator('#syncPreview').textContent(), /204 skills/);
        assert.equal(await page.locator('#fileInput').count(), 0);
        await page.locator('#syncBtn').click();
        await page.waitForFunction(() => document.querySelector('#syncStatus').textContent.startsWith('Synced 204'));
        assert.equal(syncCalls, 1);
        await page.locator('#syncModal .btn-outline').click();
        await page.route('**/api/admin/skills/sync-repository', route => route.fulfill({ status: 500, json: { error: 'Database unavailable' } }));
        await page.locator('.sidebar-footer button').click();
        await page.waitForFunction(() => !document.querySelector('#syncBtn').disabled);
        await page.locator('#syncBtn').click();
        await page.waitForFunction(() => document.querySelector('#syncStatus').textContent === 'Database unavailable');
        assert.equal(await page.locator('#syncBtn').isEnabled(), true);
        await page.locator('#syncModal .btn-outline').click();
        await page.route('**/api/admin/skills/sync-repository', route => route.fulfill({ status: 401, json: { error: 'Unauthorized' } }));
        await page.locator('.sidebar-footer button').click();
        await page.waitForFunction(() => !document.querySelector('#syncBtn').disabled);
        await page.locator('#syncBtn').click();
        await page.locator('#authScreen').waitFor({state: 'visible'});
        await page.evaluate(() => { closeSyncModal(); showApp(); });
        await page.route('**/data/synergi-skills.json', route => route.fulfill({ status: 503, body: 'Unavailable' }));
        await page.evaluate(() => loadSkills());
        assert.match(await page.locator('#catalogStatus').textContent(), /Unable to load/);
        assert.equal(await page.locator('#skillsTableBody .skill-row-clickable').count(), 0);
        assert.deepEqual(errors, []);
        console.log(`Passed: ${catalog.count} skills, departments, search, details, registry switching, repository sync, authentication, source details, and catalog failure.`);
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
