import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  bookSchema,
  validatePublication,
  assertOutline,
  quoteMatches,
} from "../api/lib/living-book/types.js";
import { buildSession, extractPdf } from "../api/lib/living-book/build.js";
import studio from "../api/living-book-studio.js";
import library from "../api/living-book-library.js";
// Browser content is deliberately JavaScript; load through dynamic import without changing its module format.
const loadBook = async () =>
  (
    await import(
      "../public/scripts/living-book/books/think-and-grow-rich.js" as string
    )
  ).default;
const basePages = JSON.parse(
  readFileSync(
    "scripts/fixtures/think-and-grow-rich-desire-pages.json",
    "utf8",
  ),
);
const chapterPages = JSON.parse(
  readFileSync(
    "scripts/fixtures/think-and-grow-rich-principle-quotes.json",
    "utf8",
  ),
);
const pages = [
  ...Object.entries(basePages.pages).map(([page, text]) => ({
    page: Number(page),
    text: String(text),
  })),
  ...chapterPages,
];
test("all 13 sessions have valid source-checked publication documents", async () => {
  const book = await loadBook();
  const checked = validatePublication(book, pages);
  assert.equal(checked.sessions.length, 13);
  assert.equal(checked.version, 1);
  assert.equal(checked.preface?.complete, true);
  for (const session of checked.sessions) {
    assert.ok(
      session.steps
        .flatMap((s) => s.fields || [])
        .filter((f) => f.required && f.type !== "date")
        .every((f) => f.guidance.quote),
    );
  }
});
test("publication rejects invented quotations, invalid identifiers, duplicate IDs and inconsistent default sessions", async () => {
  const book = await loadBook();
  const invented = structuredClone(book);
  invented.sessions[1].source.document.passages[0].text =
    "This invented quotation does not exist.";
  assert.throws(() => validatePublication(invented, pages), /quotation/);
  const injected = structuredClone(book);
  injected.sessions[1].steps[1].fields[0].id = 'name" onclick="bad()';
  assert.equal(bookSchema.safeParse(injected).success, false);
  const duplicates = structuredClone(book);
  duplicates.sessions[2].id = duplicates.sessions[1].id;
  assert.throws(() => validatePublication(duplicates, pages), /unique/);
  const defaultMismatch = structuredClone(book);
  defaultMismatch.session = {
    ...defaultMismatch.session,
    title: "A different title",
  };
  assert.throws(
    () => validatePublication(defaultMismatch, pages),
    /default session/,
  );
});
test("outlines reject overlaps, duplicates, oversized ranges and out-of-document pages", () => {
  const section = {
    id: "chapter-one",
    title: "Chapter One",
    summary: "A source section",
    startPage: 3,
    endPage: 8,
  };
  assert.equal(assertOutline({ sections: [section] }, 20).sections.length, 1);
  for (const sections of [
    [section, { ...section, id: "chapter-two", startPage: 8, endPage: 12 }],
    [section, section],
    [{ ...section, endPage: 50 }],
    [{ ...section, endPage: 21 }],
  ])
    assert.throws(() => assertOutline({ sections }, 20));
  assert.equal(
    quoteMatches({ text: "Exact words.", pdfPage: 4 }, [
      { page: 4, text: "Exact\nwords." },
    ]),
    true,
  );
  assert.equal(
    quoteMatches({ text: "Exact words.", pdfPage: 3 }, [
      { page: 4, text: "Exact words." },
    ]),
    false,
  );
});
test("PDF ingestion rejects non-PDF and oversized input without invoking a model", async () => {
  await assert.rejects(extractPdf(Buffer.from("untrusted text")), /PDF/);
  await assert.rejects(extractPdf(Buffer.alloc(20 * 1024 * 1024 + 1)), /PDF/);
});
test("session builder rejects invented citations and ambiguous comprehension checks", () => {
  const plan = JSON.parse(
    readFileSync(
      "content/living-book/think-and-grow-rich-sessions.json",
      "utf8",
    ),
  )[0];
  const data = {
    title: plan.title,
    headline: plan.headline,
    summary: plan.summary,
    takeaway: plan.teachers[5],
    authorQuote: plan.quote,
    teacher: plan.summary,
    comprehension: {
      prompt: "Check",
      options: [
        { text: "A", correct: true, feedback: "Yes" },
        { text: "B", correct: false, feedback: "No" },
        { text: "C", correct: false, feedback: "No" },
      ],
    },
    questions: plan.questions.map((label: string, i: number) => ({
      label,
      hint: "Reflect",
      teacher: plan.teachers[i],
      quote: plan.quote,
    })),
  };
  const metadata = {
    slug: "test-book",
    title: "Test Book",
    author: "Test Author",
    year: "2026",
  };
  assert.equal(buildSession(data, plan, 1, metadata, pages).id, "faith");
  assert.throws(
    () =>
      buildSession(
        { ...data, authorQuote: { text: "Invented", pdfPage: 1 } },
        plan,
        1,
        metadata,
        pages,
      ),
    /match/,
  );
  data.comprehension.options[1].correct = true;
  assert.throws(
    () => buildSession(data, plan, 1, metadata, pages),
    /one correct/,
  );
});
function response() {
  return {
    code: 200,
    body: null,
    headers: {},
    setHeader(name: string, value: string) {
      (this.headers as any)[name] = value;
      return this;
    },
    status(code: number) {
      this.code = code;
      return this;
    },
    json(body: any) {
      this.body = body;
      return this;
    },
  };
}
test("Studio fails closed without configured owner authentication", async () => {
  const previous = process.env.DAILY_DIGEST_OWNER_AUTH_ID;
  delete process.env.DAILY_DIGEST_OWNER_AUTH_ID;
  try {
    const res = response();
    await studio({ method: "GET", headers: {}, query: {} } as any, res as any);
    assert.equal(res.code, 503);
    assert.ok(!(res.body as any).books);
  } finally {
    if (previous) process.env.DAILY_DIGEST_OWNER_AUTH_ID = previous;
  }
});

