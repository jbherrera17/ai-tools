import { collect, resolveLeads } from './collect.js';
import { buildAudit } from './audit.js';
import { buildEdition, type Edition } from './edition.js';
import { editorialize, supplement } from './gateway.js';

export async function generateEdition(now: Date, previous: Edition[] = [], overrides: Record<string, string> = {}, fetcher = fetch) {
  const collection = await collect(now, overrides, fetcher);
  const [originals, search] = await Promise.all([
    resolveLeads(collection.leads, collection.evidence, fetcher),
    supplement(collection, now, previous),
  ]);
  collection.evidence = [...collection.evidence, ...originals, ...search.evidence];
  const edition = await editorialize(buildEdition({ collection, now, previous, search: search.state }));
  return { edition, collection };
}

export async function generateAudit(now: Date, recent: Parameters<typeof buildAudit>[2] = [],
  overrides: Record<string, string> = {}, fetcher = fetch) {
  const collection = await collect(now, overrides, fetcher);
  collection.evidence.push(...await resolveLeads(collection.leads, collection.evidence, fetcher));
  return buildAudit(now, collection, recent, overrides);
}
