import { z } from "zod";
export const MAX_PDF_BYTES = 20 * 1024 * 1024;
export const MAX_PAGES = 600;
export const MAX_SECTIONS = 40;
const text = (max: number) => z.string().trim().min(1).max(max);
export const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .min(3)
  .max(80);
export const quoteSchema = z
  .object({
    text: text(1200),
    pdfPage: z.number().int().min(1).max(MAX_PAGES),
    printedPage: z.number().int().positive().optional(),
  })
  .strict();
const identifier = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,79}$/);
const sourceQuote = quoteSchema.extend({ id: identifier });
const guidance = z
  .object({
    quote: sourceQuote.optional(),
    author: z.string().max(1200).optional(),
    teacher: text(2400),
    editorialNote: z.string().max(500).optional(),
  })
  .strict();
const field = z
  .object({
    id: identifier,
    label: text(180),
    type: z.enum(["text", "textarea", "date"]),
    required: z.boolean().optional(),
    max: z.number().int().min(10).max(5000).optional(),
    placeholder: z.string().max(250).optional(),
    hint: z.string().max(500).optional(),
    guidance,
  })
  .strict();
export const sessionSchema = z
  .object({
    id: slugSchema,
    title: text(150),
    number: text(5),
    duration: text(50),
    headline: text(200),
    description: text(500),
    takeaway: text(1500),
    teachingLabels: z.object({ author: text(180), teacher: text(180) }),
    voices: z
      .array(
        z.object({
          id: z.enum(["author", "expert"]),
          name: text(180),
          label: text(250),
          initials: text(5),
          quoteIds: z.array(text(80)).optional(),
          paragraphs: z.array(z.string().max(3000)),
        }),
      )
      .length(2),
    source: z.object({
      title: text(180),
      reference: text(500),
      note: text(1600),
      points: z.array(text(500)).min(1).max(12),
      adaptation: text(1600),
      document: z.object({
        id: text(120),
        edition: text(180),
        url: z
          .string()
          .max(500)
          .refine(
            (v) => !v || /^https:\/\//.test(v),
            "Source links must use HTTPS",
          ),
        rights: z.string().max(500).optional(),
        passages: z.array(sourceQuote).min(1).max(20),
      }),
    }),
    question: z.object({
      prompt: text(400),
      guidance,
      options: z
        .array(
          z.object({
            text: text(350),
            correct: z.boolean(),
            feedback: text(600),
          }),
        )
        .length(3),
    }),
    steps: z
      .array(
        z.object({
          id: identifier,
          nav: text(80),
          title: text(180),
          intro: text(1000),
          kind: z.enum(["lesson", "fields", "reflection"]),
          fields: z.array(field).max(12).optional(),
        }),
      )
      .length(4),
  })
  .strict();
export const bookSchema = z
  .object({
    id: slugSchema,
    version: z.number().int().positive(),
    title: text(180),
    author: text(180),
    year: text(30),
    subtitle: text(500),
    description: text(1500),
    bookSummary: text(1500).optional(),
    coverImage: z.string().max(160000).regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/).optional(),
    coverLines: z.array(text(40)).min(1).max(6),
    principles: z.array(text(150)).min(1).max(MAX_SECTIONS),
    introduction: z
      .object({
        eyebrow: text(150),
        summary: text(1000),
        origin: text(1600),
        invitation: text(200),
        invitationText: text(1600),
        context: text(1600),
        sourceLabel: text(300),
        sourceUrl: z.string().max(500),
        prefaceTitle: text(100).optional(),
      })
      .optional(),
    preface: z
      .object({
        title: text(150),
        complete: z.boolean(),
        paragraphs: z.array(z.string().max(15000)).max(500),
      })
      .optional(),
    session: sessionSchema,
    sessions: z.array(sessionSchema).min(1).max(MAX_SECTIONS),
    branding: z
      .object({
        accent: z.string().regex(/^#[a-f0-9]{6}$/i),
        siteTitle: text(150),
        tagline: text(300),
      })
      .optional(),
  })
  .strict();
export type BookDocument = z.infer<typeof bookSchema>;
export type BookSession = z.infer<typeof sessionSchema>;
export type SourcePage = { page: number; text: string };
export const outlineSchema = z
  .object({
    sections: z
      .array(
        z
          .object({
            id: slugSchema,
            title: text(150),
            startPage: z.number().int().positive(),
            endPage: z.number().int().positive(),
            summary: text(1000),
          })
          .strict(),
      )
      .min(1)
      .max(MAX_SECTIONS),
  })
  .strict();