test("real text PDF extraction preserves page boundaries and produces a source fingerprint", async () => {
  const source = await extractPdf(
    readFileSync("scripts/fixtures/living-book-fictional-source.pdf"),
  );
  assert.equal(source.pages.length, 2);
  assert.deepEqual(
    source.pages.map((p) => p.page),
    [1, 2],
  );
  assert.match(
    source.pages[0].text,
    /Notice a question before choosing an answer/,
  );
  assert.match(source.pages[1].text, /A useful experiment has a clear action/);
  assert.equal(
    quoteMatches(
      {
        text: "A useful experiment has a clear action and a chance to learn.",
        pdfPage: 2,
      },
      source.pages,
    ),
    true,
  );
  assert.match(source.sha256, /^[a-f0-9]{64}$/);
});

test("owner API completes ingestion and publication while rejecting missing CSRF and unreviewed drafts", async () => {
  const previousEnv = { ...process.env },
    originalFetch = globalThis.fetch;
  const ownerId = "26491a5d-06c2-4c62-a1d3-d5051798e137",
    origin = "https://publisher.example",
    url = "https://studio.example";
  Object.assign(process.env, {
    DAILY_DIGEST_OWNER_AUTH_ID: ownerId,
    DAILY_DIGEST_OWNER_EMAIL: "owner@example.com",
    DAILY_DIGEST_APP_ORIGIN: origin,
    SUPABASE_URL: url,
    SUPABASE_PUBLISHABLE_KEY: "public-test-key",
    SUPABASE_SERVICE_ROLE_KEY: "server-test-key",
    GEMINI_API_KEY: "model-test-key",
    LIVING_BOOK_GENERATION_MODEL: "gemini-test-flash",
  });
  const token =
    "header." +
    Buffer.from(
      JSON.stringify({
        iss: url + "/auth/v1",
        sub: ownerId,
        aud: "authenticated",
        exp: Math.floor(Date.now() / 1000) + 3600,
        amr: [{ method: "oauth" }],
      }),
    ).toString("base64url") +
    ".signature";
  const tables: Record<string, any[]> = {
    living_book_books: [],
    living_book_sources: [],
    living_book_jobs: [],
    living_book_revisions: [],
  };
  let modelCalls = 0;
  const pdf = readFileSync("scripts/fixtures/living-book-fictional-source.pdf");
  globalThis.fetch = (async (input: any, init: any = {}) => {
    const requestUrl = new URL(typeof input === "string" ? input : input.url),
      headers = new Headers(init.headers),
      method = init.method || "GET",
      path = requestUrl.pathname;
    if (path === "/auth/v1/user")
      return Response.json({
        id: ownerId,
        email: "owner@example.com",
        email_confirmed_at: "2026-01-01",
        identities: [
          {
            provider: "google",
            identity_data: { email: "owner@example.com", email_verified: true },
          },
        ],
      });
    if (requestUrl.hostname === "generativelanguage.googleapis.com") {
      modelCalls++;
      const prompt = JSON.parse(init.body).contents[0].parts[0].text;
      const reference = prompt.match(/"(Q\d+)","[^"]*A useful experiment/)?.[1];
      const quote = {
        text: reference || "A made-up quotation.",
        pdfPage: 1,
      };
      const result = prompt.startsWith("Find the major")
        ? {
            sections: [
              {
                id: "experiment",
                title: "Experiment",
                startPage: 1,
                endPage: 2,
                summary: "An experiment.",
              },
            ],
          }
        : {
            title: "Experiment",
            headline: "Try a small experiment",
            summary: "Connect an idea to an observable action.",
            takeaway: "Record what happened.",
            authorQuote: quote,
            teacher: "Choose an action and reflect on what you observe.",
            comprehension: {
              prompt: "What helps an experiment?",
              options: [
                { text: "A clear action", correct: true, feedback: "Yes" },
                {
                  text: "A guarantee",
                  correct: false,
                  feedback: "No guarantee",
                },
                {
                  text: "No observations",
                  correct: false,
                  feedback: "Record what happened",
                },
              ],
            },
            questions: Array.from({ length: 6 }, (_, i) => ({
              label: "Question " + (i + 1),
              hint: "Reflect on this.",
              teacher: "Choose a specific example.",
              quote,
            })),
          };
      return Response.json({
        candidates: [
          {
            finishReason: "STOP",
            content: { parts: [{ text: JSON.stringify(result) }] },
          },
        ],
      });
    }
    if (path.includes("/storage/v1/object/upload/sign/"))
      return Response.json({
        url: "/object/upload/sign/living-book-sources/private.pdf?token=test-upload",
      });
    if (path.includes("/storage/v1/object/"))
      return new Response(new Uint8Array(pdf), {
        headers: { "Content-Type": "application/pdf" },
      });
    if (path === "/rest/v1/rpc/living_ai_control") {
      const data=JSON.parse(init.body);
      assert.equal(data.p_owner,ownerId);
      return Response.json(data.p_action==="reserve"?{id:crypto.randomUUID()}: {});
    }
    if (path === "/rest/v1/rpc/living_book_publish") {
      const data = JSON.parse(init.body),
        b = tables.living_book_books.find((b) => b.id === data.p_book);
      assert.equal(b.draft_version, data.p_expected);
      const revision = {
        id: crypto.randomUUID(),
        book_id: b.id,
        owner_id: ownerId,
        version: tables.living_book_revisions.length + 1,
        document: structuredClone(data.p_document),
        created_at: new Date().toISOString(),
      };
      revision.document.version = revision.version;
      tables.living_book_revisions.push(revision);
      b.published_revision_id = revision.id;
      return Response.json(revision.id);
    }
    if (path.startsWith("/rest/v1/")) {
      const table = path.slice("/rest/v1/".length),
        rows = tables[table];
      assert.ok(rows, "Unexpected database table " + table);
      const matches = (row: any) =>
        [...requestUrl.searchParams].every(([key, value]) =>
          value.startsWith("eq.")
            ? String(row[key]) === value.slice(3)
            : value === "is.null"
              ? row[key] == null
              : value === "not.is.null"
                ? row[key] != null
                : value.startsWith("in.(")
                  ? value.slice(4, -1).split(",").includes(String(row[key]))
                  : true,
        );
      let found = rows.filter(matches);
      if (method === "POST") {
        const body = JSON.parse(init.body);
        const row = {
          id: crypto.randomUUID(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          draft: null,
          draft_version: 0,
          published_revision_id: null,
          pages: null,
          page_count: null,
          sha256: null,
          stage: "uploaded",
          outline: null,
          outline_reviewed: false,
          cursor: 0,
          error: null,
          lease_token: null,
          lease_until: null,
          ...body,
        };
        rows.push(row);
        return new Response(null, { status: 201 });
      }
      if (method === "PATCH") {
        const body = JSON.parse(init.body);
        found.forEach((row) => Object.assign(row, body));
        if (!headers.get("prefer")?.includes("return=representation"))
          return new Response(null, { status: 204 });
      }
      const single =
        headers.get("accept") === "application/vnd.pgrst.object+json";
      return Response.json(single ? found[0] : found);
    }
    throw new Error("Unexpected external request " + requestUrl.origin + path);
  }) as typeof fetch;
  async function call(
    action?: string,
    body: any = {},
    headers: Record<string, string> = {},
  ) {
    const res = response();
    await studio(
      {
        method: action ? "POST" : "GET",
        query: !action && body.id ? { id: body.id } : {},
        headers: {
          cookie: "__Host-digest_session=" + token,
          origin,
          ...headers,
        },
        body: action ? { action, ...body } : undefined,
      } as any,
      res as any,
    );
    return res;
  }
  try {
    const initial = await call();
    assert.equal(initial.code, 200);
    const csrf = (initial.body as any).csrf;
    assert.equal((await call("create", {}, {})).code, 403);
    assert.equal(
      (
        await call(
          "create",
          {},
          { "x-living-book-csrf": csrf, origin: "https://attacker.invalid" },
        )
      ).code,
      403,
    );
    const post = (action: string, body: any) =>
      call(action, body, { "x-living-book-csrf": csrf });
    const created = await post("create", {
      book: {
        title: "Fictional Field Guide",
        author: "Example Author",
        year: "2026",
        slug: "fictional-field-guide",
        filename: "fixture.pdf",
        bytes: pdf.length,
      },
    });
    assert.equal(created.code, 200, JSON.stringify(created.body));
    const id = (created.body as any).id;
    assert.equal((await post("run", { id })).code, 200);
    assert.equal(modelCalls, 0);
    assert.equal((await post("run", { id })).code, 200);
    assert.equal(modelCalls, 1);
    assert.equal((await post("run", { id })).code, 400);
    assert.equal(
      modelCalls,
      1,
      "Unreviewed outline must not spend a generation request",
    );
    const outline = tables.living_book_jobs[0].outline;
    assert.equal((await post("outline", { id, outline })).code, 200);
    const failure = await post("run", { id });
    assert.equal(failure.code, 422);
    assert.equal((failure.body as any).code, "quotation_mismatch");
    assert.equal(tables.living_book_jobs[0].cursor, 0);
    assert.equal(tables.living_book_jobs[0].stage, "failed");
    assert.equal((await post("run", {id, expectedSection:"other"})).code, 400);
    const built = await post("run", { id, expectedSection:"experiment" });
    assert.equal(built.code, 200, JSON.stringify(built.body));
    assert.equal(modelCalls, 3);
    assert.equal(tables.living_book_jobs[0].stage, "ready");
    const book = tables.living_book_books[0];
    assert.equal(book.draft.sessions.length, 1);
    assert.match(book.draft.session.source.document.passages[0].text, /A useful experiment/);
    assert.equal(book.draft.session.source.document.passages[0].pdfPage, 2);
    assert.equal(book.draft.session.source.document.url, "");
    assert.equal(
      (await post("publish", { id, expectedVersion: book.draft_version })).code,
      400,
    );
    assert.equal(
      (
        await post("publish", {
          id,
          expectedVersion: 0,
          confirmReviewed: true,
          confirmRights: true,
        })
      ).code,
      400,
    );
    const published = await post("publish", {
      id,
      expectedVersion: book.draft_version,
      confirmReviewed: true,
      confirmRights: true,
    });
    assert.equal(published.code, 200, JSON.stringify(published.body));
    const publicRes = response();
    await library({ method: "GET", query: {} } as any, publicRes as any);
    assert.equal(publicRes.code, 200);
    assert.equal((publicRes.body as any).books.length, 1);
    assert.ok(!JSON.stringify(publicRes.body).includes("object_path"));
    assert.ok(!JSON.stringify(publicRes.body).includes("server-test-key"));
    assert.equal((await post("unpublish", { id })).code, 200);
    assert.equal(book.published_revision_id, null);
  } finally {
    globalThis.fetch = originalFetch;
    process.env = previousEnv;
  }
});
