import { getServiceClient } from "../supabaseClient.js";
import { randomUUID } from "node:crypto";
import type { StudioBook, StudioJob, StudioSource } from "./types.js";
export const db = () => getServiceClient();
export const BUCKET = "living-book-sources";
export async function ownedBook(
  id: string,
  owner: string,
): Promise<StudioBook> {
  const { data, error } = await db()
    .from("living_book_books")
    .select("*")
    .eq("id", id)
    .eq("owner_id", owner)
    .maybeSingle();
  if (error || !data) throw new Error("Book not found.");
  return data;
}
export async function sourceFor(
  bookId: string,
  owner: string,
): Promise<StudioSource> {
  const { data, error } = await db()
    .from("living_book_sources")
    .select("*")
    .eq("book_id", bookId)
    .eq("owner_id", owner)
    .single();
  if (error) throw new Error("Source not found.");
  return data;
}
export async function jobFor(
  bookId: string,
  owner: string,
): Promise<StudioJob> {
  const { data, error } = await db()
    .from("living_book_jobs")
    .select("*")
    .eq("book_id", bookId)
    .eq("owner_id", owner)
    .single();
  if (error) throw new Error("Build not found.");
  return data;
}
export async function claimJob(job: StudioJob): Promise<string> {
  const token = randomUUID(),
    now = new Date().toISOString();
  const { data, error } = await db()
    .from("living_book_jobs")
    .update({
      lease_token: token,
      lease_until: new Date(Date.now() + 120000).toISOString(),
      error: null,
      updated_at: now,
    })
    .eq("id", job.id)
    .or(`lease_until.is.null,lease_until.lt.${now}`)
    .select("id")
    .maybeSingle();
  if (error || !data)
    throw new Error(
      "This book is already being processed. Wait for the current step.",
    );
  return token;
}
export async function releaseJob(
  job: StudioJob,
  token: string,
  values: Partial<StudioJob>,
) {
  const { error } = await db()
    .from("living_book_jobs")
    .update({
      ...values,
      lease_token: null,
      lease_until: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", job.id)
    .eq("lease_token", token);
  if (error) throw new Error("Could not save build progress.");
}
export async function saveDraft(book: StudioBook, draft: unknown) {
  const { data, error } = await db()
    .from("living_book_books")
    .update({
      draft,
      draft_version: book.draft_version + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("id", book.id)
    .eq("owner_id", book.owner_id)
    .eq("draft_version", book.draft_version)
    .select("id")
    .maybeSingle();
  if (error || !data)
    throw new Error("The draft changed in another tab. Reload before saving.");
}
export async function publishedBook(slug: string) {
  const { data, error } = await db()
    .from("living_book_books")
    .select("id,published_revision_id")
    .eq("slug", slug)
    .not("published_revision_id", "is", null)
    .maybeSingle();
  if (error) throw new Error("Library unavailable.");
  if (!data) return null;
  const { data: edition, error: err } = await db()
    .from("living_book_revisions")
    .select("document")
    .eq("id", data.published_revision_id)
    .eq("book_id", data.id)
    .single();
  if (err) throw new Error("Edition unavailable.");
  return edition.document;
}
