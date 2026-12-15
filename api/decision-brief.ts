import type { VercelRequest, VercelResponse } from '@vercel/node';
import { buildDecisionBrief } from './lib/digest/decision-brief.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).setHeader('Allow', 'GET').json({ error: 'Method not allowed' });
  const article = req.query.article;
  if (typeof article !== 'string' || !article || article.length > 1600) {
    return res.status(400).json({ error: 'An article URL is required' });
  }
  const result = await buildDecisionBrief(article, { modelId: process.env.DECISION_BRIEF_MODEL });
  if (result.status === 'ready' || result.reason === 'no-decision') {
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600');
  }
  return res.status(200).json(result);
}
