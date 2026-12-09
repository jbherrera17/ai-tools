import { htmlEscape as e, sessionMarkdown } from './report.js';

/** Optional personal-workspace export. Tokens remain in encrypted HttpOnly cookies. */
export async function openNotionExport(book, state, download) {
  const dialog = document.getElementById('lb-notion-dialog');
  const base = '/api/living-book-notion?action=';
  const fallback = `<details class="lb-notion-import"><summary>Import a Markdown file instead</summary><ol><li>Download the Markdown file.</li><li>In Notion, choose <strong>Import → Text & Markdown</strong>.</li><li>Select the file and move the imported page where you want to keep it.</li></ol><button type="button" class="btn btn-secondary" data-notion="download">Download Markdown</button></details>`;
  function draw(content) {
    dialog.innerHTML = `<button type="button" class="lb-close btn btn-secondary" aria-label="Close Notion export" data-notion="close">×</button><p class="text-eyebrow">KEEP YOUR LEARNING CLOSE</p><h2 class="text-h2" id="lb-notion-title">Take your plan to Notion</h2><div id="lb-notion-content">${content}</div>${fallback}`;
    dialog.querySelector('[data-notion="close"]').onclick = () => dialog.close();
    dialog.querySelector('[data-notion="download"]').onclick = download;
  }
  async function request(action, init = {}) {
    const response = await fetch(base + action, { ...init, cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not reach Notion.');
    return data;
  }
  draw('<p role="status">Checking your Notion connection…</p>');
  if (!dialog.open) dialog.showModal();
  let connection;
  try { connection = await request('status'); } catch { connection = { available: false }; }
  if (!dialog.open) return;
  if (!connection.available) {
    draw('<p>Your document is ready for Notion. Direct workspace connection is not available yet; use Markdown import below to save it today.</p>');
    dialog.querySelector('details').open = true;
    return;
  }
  if (!connection.connected) {
    draw('<p>Connect your own workspace, then choose a destination page. The document will include both teaching voices, the questions, and your personal responses.</p><p class="text-body-sm">Connecting does not upload your document. You will review the destination and choose Send to Notion before anything is saved.</p><button type="button" class="btn btn-primary" data-notion="connect">Connect my Notion</button><p role="status" id="lb-notion-status"></p>');
    dialog.querySelector('[data-notion="connect"]').onclick = async event => {
      event.currentTarget.disabled = true;
      try { const result = await request('connect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnTo: location.pathname + (new URLSearchParams(location.search).get('session') ? '?session=' + encodeURIComponent(book.session.id) : '') }) }); location.assign(result.url); }
      catch (error) { dialog.querySelector('#lb-notion-status').textContent = error.message; event.currentTarget.disabled = false; }
    };
    return;
  }
  draw(`<p>Connected to <strong>${e(connection.workspace)}</strong>.</p><label class="label" for="lb-notion-search">Find a page shared with this connection</label><div class="lb-notion-search"><input class="input" id="lb-notion-search" maxlength="100" placeholder="Page name (optional)"><button type="button" class="btn btn-secondary" data-notion="search">Find pages</button></div><label class="label" for="lb-notion-parent">Save as a new page inside</label><select class="select" id="lb-notion-parent"><option value="">Loading available pages…</option></select><p class="text-caption">Only pages you shared during Notion authorization are listed. Search by name if you cannot see your destination.</p><p>Your finished document and personal responses will be sent to the page you select. Notion controls its sharing and access.</p><button type="button" class="btn btn-primary" data-notion="send" disabled>Send to Notion</button><p role="status" id="lb-notion-status"></p><button type="button" class="lb-source-link" data-notion="disconnect">Disconnect this browser</button>`);
  const status = dialog.querySelector('#lb-notion-status');
  const parent = dialog.querySelector('#lb-notion-parent');
  const send = dialog.querySelector('[data-notion="send"]');
  const headers = { 'x-living-book-csrf': connection.csrf };
  async function loadPages() {
    send.disabled = true;
    parent.innerHTML = '<option value="">Choose a destination page</option>';
    status.textContent = 'Finding your pages…';
    try {
      const query = dialog.querySelector('#lb-notion-search').value;
      const result = await request('pages&q=' + encodeURIComponent(query), { headers });
      for (const page of result.pages) { const option = document.createElement('option'); option.value = page.id; option.textContent = page.title; parent.append(option); }
      status.textContent = !result.pages.length ? 'No matching pages. Share a page with the connection in Notion, or search for another name.' : result.hasMore ? 'Showing the 100 most recent matches. Search by name to narrow the list.' : 'Choose where you want to keep this document.';
    } catch (error) { status.textContent = error.message; }
  }
  parent.onchange = () => { send.disabled = !parent.value; };
  dialog.querySelector('[data-notion="search"]').onclick = loadPages;
  dialog.querySelector('[data-notion="disconnect"]').onclick = async () => {
    try { await request('disconnect', { method: 'DELETE', headers }); await openNotionExport(book, state, download); }
    catch (error) { status.textContent = error.message; }
  };
  send.onclick = async () => {
    send.disabled = true;
    status.textContent = 'Creating your Notion page…';
    try {
      const result = await request('export', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ parentPageId: parent.value, title: `${book.title} · ${book.session.title} · My plan`, markdown: sessionMarkdown(book, state) }) });
      const url = new URL(result.url);
      if (url.protocol !== 'https:' || !/(^|\.)(notion\.so|notion\.site)$/.test(url.hostname)) throw new Error('The page was created. Check your Notion workspace for the result.');
      draw(`<p role="status">${result.complete ? 'Your learning document is saved in Notion.' : 'The page was created, but some content could not be uploaded. Keep the Markdown file for the complete document.'}</p><a class="btn btn-primary" href="${e(url.href)}" target="_blank" rel="noopener noreferrer">Open my Notion page</a>`);
    } catch (error) {
      status.textContent = error.message + ' Your local work is safe. Check your Notion workspace before trying again to avoid creating a duplicate.';
      send.disabled = false;
    }
  };
  await loadPages();
}
