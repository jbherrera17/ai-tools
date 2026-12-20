import { bookSummary } from "./book-summary.js";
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
    throw Object.assign(new Error(data.error || "Studio is unavailable."), { code: data.code });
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
          `<button class="studio-book" data-book="${e(b.id)}" data-slug="${e(b.slug)}" aria-current="${selected?.book.id === b.id}">${e(b.title)}<small>${publicationLabel(b, b.job)}</small></button>`,
      )
      .join("") || "<p>No books yet.</p>";
  document
    .querySelectorAll("[data-book]")
    .forEach((b) => (b.onclick = () => guard(() => open(b.dataset.book))));
}
$("studio-ai").onclick = async () => {
  try {
    const {openSettings}=await import("./ai-settings.js");
    openSettings(api,$,selected?.book.slug);
  } catch {status("AI settings could not load. Refresh Studio and retry.");}
};
$("studio-help").onclick = () => $("build-guide").showModal();
$("studio-pause").onclick = () => {
  if (!busy || paused) return;
  paused = true;
  $("studio-pause").hidden = true;
  activity("Pausing after the current session finishes…");
};
function setBusy(value) {
  document.querySelectorAll("button,input,textarea,select").forEach((b) => {
    if (b.id === "studio-help" || b.closest("#build-guide")) return;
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
    $("studio-activity").hidden = true;
    $("studio-pause").hidden = true;
  }
}
async function open(id) {
  if (
    (outlineDirty || draftDirty) &&
    !confirm("Discard unsaved editor changes?")
  )
    return;
  activity("Opening your book…");
  selected = await api(null, { id });
  outlineDirty = false;
  draftDirty = false;
  render();
  await list();
  status(
    publicationLabel(selected.book, selected.job),
  );
}
async function refresh() {
  selected = await api(null, { id: selected.book.id });
  outlineDirty = false;
  draftDirty = false;
  render();
  await list();
}
// Use the same structured sections for the readable view and Markdown file.
// Treat model text as literal content in both formats.
function outlineMarkdown(sections) {
  const literal = value => value.replace(/\s+/g, " ").replace(/[!"#$%&'()*+,./:;<=>?@[\\\]^_`{|}~-]/g, "\\$&");
  return "# Chapter outline\n\n" + sections.map((s, i) =>
    `## ${i + 1}. ${literal(s.title)}\n\n**PDF pages ${s.startPage}–${s.endPage}**\n\n${literal(s.summary)}\n`
  ).join("\n");
}
function outlineView(job, source, draft) {
  const rows = job.outline.sections;
  const approved = job.outline_reviewed;
  const complete = job.stage === "ready";
  return `<details ${complete ? "" : "open"}><summary>1. Review chapter outline · ${rows.length} ${rows.length === 1 ? "session" : "sessions"}</summary>
    <p>Each entry becomes one session. Long chapters may be split into parts of up to 40 PDF pages. Check the page numbers against the PDF.</p>
    <button id="studio-markdown" class="btn btn-secondary">Download Markdown</button>
    <div id="studio-outline">${rows.map((s,i) => {
      const built = draft?.sessions.some(session => session.id === s.id);
      return `<article class="outline-entry">
        <h3>${i+1}. ${e(s.title)}</h3>
        <strong>PDF pages ${s.startPage}–${s.endPage}${built ? " · Already built" : ""}</strong>
        <p>${e(s.summary)}</p>
        ${built ? "" : `<details><summary>Edit section ${i+1}</summary>
          <label>Section title<input name="title" required maxlength="150" value="${e(s.title)}"></label>
          <div class="studio-actions">${["startPage","endPage"].map((key,n) => `<label>${n ? "Last" : "First"} PDF page<input name="${key}" type="number" required min="1" max="${source.pageCount}" value="${s[key]}"></label>`).join("")}</div>
          <label>Summary<textarea name="summary" required maxlength="1000">${e(s.summary)}</textarea></label>
          <label class="studio-check"><input type="checkbox" name="omit">Exclude this section from the build</label>
        </details>`}
      </article>`;
    }).join("")}</div>
    <details id="outline-advanced"><summary>Advanced outline editor</summary>
      <p>Use this editor to add or reorder sections. Existing sessions stay in the draft even if removed from the outline. Reusing a session ID keeps its saved content.</p>
      <label>Chapter outline JSON<textarea class="studio-json" id="outline-data">${e(JSON.stringify(job.outline,null,2))}</textarea></label>
    </details>
    <p id="outline-state">${approved ? "Outline approved." : "Approve the full outline once before building."}</p>
    <button id="studio-outline-save" class="btn btn-primary" ${approved ? "hidden" : ""}>Approve outline</button>
    </details>
    <div id="studio-build-options" ${!approved || complete ? "hidden" : ""}>
      <p>Build one session to review it first, or build all remaining sessions in order. Keep this tab open. Each session saves automatically.</p>
      <button id="studio-run" class="btn btn-secondary">${job.stage === "failed" ? "Retry this session" : "Build next session"}</button>
      <button id="studio-build-all" class="btn btn-primary">${job.stage === "failed" ? "Retry and build remaining sessions" : "Build remaining sessions"}</button>

    </div>`;
}
function readOutline(job) {
  if ($("studio-outline").hidden) {
    try { return JSON.parse($("outline-data").value); }
    catch { throw new Error("Check the JSON in the advanced outline editor."); }
  }
  const sections = [];
  $("studio-outline").querySelectorAll("article").forEach((row,i) => {
    const section = {...job.outline.sections[i]};
    if (row.querySelector("[name=omit]")?.checked) return;
    for (const field of row.querySelectorAll("input:not([type=checkbox]),textarea")) {
      if (!field.checkValidity() || !field.value.trim())
        throw new Error(`Check the title, summary and PDF pages in section ${i+1}.`);
      section[field.name] = field.type === "number" ? field.valueAsNumber : field.value.trim();
    }
    sections.push(section);
  });
  if (!sections.length) throw new Error("Include at least one section.");
  return {sections};
}
function activity(message) {
  status(message);
  $("activity-message").textContent = message;
  $("studio-activity").hidden = false;
}
function publicationLabel(book, job) {
  const visibility = book.published_revision_id ? "Published · " : "Private · ";
  if (job?.stage === "failed") return visibility + "Draft needs attention";
  if (job?.stage === "ready") return visibility + "Draft ready for review";
  return visibility + "Draft incomplete";
}
function progressView(book, job) {
  const rows = job.outline?.sections || [];
  const saved = new Set(book.draft?.sessions.map(s => s.id));
  const count = rows.filter(row => saved.has(row.id)).length;
  const failed = job.stage === "failed";
  const current = rows[job.cursor];
  const error = failed ? `<div class="studio-failure" role="alert">
    <strong>${current ? `Session ${job.cursor+1} · ${e(current.title)}` : "Build stopped"}</strong>
    <p>${e(job.error)}</p>
    ${current ? `<p>Saved sessions are safe. Check PDF pages ${current.startPage}–${current.endPage}, then retry this session or resume the batch.</p>` : ""}
    </div>` : "";
  if (!rows.length) return error;
  return `<section class="build-tracker" aria-label="Session progress">
    <strong>${count} of ${rows.length} sessions saved</strong>
    <progress value="${count}" max="${rows.length}" aria-label="Sessions saved"></progress>
    ${error}
    <ol>${rows.map((row, i) => {
      const label = saved.has(row.id) ? "Saved" : !job.outline_reviewed ? "Awaiting approval"
        : i !== job.cursor ? "Pending" : failed ? "Needs attention" : "Up next";
      return `<li><span>${i+1}. ${e(row.title)}</span><b id="session-status-${i}">${label}</b></li>`;
    }).join("")}</ol>
  </section>`;
}
async function buildStep() {
  const {book, job} = selected;
  const section = job.outline?.sections[job.cursor];
  const retries = 2;
  for (let attempt = 0; ; attempt++) {
    if (section) {
      const label = attempt ? `Checking quotations again · retry ${attempt} of ${retries}` : "Building";
      $("session-status-" + job.cursor).textContent = label;
      activity(attempt ? `Session ${job.cursor+1} of ${job.outline.sections.length} · ${label} · ${section.title}` : sessionMessage(job));
    }
    try {
      return await api("run", {id: book.id, expectedSection: section?.id});
    } catch (error) {
      const mismatch = error.code === "quotation_mismatch" && section;
      if (mismatch && attempt < retries && !paused) continue;
      await refresh().catch(() => {});
      if (mismatch && paused) throw new Error("Paused after a quotation mismatch. Retry when ready.");
      if (mismatch) throw new Error(`${section.title} still needs review after two retries. Saved sessions are safe.`);
      throw error;
    }
  }
}
function sessionMessage(job) {
  const rows = job.outline.sections;
  return `Building session ${job.cursor+1} of ${rows.length} · ${rows[job.cursor].title}…`;
}
async function prepareCover(file) {
  if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024)
    throw new Error("Choose a JPEG, PNG or WebP image up to 10 MB.");
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw new Error("This image could not be read. Try a different file.");
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    for (const size of [960, 720, 512, 360]) {
      const scale = Math.min(1, size / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const jpeg = canvas.toDataURL("image/jpeg", .84);
      if (jpeg.startsWith("data:image/jpeg;base64,") && jpeg.length <= 160000) return jpeg;
    }
    throw new Error("Try a smaller cover image.");
  } finally { image.close(); }
}
function render() {
  const { book, source, job, revisions } = selected;
  const draft = book.draft,
    sections = draft?.sessions || [];
  $("studio-editor").innerHTML =
    `<p class="text-eyebrow">${publicationLabel(book,job)} · VERSION ${book.draft_version}</p><h2>${e(book.title)}</h2><p>${e(book.author)} · ${e(book.year)} · <code>/living-book/${e(book.slug)}</code></p><p class="studio-progress">Source: ${e(source.filename)} · ${source.pageCount ? source.pageCount + " PDF pages extracted" : "Upload awaiting extraction"}</p><p>${book.published_revision_id ? "Readers can see the published edition. Draft changes are private." : "Only you can see this draft. It is not in the public library."}</p>${progressView(book,job)}<div class="studio-actions">${!job.outline ? `<button id="studio-run" class="btn btn-primary">${source.pageCount ? "Generate outline" : "Extract PDF"}</button>` : ""}${source.pageCount ? '<button id="studio-source" class="btn btn-secondary">Open private source PDF</button>' : '<label>Resume upload<input id="studio-retry" type="file" accept="application/pdf,.pdf"></label>'}</div><p>Generation sends source text to your selected AI provider. Check the outline before building. Every quotation must match its cited PDF page before publication.</p>${job.outline ? outlineView(job, source, draft) : ""}${draft ? `<details open><summary>2. Edit reading experience</summary>
      <h2>Book landing page</h2>
      <label>Book summary<textarea id="book-summary" maxlength="1500" placeholder="${e(bookSummary(draft))}">${e(draft.bookSummary)}</textarea></label>
      <p>Leave blank to use the suggested summary. Review it before publishing.</p>
      <div class="cover-edit">
        <img id="cover-preview" alt="Book cover preview" ${draft.coverImage ? `src="${e(draft.coverImage)}"` : "hidden"}>
        <label>Cover image<input id="book-cover" type="file" accept="image/png,image/jpeg,image/webp"></label>
        <button type="button" class="btn btn-secondary" id="edit-cover" ${draft.coverImage ? "" : "hidden"}>Edit cover</button>
        <button class="btn btn-secondary" id="remove-cover" ${draft.coverImage ? "" : "hidden"}>Remove cover</button>
      </div>
      <p>JPEG, PNG or WebP up to 10 MB. A portrait image works best. Save the draft to keep changes.</p>
      <h2>Guided sessions</h2><label>Session<select id="studio-session">${sections.map((s, i) => `<option value="${i}">${e(s.number)} · ${e(s.title)}</option>`).join("")}</select></label><div id="studio-session-editor"></div><details><summary>Full book document · advanced editor</summary><p>Includes introduction, preface paragraphs, all sessions, and optional branding: accent (six-digit hex), siteTitle, tagline. Keep source quotations exact. Saving validates the document structure; publishing also checks source pages.</p><textarea id="studio-document" class="studio-json" aria-label="Book document JSON">${e(JSON.stringify({...draft, coverImage: undefined, bookSummary: undefined}, null, 2))}</textarea></details><button id="studio-save" class="btn btn-primary">Save draft</button><button id="studio-preview" class="btn btn-secondary">Preview saved draft ↗</button></details><section><h2>3. Publish a reviewed edition</h2>${job.stage !== "ready" ? '<p class="studio-failure">Complete the build before publishing. You can preview saved sessions now.</p>' : `<p>Publishing creates an immutable edition for the library and the book’s own website. Your source PDF and work in progress remain private.</p><label class="studio-check"><input id="studio-review" type="checkbox">I reviewed the complete book experience, source quotations, and teaching notes.</label><label class="studio-check"><input id="studio-rights" type="checkbox">I have the rights to publish this text, its quotations and any cover image.</label><button id="studio-publish" class="btn btn-primary">Publish edition</button>`}${book.published_revision_id ? `<button id="studio-unpublish" class="btn btn-secondary">Unpublish edition</button><p><a href="/living-book/${e(book.slug)}" target="_blank" rel="noopener">Library edition ↗</a> · <a href="/living-book/sites/${e(book.slug)}" target="_blank" rel="noopener">Book website ↗</a></p>` : ""}</section>` : ""}${revisions.length ? `<details><summary>Edition history</summary><p>Restore an edition into the private draft, then review and publish it as a new edition.</p>${revisions.map((r) => `<p>Edition ${r.version} · ${e(new Date(r.created_at).toLocaleString())} <button data-restore="${e(r.id)}" class="btn btn-secondary">Restore into draft</button></p>`).join("")}</details>` : ""}`;
  const bind = (id, fn) => {
    if ($(id)) $(id).onclick = () => guard(fn);
  };
  bind("studio-run", async () => {
    if (outlineDirty || draftDirty)
      throw new Error("Save your edits before building.");
    paused = false;
    if (!job.outline) activity(!source.pageCount ? "Extracting PDF pages…" : "Generating chapter outline… Keep this tab open.");
    $("studio-run").textContent = !source.pageCount ? "Extracting…" : !job.outline ? "Generating outline…" : "Building session…";
    try {
      const r = await buildStep();
      await refresh();
      status(r.message || "Build step saved.");
    } finally {
      if (selected.job === job) $("studio-run").textContent = !source.pageCount ? "Extract PDF" : !job.outline ? "Generate outline" : "Build next session";
    }
  });
  bind("studio-outline-save", async () => {
    if (draftDirty) throw new Error("Save the draft before approving the outline.");
    activity("Saving the approved outline…");
    await api("outline", {
      id: book.id,
      outline: readOutline(job),
    });
    await refresh();
    status("Outline reviewed and saved. You can build sessions now.");
  });
  if ($("studio-outline")) {
    const changed = advanced => {
      $("studio-outline").inert = advanced;
      $("studio-outline").hidden = advanced;
      $("outline-advanced").hidden = !advanced;
      if ($("studio-session")) $("studio-session").closest("details").inert = true;
      outlineDirty = true;
      $("studio-outline-save").hidden = false;
      $("studio-build-options").hidden = true;
      $("outline-state").textContent = "Changes pending. Approve the revised outline to continue.";
    };
    $("outline-data").oninput = () => changed(true);
    $("studio-outline").oninput = event => {
      changed(false);
      const row = event.target.closest("article");
      const fields = key => row.querySelector("[name=" + key + "]").value;
      const index = Array.from(row.parentElement.children).indexOf(row);
      row.querySelector("h3").textContent = (index+1) + ". " + fields("title");
      row.querySelector("p").textContent = fields("summary");
      row.querySelector("strong").textContent = row.querySelector("[name=omit]").checked
        ? "Excluded" : "PDF pages " + fields("startPage") + "–" + fields("endPage");
    };
  }
  bind("studio-markdown", () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([outlineMarkdown(readOutline(job).sections)], {type:"text/markdown;charset=utf-8"}));
    link.download = book.slug + "-outline.md";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
  bind("studio-build-all", async () => {
    if (!job.outline_reviewed || outlineDirty || draftDirty)
      throw new Error("Save the reviewed outline and draft before building.");
    paused = false;
    $("studio-pause").hidden = false;
    while (!paused) {
      const r = await buildStep();
      await refresh();
      if (r.stage === "ready" || selected.job.stage === "ready") { paused = false; break; }
    }
    status(
      paused
        ? "Paused. Completed steps are saved."
        : "All sessions built. Review each session before publishing.",
    );
  });
  bind("studio-source", async () => {
    activity("Preparing your private PDF link…");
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
        activity("Preparing the PDF upload…");
        const r = await api("upload", { id: book.id });
        if (file.size !== r.bytes)
          throw new Error(
            "Choose the original PDF with the matching file size.",
          );
        activity("Uploading your PDF…");
        await upload(r.upload, file);
        status("Private PDF uploaded. Extract it to continue.");
      });
  if (draft) {
    let coverImage = draft.coverImage;
    const changeCover = image => {
      coverImage = image;
      const preview = $("cover-preview");
      if (image) preview.src = image;
      else preview.removeAttribute("src");
      preview.hidden = $("edit-cover").hidden = $("remove-cover").hidden = !image;
      $("book-cover").value = "";
      draftDirty = true;
      status("Cover updated. Save the draft to keep your changes.");
    };
    $("book-summary").oninput = () => (draftDirty = true);
    $("book-cover").onchange = () => guard(async () => {
      const file = $("book-cover").files[0];
      if (!file) return;
      activity("Preparing your cover image…");
      try { changeCover(await prepareCover(file)); }
      finally { $("book-cover").value = ""; }
    });
    $("edit-cover").onclick = () => guard(async () => {
      const { editCover } = await import("./cover-editor.js");
      await editCover(coverImage, async blob => {
        changeCover(await prepareCover(blob));
        $("book-cover").dispatchEvent(new Event("input", { bubbles: true }));
      });
    });
    $("remove-cover").onclick = () => {
      changeCover(undefined);
      $("book-cover").dispatchEvent(new Event("input", { bubbles: true }));
    };
    $("studio-session").closest("details").addEventListener("input", event => {
      if (event.target === $("studio-session")) return;
      if ($("studio-outline")) {
        $("studio-outline").inert = true;
        $("outline-advanced").inert = true;
        $("studio-markdown").hidden = true;
        $("outline-state").textContent = "Save the draft before editing the outline.";
      }
    });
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
      document.coverImage = coverImage;
      document.bookSummary = $("book-summary").value.trim() || undefined;
      document.session = document.sessions[0];
      document.principles = document.sessions.map((s) => s.title);
      activity("Saving your private draft…");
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
      activity("Publishing your edition…");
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
      activity("Removing the edition from the library…");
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
          activity("Restoring this edition to your draft…");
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
    activity("Creating your private draft…");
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
    activity("Uploading your PDF…");
    await upload(r.upload, file);
    await open(r.id);
    status("PDF uploaded privately. Extract it to begin.");
  });
};
$("studio-signout").onclick = () =>
  guard(async () => {
    activity("Signing out…");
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
  activity("Opening Publisher Studio…");
  await list();
  status("Workspace ready. Select a book or add your source PDF.");
});