export type BookOutline = z.infer<typeof outlineSchema>;
export const generatedSessionSchema = z
  .object({
    title: text(150),
    headline: text(200),
    summary: text(500),
    takeaway: text(1000),
    authorQuote: quoteSchema,
    teacher: text(2000),
    comprehension: z.object({
      prompt: text(400),
      options: z
        .array(
          z.object({
            text: text(350),
            correct: z.boolean(),
            feedback: text(600),
          }),
        )
        .length(3),
    }),
    questions: z
      .array(
        z.object({
          label: text(180),
          hint: text(500),
          teacher: text(1800),
          quote: quoteSchema,
        }),
      )
      .length(6),
  })
  .strict();
export type GeneratedSession = z.infer<typeof generatedSessionSchema>;
export type StudioBook = {
  id: string;
  owner_id: string;
  slug: string;
  title: string;
  author: string;
  year: string;
  draft: BookDocument | null;
  draft_version: number;
  published_revision_id: string | null;
  created_at: string;
  updated_at: string;
};
export type StudioSource = {
  id: string;
  book_id: string;
  owner_id: string;
  object_path: string;
  filename: string;
  bytes: number;
  sha256: string | null;
  pages: SourcePage[] | null;
  page_count: number | null;
};
export type StudioJob = {
  id: string;
  book_id: string;
  owner_id: string;
  stage: "uploaded" | "outline" | "sessions" | "ready" | "failed";
  outline: BookOutline | null;
  outline_reviewed: boolean;
  cursor: number;
  error: string | null;
  lease_token: string | null;
  lease_until: string | null;
  updated_at: string;
};
export function assertOutline(outline: BookOutline, pageCount: number) {
  const ids = new Set<string>();
  let lastEnd = 0;
  for (const section of outline.sections) {
    if (
      ids.has(section.id) ||
      section.startPage <= lastEnd ||
      section.endPage < section.startPage ||
      section.endPage > pageCount ||
      section.endPage - section.startPage >= 40
    )
      throw new Error(
        "Outline ranges must be unique, valid, and at most 40 PDF pages each.",
      );
    ids.add(section.id);
    lastEnd = section.endPage;
  }
  return outline;
}
export function quoteMatches(
  quote: z.infer<typeof quoteSchema>,
  pages: SourcePage[],
) {
  const normalize = (s: string) => s.replace(/\s+/g, " ").trim();
  return !!pages.find(
    (p) =>
      p.page === quote.pdfPage &&
      normalize(p.text).includes(normalize(quote.text)),
  );
}
export function validatePublication(input: unknown, pages: SourcePage[]) {
  const book = bookSchema.parse(input),
    ids = new Set<string>();
  if (JSON.stringify(book.sessions[0]) !== JSON.stringify(book.session))
    throw new Error("The default session must be the first session.");
  for (const session of book.sessions) {
    if (ids.has(session.id)) throw new Error("Session IDs must be unique.");
    ids.add(session.id);
    if (new Set(session.voices.map((v) => v.id)).size !== 2)
      throw new Error("Each session needs one author and one expert voice.");
    if (
      session.steps.map((s) => s.kind).join(",") !==
        "lesson,fields,fields,reflection" ||
      new Set(session.steps.map((s) => s.id)).size !== 4
    )
      throw new Error(
        "Use four distinct steps: lesson, fields, fields, reflection.",
      );
    if (session.question.options.filter((o) => o.correct).length !== 1)
      throw new Error("Each comprehension check needs one correct option.");
    const quotes = new Map(
      session.source.document.passages.map((q) => [q.id, q]),
    );
    if (quotes.size !== session.source.document.passages.length)
      throw new Error("Passage IDs must be unique.");
    for (const q of quotes.values())
      if (!quoteMatches(q, pages))
        throw new Error("A quotation does not match its PDF page.");
    const allFields = session.steps.flatMap((step) => step.fields || []);
    if (new Set(allFields.map((f) => f.id)).size !== allFields.length)
      throw new Error("Field IDs must be unique within a session.");
    if (
      !["goal", "why", "contribution", "action", "cue", "reflection"].every(
        (id) => allFields.some((f) => f.id === id),
      )
    )
      throw new Error("The session is missing a required reflection field.");
    for (const g of [
      session.question.guidance,
      ...allFields.map((f) => f.guidance),
    ])
      if (
        g.quote &&
        JSON.stringify(quotes.get(g.quote.id)) !== JSON.stringify(g.quote)
      )
        throw new Error("Question citations must match a source passage.");
    for (const v of session.voices)
      for (const id of v.quoteIds || [])
        if (!quotes.has(id)) throw new Error("Unknown author quotation.");
  }
  return book;
}
