const $ = (id) => document.getElementById(id);
const e = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
let csrf = "",
  selected = null,
  busy = false,
  paused = false,
  outlineDirty = false,
  draftDirty = false,
  sessionDirty = false,
  signingIn = false;
const status = (message) => ($("studio-status").textContent = message);
async function api(action, body = {}) {
  const response = await fetch(
    "/api/living-book-studio" +
      (action ? "" : body.id ? "?id=" + encodeURIComponent(body.id) : ""),
    {
      method: action ? "POST" : "GET",
      credentials: "same-origin",
      headers: action
        ? { "Content-Type": "application/json", "X-Living-Book-CSRF": csrf }
        : {},
      ...(action ? { body: JSON.stringify({ action, ...body }) } : {}),
    },
  );
  const data = await response
    .json()
    .catch(() => ({ error: "Studio could not read the server response." }));
  if (response.status === 401) {
    $("studio-auth").hidden = false;
    $("studio-workspace").hidden = true;
  }
  if (!response.ok) {
    if(response.status===401 && new URLSearchParams(location.search).get('error')==='signin')throw new Error('Google sign-in did not complete with an authorized owner account. Try again with the Google account configured for Studio.');
    throw new Error(data.error || "Studio is unavailable.");
  }
  if (data.csrf) csrf = data.csrf;
  return data;
}
async function list() {
  const data = await api();
  $("studio-auth").hidden = true;
  $("studio-workspace").hidden = false;
  $("studio-books").innerHTML =
    data.books
      .map(
        (b) =>
          `<button class="studio-book" data-book="${e(b.id)}" aria-current="${selected?.book.id === b.id}">${e(b.title)}<small>${b.published_revision_id ? "Published edition + private draft" : "Private draft"}</small></button>`,
      )
      .join("") || "<p>No books yet.</p>";
  document
    .querySelectorAll("[data-book]")
    .forEach((b) => (b.onclick = () => guard(() => open(b.dataset.book))));
}
function setBusy(value) {
  document.querySelectorAll("button,input,textarea,select").forEach((b) => {
    if (b.id === "studio-pause") { b.disabled = !value; return; }
    if (!b.closest("#studio-signin-form")) b.disabled = value;
  });
  $("studio-editor").setAttribute("aria-busy", String(value));
}
async function guard(fn) {
  if (busy) return;
  busy = true;
  setBusy(true);
  try {
    await fn();
  } catch (error) {
    status(error.message);
  } finally {
    busy = false;
    setBusy(false);
  }
}
async function open(id) {
  if (
    (outlineDirty || draftDirty) &&
    !confirm("Discard unsaved editor changes?")
  )
    return;
  selected = await api(null, { id });
  outlineDirty = false;
  draftDirty = false;
  render();
  await list();
  status(
    "Private draft opened. Public readers see only the last published edition.",
  );
}
async function refresh() {
  selected = await api(null, { id: selected.book.id });
  outlineDirty = false;
  draftDirty = false;
  render();
  await list();
}
function render() {
  const { book, source, job, revisions } = selected;
  const draft = book.draft,
    sections = draft?.sessions || [];
  $("studio-editor").innerHTML =
    `<p class="text-eyebrow">PRIVATE DRAFT · VERSION ${book.draft_version}</p><h2>${e(book.title)}</h2><p>${e(book.author)} · ${e(book.year)} · <code>/living-book/${e(book.slug)}</code></p><p class="studio-progress">Source: ${e(source.filename)} · ${source.pageCount ? source.pageCount + " PDF pages extracted" : "Upload awaiting extraction"}<br>Build: ${e(job.stage)} · ${job.cursor} / ${job.outline?.sections.length || 0} sessions processed${job.error ? "<br>" + e(job.error) : ""}</p><div class="studio-actions"><button id="studio-run" class="btn btn-primary">${job.stage === "ready" ? "Build complete · review draft" : !source.pageCount ? "Extract PDF" : !job.outline ? "Generate outline" : "Build next session"}</button>${source.pageCount ? '<button id="studio-source" class="btn btn-secondary">Open private source PDF</button>' : '<label>Resume upload<input id="studio-retry" type="file" accept="application/pdf,.pdf"></label>'}</div><p>Generation sends source text to Google Gemini. Check the outline before building. Every quotation must match its cited PDF page before publication.</p>${job.outline ? `<details open><summary>1. Review chapter outline</summary><p>Use PDF page numbers, not printed page numbers. Sections must not overlap and can cover up to 40 pages. Removing or reordering an outline does not remove existing sessions; edit the draft document before publishing.</p><textarea id="studio-outline" class="studio-json" aria-label="Chapter outline JSON">${e(JSON.stringify(job.outline, null, 2))}</textarea><button id="studio-outline-save" class="btn btn-secondary">Save reviewed outline</button><button id="studio-build-all" class="btn btn-primary">Build remaining sessions</button><button id="studio-pause" class="btn btn-secondary">Pause after current session</button></details>` : ""}${draft ? `<details open><summary>2. Edit reading experience</summary><label>Session<select id="studio-session">${sections.map((s, i) => `<option value="${i}">${e(s.number)} · ${e(s.title)}</option>`).join("")}</select></label><div id="studio-session-editor"></div><details><summary>Full book document · advanced editor</summary><p>Includes introduction, preface paragraphs, all sessions, and optional branding: accent (six-digit hex), siteTitle, tagline. Keep source quotations exact. Saving validates the document structure; publishing also checks source pages.</p><textarea id="studio-document" class="studio-json" aria-label="Book document JSON">${e(JSON.stringify(draft, null, 2))}</textarea></details><button id="studio-save" class="btn btn-primary">Save draft</button><button id="studio-preview" class="btn btn-secondary">Preview saved draft ↗</button></details><section><h2>3. Publish a reviewed edition</h2><p>Publishing creates an immutable edition for the library and the book’s own website. Your source PDF and work in progress remain private.</p><label class="studio-check"><input id="studio-review" type="checkbox">I reviewed the complete book experience, source quotations, and teaching notes.</label><label class="studio-check"><input id="studio-rights" type="checkbox">I have the rights to publish this text and its quotations.</label><button id="studio-publish" class="btn btn-primary">Publish edition</button>${book.published_revision_id ? `<button id="studio-unpublish" class="btn btn-secondary">Unpublish edition</button><p><a href="/living-book/${e(book.slug)}" target="_blank" rel="noopener">Library edition ↗</a> · <a href="/living-book/sites/${e(book.slug)}" target="_blank" rel="noopener">Book website ↗</a></p>` : ""}</section>` : ""}${revisions.length ? `<details><summary>Edition history</summary><p>Restore an edition into the private draft, then review and publish it as a new edition.</p>${revisions.map((r) => `<p>Edition ${r.version} · ${e(new Date(r.created_at).toLocaleString())} <button data-restore="${e(r.id)}" class="btn btn-secondary">Restore into draft</button></p>`).join("")}</details>` : ""}`;
  const bind = (id, fn) => {
    if ($(id)) $(id).onclick = () => guard(fn);
  };
  bind("studio-run", async () => {
    if (outlineDirty || draftDirty)
      throw new Error("Save your edits before building.");
    status("Processing one build step…");
    const r = await api("run", { id: book.id });
    await refresh();
    status(r.message || "Build step saved.");
  });
  bind("studio-outline-save", async () => {
    await api("outline", {
      id: book.id,
      outline: JSON.parse($("studio-outline").value),
    });
    await refresh();
    status("Outline reviewed and saved. You can build sessions now.");
  });
  if ($("studio-outline"))
    $("studio-outline").oninput = () => (outlineDirty = true);
  bind("studio-build-all", async () => {
    if (!job.outline_reviewed || outlineDirty || draftDirty)
      throw new Error("Save the reviewed outline and draft before building.");
    paused = false;
    while (!paused) {
      status("Building the next session. You can pause after it finishes.");
      const r = await api("run", { id: book.id });
      await refresh();
      if (r.stage === "ready") break;
    }
    status(
      paused
        ? "Paused. Completed steps are saved."
        : "All sessions built. Review each session before publishing.",
    );
  });
  if ($("studio-pause"))
    $("studio-pause").onclick = () => {
      if (!busy) return;
      paused = true;
      status("Pausing after the current build step.");
    };
  bind("studio-source", async () => {
    const r = await api("source", { id: book.id });
    const link = document.createElement("a");
    link.href = r.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Open private source PDF · link expires in five minutes";
    $("studio-status").replaceChildren(link);
  });
  if ($("studio-retry"))
    $("studio-retry").onchange = () =>
      guard(async () => {
        const file = $("studio-retry").files[0];
        const r = await api("upload", { id: book.id });
        if (file.size !== r.bytes)
          throw new Error(
            "Choose the original PDF with the matching file size.",
          );
        await upload(r.upload, file);
        status("Private PDF uploaded. Extract it to continue.");
      });
  if (draft) {
    $("studio-document").oninput = () => (draftDirty = true);
    $("studio-session").onchange = () => {
      if (sessionDirty) $("studio-session-apply").onclick();
      if (!sessionDirty) sessionEditor();
    };
    sessionEditor();
    bind("studio-save", async () => {
      if (sessionDirty) $("studio-session-apply").onclick();
      if (sessionDirty) throw new Error("Check session edits before saving.");
      const document = JSON.parse($("studio-document").value);
      document.session = document.sessions[0];
      document.principles = document.sessions.map((s) => s.title);
      await api("save", {
        id: book.id,
        expectedVersion: book.draft_version,
        document,
      });
      await refresh();
      status("Draft saved. Source checks run when you publish.");
    });
    bind("studio-preview", async () => {
      if (draftDirty)
        throw new Error(
          "Apply session edits and save the draft before previewing.",
        );
      window.open(
        `/living-book/${book.slug}?preview=${book.id}`,
        "_blank",
        "noopener",
      );
    });
    bind("studio-publish", async () => {
      if (draftDirty || outlineDirty)
        throw new Error("Save your edits before publishing.");
      const r = await api("publish", {
        id: book.id,
        expectedVersion: book.draft_version,
        confirmReviewed: $("studio-review").checked,
        confirmRights: $("studio-rights").checked,
      });
      await refresh();
      status("Published. Library: " + r.url + " · Book website: " + r.siteUrl);
    });
    bind("studio-unpublish", async () => {
      await api("unpublish", { id: book.id });
      await refresh();
      status(
        "Unpublished. The private draft and edition history are retained.",
      );
    });
  }
  if (busy) setBusy(true);
  document.querySelectorAll("[data-restore]").forEach(
    (b) =>
      (b.onclick = () =>
        guard(async () => {
          await api("restore", { id: book.id, revision: b.dataset.restore });
          await refresh();
          status(
            "Edition restored to the private draft. Review before publishing.",
          );
        })),
  );
}
function sessionEditor() {
  const index = Number($("studio-session").value),
    doc = JSON.parse($("studio-document").value),
    session = doc.sessions[index];
  const changed = new Set();
  sessionDirty = false;
  const fields = session.steps.flatMap((s) => s.fields || []);
  $("studio-session-editor").innerHTML =
    `<label>Session title<input data-session-property="title" value="${e(session.title)}"></label><label>Headline<input data-session-property="headline" value="${e(session.headline)}"></label><label>Introduction<textarea data-session-property="description">${e(session.description)}</textarea></label>${fields
      .filter((f) => f.guidance?.quote)
      .map(
        (f) =>
          `<details><summary>${e(f.label)}</summary><label>Question<input data-question-property="label" data-field="${e(f.id)}" value="${e(f.label)}"></label><label>Author’s words · exact quotation<textarea data-question-property="quote" data-field="${e(f.id)}">${e(f.guidance.quote.text)}</textarea></label><label>PDF page<input type="number" min="1" max="600" data-question-property="page" data-field="${e(f.id)}" value="${f.guidance.quote.pdfPage}"></label><label>Learning Expert · modern interpretation<textarea data-question-property="teacher" data-field="${e(f.id)}">${e(f.guidance.teacher)}</textarea></label></details>`,
      )
      .join(
        "",
      )}<button id="studio-session-apply" class="btn btn-secondary">Apply session edits to book</button>`;
  $("studio-session-editor")
    .querySelectorAll("input,textarea")
    .forEach(
      (el) =>
        (el.oninput = () => {
          changed.add(el);
          sessionDirty = true;
          draftDirty = true;
        }),
    );
  $("studio-session-apply").onclick = () => {
    try {
      const current = JSON.parse($("studio-document").value),
        next = structuredClone(current.sessions[index]);
      $("studio-session-editor")
        .querySelectorAll("[data-session-property]")
        .forEach((el) => {
          if (changed.has(el)) next[el.dataset.sessionProperty] = el.value;
        });
      const all = next.steps.flatMap((s) => s.fields || []);
      $("studio-session-editor")
        .querySelectorAll("[data-question-property]")
        .forEach((el) => {
          if (!changed.has(el)) return;
          const f = all.find((f) => f.id === el.dataset.field),
            prop = el.dataset.questionProperty;
          if (prop === "label") f.label = el.value;
          else if (prop === "teacher") f.guidance.teacher = el.value;
          else {
            const q = next.source.document.passages.find(
              (q) => q.id === f.guidance.quote.id,
            );
            if (prop === "quote") q.text = el.value;
            else q.pdfPage = Number(el.value);
            for (const g of [
              next.question.guidance,
              ...all.map((f) => f.guidance),
            ])
              if (g?.quote?.id === q.id) {
                g.quote = structuredClone(q);
                g.author = q.text;
              }
          }
        });
      current.sessions[index] = next;
      current.session = current.sessions[0];
      $("studio-document").value = JSON.stringify(current, null, 2);
      draftDirty = true;
      sessionDirty = false;
      changed.clear();
      status("Session edits applied. Save the draft to keep them.");
    } catch {
      status("Check the book document before applying session edits.");
    }
  };
}
async function upload(config, file) {
  if (file.size > 20 * 1024 * 1024)
    throw new Error("Choose a PDF of 20 MB or less.");
  const url = new URL(config.url);
  if (url.protocol !== "https:" || url.origin !== new URL(config.origin).origin)
    throw new Error("Invalid private upload destination.");
  const response = await fetch(url, {
    method: "PUT",
    headers: {
      "Content-Type": "application/pdf",
      apikey: config.publishableKey,
      "x-upsert": "false",
    },
    body: file,
  });
  if (!response.ok)
    throw new Error(
      "PDF upload failed. Select the draft to resume the upload.",
    );
}
$("studio-prototype").onchange = (event) => {
  const preset = {
    title: "Think and Grow Rich",
    author: "Napoleon Hill",
    year: "1937",
    slug: "think-and-grow-rich",
  };
  for (const [key, value] of Object.entries(preset)) {
    const input = $("studio-create").elements[key];
    input.readOnly = event.target.checked;
    if (event.target.checked) input.value = value;
  }
  $("studio-prototype-note").hidden = !event.target.checked;
};
$("studio-create").onsubmit = (event) => {
  event.preventDefault();
  const form = new FormData(event.target),
    file = form.get("pdf");
  guard(async () => {
    if (file.size > 20 * 1024 * 1024)
      throw new Error("Choose a PDF of 20 MB or less.");
    status("Creating a private draft and uploading the PDF…");
    const r = await api("create", {
      book: {
        title: form.get("title"),
        author: form.get("author"),
        year: form.get("year"),
        slug: form.get("slug"),
        filename: file.name,
        bytes: file.size,
        ...(form.get("prototype")
          ? { seed: (await import("./books/think-and-grow-rich.js")).default }
          : {}),
      },
    });
    await list();
    await upload(r.upload, file);
    await open(r.id);
    status("PDF uploaded privately. Extract it to begin.");
  });
};
$("studio-signout").onclick = () =>
  guard(async () => {
    await fetch("/api/digest-auth", { method: "DELETE" });
    selected = null;
    csrf = "";
    $("studio-workspace").hidden = true;
    $("studio-auth").hidden = false;
    status("Signed out.");
  });
$("studio-signin-form").addEventListener("submit", () => { signingIn = true; });
window.addEventListener("beforeunload", (event) => {
  if (draftDirty || outlineDirty || (busy && !signingIn)) {
    event.preventDefault();
    event.returnValue = "";
  }
});
guard(async () => {
  await list();
  status("Workspace ready. Select a book or add your source PDF.");
});
