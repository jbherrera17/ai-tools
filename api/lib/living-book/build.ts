import { createHash } from "node:crypto";
import type {
  SourcePage,
  GeneratedSession,
  BookSession,
  BookDocument,
  StudioBook,
} from "./types.js";
import {
  MAX_PAGES,
  MAX_PDF_BYTES,
  generatedSessionSchema,
  sessionSchema,
  quoteMatches,
} from "./types.js";

export async function extractPdf(
  buffer: Buffer,
): Promise<{ pages: SourcePage[]; sha256: string }> {
  if (
    buffer.length > MAX_PDF_BYTES ||
    !buffer.subarray(0, 1024).includes(Buffer.from("%PDF-"))
  )
    throw new Error("Upload a PDF of 20 MB or less.");
  const { getData } = await import("living-book-pdf/worker");
  const { PDFParse } = await import("living-book-pdf");
  PDFParse.setWorker(getData());
  const parser = new PDFParse({
    data: new Uint8Array(buffer),
    isEvalSupported: false,
    useWorkerFetch: false,
    disableFontFace: true,
    isOffscreenCanvasSupported: false,
    verbosity: 0,
  });
  let pages: SourcePage[];
  try {
    const info = await parser.getInfo();
    if (info.total > MAX_PAGES)
      throw new Error("This release supports PDFs up to 600 pages.");
    const parsed = await parser.getText({
      first: MAX_PAGES,
      pageJoiner: "",
      parseHyperlinks: false,
      cellSeparator: " ",
    });
    pages = parsed.pages.map((p) => ({ page: p.num, text: p.text.trim() }));
    if (pages.length !== info.total || pages.some((p, i) => p.page !== i + 1))
      throw new Error(
        "Some PDF pages could not be extracted. Try an accessible text PDF.",
      );
    if (
      pages.filter((p) => p.text.length > 80).length <
      Math.max(1, Math.ceil(pages.length * 0.2))
    )
      throw new Error(
        "This PDF needs OCR. Upload a text-searchable edition before generating sessions.",
      );
  } finally {
    await parser.destroy();
  }
  if (pages.reduce((n, p) => n + p.text.length, 0) > 3_000_000)
    throw new Error("The extracted text is too large for this release.");
  return {
    pages,
    sha256: createHash("sha256").update(new Uint8Array(buffer)).digest("hex"),
  };
}
export class QuotationMismatch extends Error {
  constructor() {
    super("A generated quotation did not match its PDF page. Check the section’s page range and retry.");
  }
}
export function buildSession(
  raw: GeneratedSession,
  section: { id: string; title: string },
  number: number,
  book: { slug: string; title: string; author: string; year: string },
  pages: SourcePage[],
): BookSession {
  const data = generatedSessionSchema.parse(raw);
  const qs = [data.authorQuote, ...data.questions.map((q) => q.quote)].map(
    (q, i) => ({ ...q, id: `${section.id.slice(0, 60)}-source-${i}` }),
  );
  if (qs.some((q) => !quoteMatches(q, pages)))
    throw new QuotationMismatch();
  if (data.comprehension.options.filter((o) => o.correct).length !== 1)
    throw new Error("The generated check must have one correct answer.");
  const ids = ["goal", "why", "contribution", "action", "cue", "reflection"];
  const fields = data.questions.map((q, i) => ({
    id: ids[i],
    label: q.label,
    type: "textarea" as const,
    required: true,
    max: 1200,
    hint: q.hint,
    guidance: { quote: qs[i + 1], author: qs[i + 1].text, teacher: q.teacher },
  }));
  return sessionSchema.parse({
    id: section.id,
    title: data.title,
    number: String(number).padStart(2, "0"),
    duration: "10–15 minutes",
    headline: data.headline,
    description: data.summary,
    takeaway: data.takeaway,
    teachingLabels: {
      author: `${book.author} · from the book`,
      teacher: "Learning Expert · optional modern interpretation",
    },
    voices: [
      {
        id: "author",
        name: book.author,
        label: "Verified source quotation",
        initials: book.author
          .split(/\s+/)
          .map((s) => s[0])
          .slice(0, 2)
          .join(""),
        quoteIds: [qs[0].id],
        paragraphs: [qs[0].text],
      },
      {
        id: "expert",
        name: "Learning Expert",
        label: "A contemporary interpretation",
        initials: "LE",
        paragraphs: [data.teacher],
      },
    ],
    source: {
      title: data.title,
      reference: `${book.author} · ${book.title} · ${book.year} · uploaded PDF`,
      note: "Quotations are checked against extracted PDF-page text. Page numbers refer to the uploaded PDF unless a printed page is explicitly supplied. Prompts and Learning Expert notes are editorial additions.",
      points: data.questions.map((q) => q.label),
      adaptation:
        "Use the source as a starting point for reflection; modern exercises and interpretations are not the author’s original words.",
      document: {
        id: book.slug,
        edition: `${book.year} · publisher-uploaded PDF`,
        url: "",
        passages: qs,
      },
    },
    question: {
      ...data.comprehension,
      guidance: { quote: qs[0], author: qs[0].text, teacher: data.teacher },
    },
    steps: [
      {
        id: "learn",
        nav: "Understand",
        title: "Read and consider the idea.",
        intro: data.summary,
        kind: "lesson",
      },
      {
        id: "connect",
        nav: "Make it personal",
        title: "Connect the idea to your life.",
        intro: "Read the source and choose a focus for this session.",
        kind: "fields",
        fields: [
          {
            id: "name",
            label: "What should we call you?",
            type: "text",
            max: 60,
            guidance: {
              editorialNote: "Optional session setup.",
              teacher: "You can leave this blank.",
            },
          },
          ...fields.slice(0, 2),
        ],
      },
      {
        id: "plan",
        nav: "Put it into practice",
        title: "Choose a practical next step.",
        intro: "Plan an experiment within your control.",
        kind: "fields",
        fields: [
          fields[2],
          {
            id: "targetDate",
            label: "My planning date",
            type: "date",
            required: true,
            guidance: {
              editorialNote: "A modern planning prompt.",
              teacher: "Choose a date to take or review your action.",
            },
          },
          ...fields.slice(3, 5),
        ],
      },
      {
        id: "reflect",
        nav: "Reflect & take it with you",
        title: "Notice what changed.",
        intro: "Keep an insight and decide what to do next.",
        kind: "reflection",
        fields: [fields[5]],
      },
    ],
  });
}
export function assembleBook(
  row: Pick<StudioBook, "slug" | "title" | "author" | "year">,
  sessions: BookSession[],
  version: number,
  previous?: BookDocument | null,
): BookDocument {
  if (!sessions.length) throw new Error("Generate at least one session.");
  return {
    id: row.slug,
    version,
    title: row.title,
    author: row.author,
    year: row.year,
    subtitle: "Read. Reflect. Put an idea into practice.",
    description: `Explore ${row.title} through guided reading and practical reflection.`,
    coverLines: row.title
      .match(/.{1,20}(?:\s|$)|.{1,20}/g)
      ?.map((s) => s.trim())
      .slice(0, 6) || [row.title.slice(0, 40)],
    principles: sessions.map((s) => s.title),
    introduction: {
      eyebrow: "A LIVING BOOK",
      summary: `Read ${row.title}, explore its ideas, and make them your own.`,
      origin: `This reading experience follows ${row.author}’s text. The author’s quotations and the optional Learning Expert’s interpretations are kept distinct.`,
      invitation: "Read with a purpose of your own.",
      invitationText:
        "Bring a question, a goal, or something you want to understand.",
      context:
        "Choose a session and leave with a reflection and a practical next step.",
      sourceLabel: "Publisher-uploaded source",
      sourceUrl: "",
    },
    ...(previous?.coverImage ? { coverImage: previous.coverImage } : {}),
    ...(previous?.bookSummary ? { bookSummary: previous.bookSummary } : {}),
    ...(previous?.preface ? { preface: previous.preface } : {}),
    ...(previous?.branding ? { branding: previous.branding } : {}),
    session: sessions[0],
    sessions,
  };
}
