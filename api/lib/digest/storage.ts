import { getServiceClient } from '../supabaseClient.js';
import type { Audit } from './audit.js';
import type { Collection, Lead, SourceCheck } from './collect.js';
import type { Edition } from './edition.js';

const editions = () => getServiceClient().from('daily_digest_editions');
const audits = () => getServiceClient().from('daily_digest_audits');
export async function findEdition(date?: string, publishedOnly = true) {
  let query = editions().select('edition, published_at').order('edition_date', { ascending: false }).limit(1);
  if (date) query = query.eq('edition_date', date);
  if (publishedOnly) query = query.not('published_at', 'is', null);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data as { edition: Edition; published_at: string | null } | null;
}

export async function listEditions() {
  const { data, error } = await editions().select('edition_date').not('published_at', 'is', null)
    .order('edition_date', { ascending: false }).limit(60);
  if (error) throw error;
  return (data ?? []).map(d => d.edition_date as string);
}

export async function earlierEditions(date: string, publishedOnly: boolean): Promise<Edition[]> {
  let query = editions().select('edition').lt('edition_date', date)
    .order('edition_date', { ascending: false }).limit(30);
  if (publishedOnly) query = query.not('published_at', 'is', null);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map(d => d.edition as Edition);
}

export async function saveEdition(edition: Edition, collection: Collection, publish: boolean) {
  const { error } = await editions().upsert({
    edition_date: edition.date, generated_at: edition.generatedAt, edition,
    source_checks: collection.checks, discovery_leads: collection.leads,
    published_at: publish ? edition.generatedAt : null,
  }, { onConflict: 'edition_date', ignoreDuplicates: true });
  if (error) throw error;
}

export async function latestAudit() {
  const { data, error } = await audits().select('report').order('audit_week', { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return (data?.report as Audit | undefined) ?? null;
}

export async function saveAudit(audit: Audit) {
  const { error } = await audits().upsert({ audit_week: audit.week, audited_at: audit.auditedAt, report: audit },
    { onConflict: 'audit_week', ignoreDuplicates: true });
  if (error) throw error;
}

export async function recentChecks() {
  const { data, error } = await editions().select('source_checks, discovery_leads')
    .order('edition_date', { ascending: false }).limit(7);
  if (error) throw error;
  return (data ?? []) as { source_checks: SourceCheck[]; discovery_leads: Lead[] }[];
}
