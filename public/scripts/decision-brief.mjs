const verdicts = new Map([
  ['act', 'Act'], ['test', 'Test'], ['watch', 'Watch'], ['no-action', 'No action'],
]);
const reasons = {
  unreadable: 'We couldn’t read enough of the publisher’s article to support a decision.',
  'unknown-source': 'We couldn’t verify this article from a supported publisher.',
  'no-decision': 'We could read the article, but didn’t find enough evidence for a useful recommendation.',
};

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function articleLink(raw) {
  try {
    const url = new URL(raw);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

function appendSourceLink(root, article) {
  const url = articleLink(article.link);
  if (!url) return;
  const link = el('a', 'Read original article', 'decision-source-link');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  root.append(link);
}

export function renderBrief(root, article, result) {
  root.replaceChildren(el('p', article.title, 'decision-article-title'));
  if (!result || result.status !== 'ready' || !verdicts.has(result.decision?.verdict)) {
    const reason = Object.hasOwn(reasons, result?.reason) ? reasons[result.reason] : 'The decision brief is unavailable right now. Try again or open the original article.';
    root.append(el('p', reason));
    appendSourceLink(root, article);
    return;
  }
  const { decision } = result;
  const verdict = el('p', verdicts.get(decision.verdict), 'decision-verdict');
  verdict.dataset.verdict = decision.verdict;
  const label = result.sourceKind === 'official' ? 'What the vendor says' :
    result.sourceKind === 'evaluation' ? 'What the evaluation says' : 'What the source says';
  const fields = el('dl', null, 'decision-fields');
  for (const [heading, value] of [
    ['Who this applies to', decision.appliesTo], ['Why it matters', decision.why],
    [label, '“' + result.evidence + '”'], ['What to do next', decision.nextStep],
    ['What’s uncertain', decision.caveat],
  ]) {
    fields.append(el('dt', heading), el('dd', value));
  }
  root.append(verdict, fields, el('p', result.source + ' · ' +
    (result.method === 'model' ? 'AI analysis of the article' : 'Guidance based on the article'), 'decision-byline'));
  appendSourceLink(root, article);
}

export function createDecisionBriefDialog(dialog, fetcher = (...args) => fetch(...args)) {
  const body = dialog.querySelector('[data-decision-body]');
  const requests = new Map();
  let active = 0;
  dialog.addEventListener('close', () => { active++; });

  async function request(url) {
    if (!requests.has(url)) {
      if (requests.size >= 40) requests.delete(requests.keys().next().value);
      const task = (async () => {
        const response = await fetcher('/api/decision-brief?article=' + encodeURIComponent(url));
        if (!response.ok) throw new Error('Brief request failed');
        const result = await response.json();
        if (result.reason === 'unreadable') requests.delete(url);
        return result;
      })().catch(error => { requests.delete(url); throw error; });
      requests.set(url, task);
    }
    return requests.get(url);
  }

  return async article => {
    const at = ++active;
    body.replaceChildren(el('p', article.title, 'decision-article-title'), el('p', 'Reading the source and looking for a practical next step…'));
    if (!dialog.open) dialog.showModal();
    try {
      const result = await request(article.link);
      if (active === at && dialog.open) renderBrief(body, article, result);
    } catch {
      if (active === at && dialog.open) renderBrief(body, article);
    }
  };
}
