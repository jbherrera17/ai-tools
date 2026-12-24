import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
    const page = await browser.newPage({viewport:{width:390,height:850}});
    const actions = [];
    const profile = {name:'Example',topic:'accounting',industry:'finance',location:'Sacramento',market:'Unknown',audience:'owners'};
    const site = {brand:'example.com',pages:[{page:'https://example.com/',robots_allows:{},notes:[]}]};
    await page.route('**/*', async route => {
        const {origin,pathname} = new URL(route.request().url());
        if (origin !== 'https://test.local') return route.abort();
        if (pathname === '/api/aeo-visibility') {
            assert.equal(route.request().postDataJSON().topic, actions.length ? 'bookkeeping' : undefined);
            return route.fulfill({json:{ticket:{signature:'test'},sites:[site]}});
        }
        if (pathname === '/api/aeo-benchmark') {
            const data = route.request().postDataJSON();
            actions.push(data.action);
            if (data.action === 'profile') return route.fulfill({json:{profile}});
            assert.equal(data.profile.topic,'bookkeeping');
            assert.equal(data.profile.location,'Sacramento, California');
            assert.equal(data.profile.market,'Northern California');
            const report = {profile:data.profile,measured:15,score:50,plan:[{
                title:'Make the offer easy to find',reason:'No citation',where:'Homepage',instruction:'Add an example',draft:'Sample text',verify:'Check the page',question:7}],
                guidance:{services:[{offer:'Books',quote:'We manage books'}],comparisons:[{id:7,example:'Other provider',fit:'Buyer fit',contrast:'Service gap',placement:'Intro',draft:'Sample copy'}]},
                domains:[],answers:[{id:7,query:'Who provides bookkeeping?',category:'Discovery',answer:'Other provider',sources:[]}]};
            return route.fulfill({body:[{profile:data.profile},{report},{pdf:'JVBERg=='}]
                .map(v=>JSON.stringify(v)+'\n').join('')});
        }
        if (!/\.(html|mjs|css)$/.test(pathname)) return route.abort();
        return route.fulfill({body:await readFile('public'+pathname),
            contentType:pathname.endsWith('mjs')?'application/javascript':pathname.endsWith('css')?'text/css':'text/html'});
    });
    await page.goto('https://test.local/ai-search-visibility.html');
    await page.fill('#website','example.com');
    await page.click('#run-audit');
    await page.waitForSelector('#profile-fields');
    assert.deepEqual(actions,['profile']);
    assert.equal(await page.inputValue('[name=topic]'),'accounting');
    await page.fill('[name=topic]','changed');
    await page.click('#restore');
    assert.equal(await page.inputValue('[name=topic]'),'accounting');
    await page.fill('[name=topic]','bookkeeping');
    assert.equal(await page.inputValue('[name=market]'),'');
    await page.fill('[name=location]','Sacramento, California');
    assert.equal(await page.innerText('#example-question'),'Sample discovery question · Who specializes in bookkeeping?');
    await page.fill('[name=market]','Northern California');
    assert.match(await page.innerText('#example-question'), /bookkeeping in Northern California/);
    assert.deepEqual(actions,['profile']);
    await page.click('#run-search');
    await page.waitForSelector('#benchmark');
    assert.deepEqual(actions,['profile','search']);
    assert.match(await page.innerText('#profile'), /bookkeeping/);
    assert.match(await page.innerText('#profile'),/Business location · Sacramento, California/);
    assert.match(await page.innerText('#profile'),/Target market · Northern California/);
    assert.ok(await page.isEnabled('#pdf'));
    await page.click('.plan-step a');
    assert.match(await page.innerText('#question-7'),/Service gap/);
    assert.match(await page.innerText('#question-7'),/Sample copy/);
    await page.click('#edit');
    assert.equal(await page.inputValue('[name=market]'),'Northern California');
    await page.fill('#website','another.example');
    assert.ok(await page.isHidden('#review') && await page.isHidden('#benchmark'));
    console.log('Mobile profile review, restore, confirmation, report and site reset passed');
} finally {
    await browser.close();
}
