import test from 'node:test';
import assert from 'node:assert/strict';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import handler from '../api/decision-brief.js';
import { approvedArticle, buildDecisionBrief, decideFromEvidence, extractDecisionEvidence, type ArticleEvidence } from '../api/lib/digest/decision-brief.js';

const launch = 'https://openai.com/index/example-retirement';
const condition = 'The Example API model will be retired on January 31, and our migration guide identifies the replacement version.';
const paragraphs = [
  condition,
  'This retirement notice affects only applications that call the older model version. Teams should review their own production configurations before making changes. The publisher will continue to offer the other versions described in the release notes.',
  'The migration guide has separate steps for testing a replacement in a staging environment. It also describes how to compare outputs and what happens to applications that have not been migrated by the deadline. Plans that never used this older version do not need to migrate.',
];
const body = `<html><main><article><h1>Example API model retirement announced</h1>${paragraphs.map(p => '<p>'+p+'</p>').join('')}</article></main></html>`;

function article(kind: ArticleEvidence['kind'], title: string, statement: string): ArticleEvidence {
  return { title, source: 'Fixture publisher', kind, statements: [statement] };
}

test('only fetches recognized HTTPS article hosts and strips URL parameters', () => {
  assert.equal(approvedArticle(launch + '?utm_source=example&return=elsewhere#footer')?.url.href, launch);
  assert.ok(approvedArticle('https://developers.openai.com/api/docs/changelog'));
  for (const url of ['http://openai.com/index/a', 'https://user@openai.com/index/a', 'https://openai.com:8080/index/a',
    'https://invalid.example/story', 'https://openai.com/', 'https://openai.com/news/rss.xml', 'https://techmeme.com/261202/p9']) {
    assert.equal(approvedArticle(url), undefined);
  }
});

test('publisher redirects stay on that publisher and unreadable material never reaches a model', async () => {
  let loads = 0;
  let modelCalls = 0;
  const result = await buildDecisionBrief(launch, {
    fetcher: async () => {
      loads++;
      return new Response(null, { status: 302, headers: { Location: 'https://different.example/article' } });
    },
    modelId: 'test/model',
    generate: async () => { modelCalls++; return undefined; },
  });
  assert.deepEqual(result, { status: 'insufficient', reason: 'unreadable' });
  assert.equal(loads, 1);
  assert.equal(modelCalls, 0);
});

test('reads article paragraphs but not paywalled or feed-sized text', () => {
  const visible = extractDecisionEvidence(body.replace('</article>', '<aside><p>This unrelated text must be excluded entirely.</p></aside></article>'), 'Vendor', 'official');
  assert.ok(visible?.statements.includes(condition));
  assert.ok(!visible?.statements.some(s => s.includes('unrelated')));
  assert.equal(extractDecisionEvidence(body.replace('<main>', '<script type="application/ld+json">{"isAccessibleForFree":"false"}</script><main>'), 'Vendor', 'official'), undefined);
  assert.equal(extractDecisionEvidence('<article><h1>Announcement</h1><p>Short teaser.</p></article>', 'Vendor', 'official'), undefined);
});

test('rule-based brief separates concrete decisions from news without decision evidence', () => {
  assert.equal(decideFromEvidence(article('official','API model retirement',condition))?.verdict, 'act');
  assert.equal(decideFromEvidence(article('official','New model release','The Example model is now available in the public preview.'))?.verdict, 'test');
  assert.equal(decideFromEvidence(article('official','Introducing the Example API','Today we are announcing the Example API, with access coming soon.'))?.verdict, 'watch');
  assert.equal(decideFromEvidence(article('evaluation','Comparing new models','We evaluated both models on a representative benchmark with fixed settings.'))?.verdict, 'test');
  assert.equal(decideFromEvidence(article('news','Draft AI rule','The agency published a draft rule for public consultation.'))?.verdict, 'watch');
  assert.equal(decideFromEvidence(article('official','Maintaining your plan','No changes are required for existing accounts.'))?.verdict, 'no-action');
  assert.equal(decideFromEvidence(article('official','OpenAI Model Deprecations','As we launch safer and more capable models, we regularly retire older models.')), undefined);
  assert.equal(decideFromEvidence(article('news','A model may retire','Analysts say the model may be retired next year.')), undefined);
  assert.equal(decideFromEvidence(article('news','A research team grew','The company added staff to work on new tools.')), undefined);
});

test('ready brief carries a source excerpt and instructions, without needing model credentials', async () => {
  const fetcher = async () => new Response(body);
  const fallback = await buildDecisionBrief(launch, { fetcher, modelId: 'test/model', generate: async () => { throw new Error('Unavailable'); } });
  assert.equal(fallback.status, 'ready');
  if (fallback.status !== 'ready') return;
  assert.equal(fallback.method, 'rules');
  assert.equal(fallback.sourceKind, 'official');
  assert.equal(fallback.evidence, condition);
  assert.equal(fallback.decision.verdict, 'act');
  assert.match(fallback.decision.nextStep, /live configs.+test/);

  const supplied = await buildDecisionBrief(launch, { fetcher, modelId: 'test/model',
    generate: async () => ({ ...fallback.decision, evidenceIndex: 1000 }) });
  assert.equal(supplied.status === 'ready' && supplied.method, 'rules');
});

test('API accepts only a single article URL and does not fetch an unrecognized source', async () => {
  for (const [req, status] of [
    [{ method: 'POST', query: { article: launch } }, 405],
    [{ method: 'GET', query: { article: [launch, launch] } }, 400],
    [{ method: 'GET', query: { article: 'https://invalid.example/article' } }, 200],
  ] as const) {
    let actualStatus: number | undefined;
    let output: unknown;
    const response = { setHeader() { return this; }, status(code: number) { actualStatus = code; return this; },
      json(payload: unknown) { output = payload; } };
    await handler(req as unknown as VercelRequest, response as unknown as VercelResponse);
    assert.equal(actualStatus, status);
    if (status === 200) assert.deepEqual(output, { status: 'insufficient', reason: 'unknown-source' });
  }
});
