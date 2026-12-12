import type { VercelRequest, VercelResponse } from "@vercel/node";
import { db, publishedBook } from "./lib/living-book/storage.js";
import { slugSchema } from "./lib/living-book/types.js";
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET")
    return res
      .status(405)
      .setHeader("Allow", "GET")
      .json({ error: "Method not allowed." });
  try {
    if (typeof req.query.slug === "string") {
      const slug = slugSchema.parse(req.query.slug);
      const book = await publishedBook(slug);
      if (!book) {
        if (slug === "think-and-grow-rich") {
          const { data: managed } = await db()
            .from("living_book_books")
            .select("id")
            .eq("slug", slug)
            .maybeSingle();
          if (managed) {
            const { data: previous } = await db()
              .from("living_book_revisions")
              .select("id")
              .eq("book_id", managed.id)
              .limit(1)
              .maybeSingle();
            if (previous)
              return res
                .status(410)
                .setHeader("Cache-Control", "no-store")
                .json({ error: "Edition unpublished." });
          }
        }
        return res.status(404).json({ error: "Book not published." });
      }
      res.setHeader(
        "Cache-Control",
        "public, max-age=30, stale-while-revalidate=60",
      );
      if (req.query.cover === "1") {
        if (!book.coverImage) return res.status(404).end();
        res.setHeader("Content-Type", "image/jpeg");
        return res.send(Buffer.from(book.coverImage.split(",")[1], "base64"));
      }
      return res.json({ book });
    }
    const { data, error } = await db()
      .from("living_book_books")
      .select("id,slug,title,author,year,published_revision_id")
      .not("published_revision_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    const ids = (data || []).map((row) => row.published_revision_id);
    const { data: editions, error: err } = ids.length
      ? await db()
          .from("living_book_revisions")
          .select("id,document")
          .in("id", ids)
      : { data: [], error: null };
    if (err) throw err;
    const { data: hidden } = await db()
      .from("living_book_books")
      .select("id,slug")
      .eq("slug", "think-and-grow-rich")
      .is("published_revision_id", null);
    const { data: history } = hidden?.length
      ? await db()
          .from("living_book_revisions")
          .select("book_id")
          .in(
            "book_id",
            hidden.map((b) => b.id),
          )
      : { data: [] };
    const books = (data || []).flatMap((row) => {
      const e = editions?.find((e) => e.id === row.published_revision_id);
      if (!e) return [];
      const b = e.document;
      return [
        {
          id: b.id,
          title: b.title,
          author: b.author,
          year: b.year,
          description: b.bookSummary || b.description,
          hasCover: Boolean(b.coverImage),
          coverLines: b.coverLines,
          version: b.version,
          session: {
            id: b.session.id,
            title: b.session.title,
            duration: b.session.duration,
          },
          sessionCount: b.sessions.length,
        },
      ];
    });
    res.setHeader(
      "Cache-Control",
      "public, max-age=30, stale-while-revalidate=60",
    );
    return res.json({
      books,
      hiddenBundledBooks: (hidden || [])
        .filter((b) => history?.some((r) => r.book_id === b.id))
        .map((b) => b.slug),
    });
  } catch {
    return res
      .status(503)
      .setHeader("Cache-Control", "no-store")
      .json({ error: "The published library is temporarily unavailable." });
  }
}
