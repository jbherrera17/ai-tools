import { context, router, studioAI } from "./lib/living-book/providers.js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  digestAuthConfig,
  readDigestCookie,
  DIGEST_SESSION_COOKIE,
  verifyDigestSession,
} from "./lib/digest/auth.js";
import {
  db,
  BUCKET,
  ownedBook,
  sourceFor,
  jobFor,
  claimJob,
  releaseJob,
  saveDraft,
} from "./lib/living-book/storage.js";
import {
  bookSchema,
  outlineSchema,
  slugSchema,
  MAX_PDF_BYTES,
  assertOutline,
  validatePublication,
  type StudioBook,
  type BookDocument,
} from "./lib/living-book/types.js";
import {
  extractPdf,
  buildSession,
  QuotationMismatch,
  assembleBook,
} from "./lib/living-book/build.js";
import {
  generateOutline,
  generateSection,
} from "./lib/living-book/generate.js";
const uuid = z.string().uuid();
const uploadInput = z.object({
  title: z.string().trim().min(1).max(180),
  author: z.string().trim().min(1).max(180),
  year: z.string().trim().min(1).max(30),
  slug: slugSchema,
  filename: z.string().min(1).max(180),
  bytes: z.number().int().min(1).max(MAX_PDF_BYTES),
  seed: bookSchema.optional(),
});
const csrfFor = (token: string) =>
  createHash("sha256")
    .update("living-book-studio:" + token)
    .digest("base64url");
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "Cookie");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (!["GET", "POST"].includes(req.method || ""))
    return res
      .status(405)
      .setHeader("Allow", "GET, POST")
      .json({ error: "Method not allowed." });
  let config, token;
  try {
    config = digestAuthConfig();
    token = readDigestCookie(req.headers.cookie || "", DIGEST_SESSION_COOKIE);
    if (!token || !(await verifyDigestSession(token, config)))
      return res
        .status(401)
        .json({ error: "Sign in with the configured owner Google account." });
  } catch {
    return res
      .status(503)
      .json({ error: "Owner sign-in is not configured for Studio." });
  }
  const owner = config.ownerId,
    csrf = csrfFor(token);
  if (req.method === "POST") {
    const provided = req.headers["x-living-book-csrf"];
    if (
      req.headers.origin !== config.origin ||
      typeof provided !== "string" ||
      provided.length !== csrf.length ||
      !timingSafeEqual(
        new TextEncoder().encode(provided),
        new TextEncoder().encode(csrf),
      )
    )
      return res
        .status(403)
        .json({ error: "Refresh Studio before changing a book." });
  }
  try {
    if (req.method === "GET") {
      if (typeof req.query.id === "string") {
        const book = await ownedBook(uuid.parse(req.query.id), owner),
          source = await sourceFor(book.id, owner),
          job = await jobFor(book.id, owner);
        const { data: revisions, error } = await db()
          .from("living_book_revisions")
          .select("id,version,created_at")
          .eq("book_id", book.id)
          .eq("owner_id", owner)
          .order("version", { ascending: false });
        if (error) throw error;
        return res.json({
          book,
          source: {
            id: source.id,
            filename: source.filename,
            bytes: source.bytes,
            pageCount: source.page_count,
            sha256: source.sha256,
          },
          job,
          revisions,
          csrf,
        });
      }
      const { data, error } = await db()
        .from("living_book_books")
        .select(
          "id,slug,title,author,year,draft_version,published_revision_id,updated_at,job:living_book_jobs(stage)",
        )
        .eq("owner_id", owner)
        .order("updated_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return res.json({
        books: data,
        csrf,
        generationAvailable: !!process.env.GEMINI_API_KEY,
        limits: { pdfBytes: MAX_PDF_BYTES, pages: 600, sections: 40 },
      });
    }
    const input =
      typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    if (JSON.stringify(input || {}).length > 1_200_000)
      throw new Error("The edited document is too large.");
    if (!input || typeof input.action !== "string")
      throw new Error("Choose a Studio action.");
    if (input.action === "ai") {
      try {return res.json(await studioAI(owner,input));}
      catch (error) {
        const message = error instanceof Error && !(error instanceof z.ZodError) &&
          /^(Change all routes|Could not list models|Could not read the provider|Connect the selected provider|AI settings are unavailable)/.test(error.message)
          ? error.message : "Check the provider, key and AI settings.";
        return res.status(400).json({error:message});
      }
    }
    if (input.action === "create") {
      const data = uploadInput.parse(input.book);
      if (data.seed && data.seed.id !== data.slug)
        throw new Error("The prototype ID must match its slug.");
      const id = randomUUID(),
        path = `${owner}/${id}/${randomUUID()}.pdf`;
      const { error: bookError } = await db()
        .from("living_book_books")
        .insert({
          id,
          owner_id: owner,
          slug: data.slug,
          title: data.title,
          author: data.author,
          year: data.year,
          draft: data.seed || null,
          draft_version: data.seed ? 1 : 0,
        });
      if (bookError)
        throw new Error(
          "That book address may already exist. Choose another slug.",
        );
      try {
        const { error: sourceError } = await db()
          .from("living_book_sources")
          .insert({
            book_id: id,
            owner_id: owner,
            object_path: path,
            filename: data.filename,
            bytes: data.bytes,
          });
        if (sourceError) throw sourceError;
        const { error: jobError } = await db()
          .from("living_book_jobs")
          .insert({ book_id: id, owner_id: owner });
        if (jobError) throw jobError;
        const { data: signed, error } = await db()
          .storage.from(BUCKET)
          .createSignedUploadUrl(path);
        if (error || !signed)
          throw new Error("Private upload storage is unavailable.");
        return res.json({
          id,
          upload: {
            url: signed.signedUrl,
            origin: config.url,
            publishableKey: config.key,
          },
        });
      } catch (error) {
        await db()
          .from("living_book_books")
          .delete()
          .eq("id", id)
          .eq("owner_id", owner);
        throw error;
      }
    }
    const book = await ownedBook(uuid.parse(input.id), owner);
    if (input.action === "upload") {
      const source = await sourceFor(book.id, owner);
      if (source.pages)
        throw new Error(
          "This source is already extracted. Create a new draft book to use another PDF.",
        );
      const { data, error } = await db()
        .storage.from(BUCKET)
        .createSignedUploadUrl(source.object_path);
      if (error) throw new Error("Could not resume the private upload.");
      return res.json({
        upload: {
          url: data.signedUrl,
          origin: config.url,
          publishableKey: config.key,
        },
        bytes: source.bytes,
      });
    }
    if (input.action === "source") {
      const source = await sourceFor(book.id, owner);
      const { data, error } = await db()
        .storage.from(BUCKET)
        .createSignedUrl(source.object_path, 300);
      if (error) throw new Error("Source download unavailable.");
      return res.json({ url: data.signedUrl });
    }
    if (input.action === "run") return await run(book, res, input.expectedSection);
    const job = await jobFor(book.id, owner);
    if (job.lease_until && Date.parse(job.lease_until) > Date.now())
      throw new Error(
        "A build step is running. Pause and wait before editing.",
      );
    if (input.action === "outline") {
      const source = await sourceFor(book.id, owner);
      if (!source.pages) throw new Error("Extract the source first.");
      const outline = assertOutline(
        outlineSchema.parse(input.outline),
        source.page_count!,
      );
      const { error } = await db()
        .from("living_book_jobs")
        .update({
          outline,
          outline_reviewed: true,
          cursor: 0,
          stage: "sessions",
          error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", job.id);
      if (error) throw error;
      return res.json({ saved: true });
    }
    if (input.action === "save") {
      if (input.expectedVersion !== book.draft_version)
        throw new Error("The draft changed. Reload before saving.");
      const draft = bookSchema.parse(input.document);
      if (draft.id !== book.slug)
        throw new Error("The book address cannot change in the editor.");
      await saveDraft(book, draft);
      return res.json({ saved: true });
    }
    if (input.action === "publish") {
      if (input.confirmReviewed !== true || input.confirmRights !== true)
        throw new Error(
          "Confirm source rights and editorial review before publishing.",
        );
      if (input.expectedVersion !== book.draft_version)
        throw new Error("The draft changed. Reload before publishing.");
      const source = await sourceFor(book.id, owner);
      if (!source.pages || !book.draft)
        throw new Error("A source-checked draft is required.");
      if (job.stage !== "ready")
        throw new Error("Complete the build before publishing.");
      const document = validatePublication(book.draft, source.pages);
      const { data, error } = await db().rpc("living_book_publish", {
        p_book: book.id,
        p_owner: owner,
        p_expected: book.draft_version,
        p_document: document,
      });
      if (error)
        throw new Error("Publication failed. Reload Studio and retry.");
      return res.json({
        published: true,
        revision: data,
        url: `/living-book/${book.slug}`,
        siteUrl: `/living-book/sites/${book.slug}`,
      });
    }
    if (input.action === "unpublish") {
      const { error } = await db()
        .from("living_book_books")
        .update({
          published_revision_id: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", book.id)
        .eq("owner_id", owner);
      if (error) throw error;
      return res.json({ unpublished: true });
    }
    if (input.action === "restore") {
      const revision = uuid.parse(input.revision);
      const { data, error } = await db()
        .from("living_book_revisions")
        .select("document")
        .eq("id", revision)
        .eq("book_id", book.id)
        .eq("owner_id", owner)
        .single();
      if (error) throw new Error("Revision not found.");
      await saveDraft(book, data.document);
      const { error: jobError } = await db()
        .from("living_book_jobs")
        .update({ stage: "ready", error: null })
        .eq("id", job.id);
      if (jobError) throw jobError;
      return res.json({ restored: true });
    }
    throw new Error("Unknown Studio action.");
  } catch (error) {
    if (error instanceof QuotationMismatch)
      return res.status(422).json({ code: "quotation_mismatch", error: error.message });
    const message =
      error instanceof z.ZodError
        ? "The content does not match the Living Book schema. Check the editor fields."
        : error instanceof Error
          ? error.message
          : "Studio could not complete this step.";
    return res
      .status(400)
      .json({
        error:
          message.length < 400
            ? message
            : "Studio could not complete this step. Your last saved draft is retained.",
      });
  }
}
async function run(book: StudioBook, res: VercelResponse, expectedSection?: string) {
  const source = await sourceFor(book.id, book.owner_id),
    job = await jobFor(book.id, book.owner_id);
  if (expectedSection && job.outline?.sections[job.cursor]?.id !== expectedSection)
    throw new Error("Build progress changed. Reopen this book to continue.");
  const lease = await claimJob(job);
  try {
    if (!source.pages) {
      const { data, error } = await db()
        .storage.from(BUCKET)
        .download(source.object_path);
      if (error || !data) throw new Error("Upload the PDF before extracting.");
      if (data.size !== source.bytes)
        throw new Error("The upload size does not match the selected PDF.");
      const extracted = await extractPdf(Buffer.from(await data.arrayBuffer()));
      const { error: saveError } = await db()
        .from("living_book_sources")
        .update({
          pages: extracted.pages,
          page_count: extracted.pages.length,
          sha256: extracted.sha256,
        })
        .eq("id", source.id);
      if (saveError) throw saveError;
      if (book.draft) {
        validatePublication(book.draft, extracted.pages);
        const sections = book.draft.sessions.map((s) => ({
          id: s.id,
          title: s.title,
          startPage: Math.min(
            ...s.source.document.passages.map((q) => q.pdfPage),
          ),
          endPage: Math.max(
            ...s.source.document.passages.map((q) => q.pdfPage),
          ),
          summary: s.description,
        }));
        await releaseJob(job, lease, {
          stage: "ready",
          outline: { sections },
          outline_reviewed: true,
          cursor: sections.length,
        });
        return res.json({
          stage: "ready",
          message:
            "Existing sessions verified against the source PDF. Review the imported draft before publishing.",
        });
      }
      await releaseJob(job, lease, { stage: "outline" });
      return res.json({
        stage: "outline",
        message: "PDF pages extracted. Generate and review the outline next.",
      });
    }
    if (!job.outline) {
      const outline = assertOutline(
        await generateOutline(source.pages, book.title, router(await context(book.owner_id,book.slug),"outline")),
        source.pages.length,
      );
      await releaseJob(job, lease, {
        stage: "sessions",
        outline,
        outline_reviewed: false,
        cursor: 0,
      });
      return res.json({
        stage: "sessions",
        message:
          "Outline drafted. Review its section names and PDF page ranges before building sessions.",
      });
    }
    if (!job.outline_reviewed)
      throw new Error(
        "Review and save the outline before generating sessions.",
      );
    const section = job.outline.sections[job.cursor];
    if (!section) {
      await releaseJob(job, lease, { stage: "ready" });
      return res.json({ stage: "ready" });
    }
    const existing = book.draft?.sessions || [];
    if (existing.some((s) => s.id === section.id)) {
      await releaseJob(job, lease, {
        cursor: job.cursor + 1,
        stage:
          job.cursor + 1 >= job.outline.sections.length ? "ready" : "sessions",
      });
      return res.json({
        stage: "sessions",
        message: `Retained existing ${section.title} session.`,
      });
    }
    const sectionPages = source.pages.filter(p => p.page >= section.startPage && p.page <= section.endPage);
    const generated = await generateSection(
      sectionPages, section, book.author,
      job.stage === "failed" && !!job.error?.startsWith("A generated quotation did not match"),
      router(await context(book.owner_id,book.slug),"session"),
    );
    const session = buildSession(
      generated,
      section,
      existing.length + 1,
      book,
      sectionPages,
    );
    const draft = assembleBook(
      book,
      [...existing, session],
      book.draft?.version || 1,
      book.draft,
    );
    await saveDraft(book, draft);
    await releaseJob(job, lease, {
      cursor: job.cursor + 1,
      stage:
        job.cursor + 1 >= job.outline.sections.length ? "ready" : "sessions",
    });
    return res.json({
      stage:
        job.cursor + 1 >= job.outline.sections.length ? "ready" : "sessions",
      message: `Drafted ${section.title}.`,
    });
  } catch (error) {
    await releaseJob(job, lease, {
      stage: "failed",
      error:
        error instanceof Error ? error.message.slice(0, 350) : "Build failed.",
    });
    throw error;
  }
}
