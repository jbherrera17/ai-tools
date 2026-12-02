export type Kind = 'official' | 'evaluation' | 'news' | 'analysis' | 'discovery';
export type Adapter = 'feed' | 'page' | 'models';
export type Source = {
  id: string; name: string; kind: Kind; adapter: Adapter; url: string;
  lab?: string; hosts?: string[]; articlePath?: RegExp; access?: 'open' | 'may be paywalled';
};

export const labs: Record<string, string[]> = {
  OpenAI: ['OpenAI', 'ChatGPT', 'GPT', 'Codex'],
  Anthropic: ['Anthropic', 'Claude'],
  'Google DeepMind': ['Google DeepMind', 'Gemini'],
  Meta: ['Meta AI', 'Llama'], xAI: ['xAI', 'Grok'], Mistral: ['Mistral', 'Codestral', 'Magistral'],
  DeepSeek: ['DeepSeek', '深度求索'], Qwen: ['Qwen', 'Alibaba', '通义千问'],
  Moonshot: ['Moonshot AI', 'Kimi', '月之暗面'], 'Z.ai': ['Z.ai', 'Zhipu', 'GLM', '智谱'],
  MiniMax: ['MiniMax', '稀宇科技'], 'ByteDance Seed': ['ByteDance Seed', 'Seedance', 'Seedream', '豆包'],
};

const official = (id: string, lab: string, name: string, adapter: Adapter, url: string,
  extras: Partial<Source> = {}): Source => ({ id, lab, name, adapter, url, kind: 'official', ...extras });
const models = (id: string, lab: string, author: string) =>
  official(id, lab, lab + ' model cards', 'models', 'https://huggingface.co/api/models?author=' + author + '&sort=createdAt&direction=-1&limit=15&full=true');

export const sources: Source[] = [
  official('openai-news', 'OpenAI', 'OpenAI News', 'feed', 'https://openai.com/news/rss.xml'),
  official('openai-api', 'OpenAI', 'OpenAI API changelog', 'page', 'https://developers.openai.com/api/docs/changelog.md'),
  official('anthropic-news', 'Anthropic', 'Anthropic News', 'page', 'https://www.anthropic.com/news', { articlePath: /^\/news\/.+/ }),
  official('claude-api', 'Anthropic', 'Claude release notes', 'page', 'https://platform.claude.com/docs/en/release-notes/overview'),
  official('deepmind-blog', 'Google DeepMind', 'Google DeepMind Blog', 'feed', 'https://deepmind.google/blog/rss.xml'),
  official('gemini-api', 'Google DeepMind', 'Gemini API changelog', 'page', 'https://aistudio.google.com/docs/changelog.md'),
  official('meta-ai', 'Meta', 'Meta AI Blog', 'page', 'https://ai.meta.com/blog/', { articlePath: /^\/blog\/.+/ }),
  models('meta-models', 'Meta', 'meta-llama'),
  official('xai-news', 'xAI', 'xAI News', 'page', 'https://x.ai/news', { hosts: ['spacexsi.com'], articlePath: /^\/news\/.+/ }),
  models('xai-models', 'xAI', 'xai-org'),
  official('mistral-news', 'Mistral', 'Mistral News', 'page', 'https://mistral.ai/news/', { articlePath: /^\/news\/.+/ }),
  models('mistral-models', 'Mistral', 'mistralai'),
  official('deepseek-api', 'DeepSeek', 'DeepSeek API changelog', 'page', 'https://api-docs.deepseek.com/updates/', { articlePath: /^\/news\/.+/ }),
  models('deepseek-models', 'DeepSeek', 'deepseek-ai'),
  official('qwen-news', 'Qwen', 'Qwen Research', 'page', 'https://qwen.ai/research', { articlePath: /^\/(?:research|blog)\/.+/ }),
  models('qwen-models', 'Qwen', 'Qwen'),
  official('kimi-api', 'Moonshot', 'Kimi API releases', 'page', 'https://platform.moonshot.ai/docs/changelog', { hosts: ['platform.kimi.ai'] }),
  models('kimi-models', 'Moonshot', 'moonshotai'),
  official('zai-api', 'Z.ai', 'Z.ai release notes', 'page', 'https://docs.z.ai/release-notes/new-released.md'),
  models('zai-models', 'Z.ai', 'zai-org'),
  official('minimax-news', 'MiniMax', 'MiniMax News', 'page', 'https://www.minimax.io/news', { articlePath: /^\/news\/.+/ }),
  models('minimax-models', 'MiniMax', 'MiniMaxAI'),
  official('seed-news', 'ByteDance Seed', 'ByteDance Seed News', 'page', 'https://seed.bytedance.com/en/blog', { articlePath: /^\/en\/blog\/.+/ }),
  models('seed-models', 'ByteDance Seed', 'ByteDance-Seed'),
  { id: 'artificial-analysis', name: 'Artificial Analysis', kind: 'evaluation', adapter: 'page', url: 'https://artificialanalysis.ai/articles', articlePath: /^\/articles\/.+/ },
  { id: 'arena', name: 'Arena', kind: 'evaluation', adapter: 'page', url: 'https://arena.ai/blog/', articlePath: /^\/blog\/.+/ },
  { id: 'metr', name: 'METR', kind: 'evaluation', adapter: 'page', url: 'https://metr.org/blog/', articlePath: /^\/blog\/\d{4}-\d{2}-\d{2}-.+/ },
  { id: 'reuters', name: 'Reuters', kind: 'news', adapter: 'page', url: 'https://www.reuters.com/technology/artificial-intelligence/', articlePath: /-\d{4}-\d{2}-\d{2}\/?$/, access: 'may be paywalled' },
  { id: 'ap', name: 'Associated Press', kind: 'news', adapter: 'page', url: 'https://apnews.com/hub/artificial-intelligence', articlePath: /^\/article\// },
  { id: 'ars', name: 'Ars Technica', kind: 'news', adapter: 'feed', url: 'https://arstechnica.com/tag/artificial-intelligence/feed/' },
  { id: 'mit-tr', name: 'MIT Technology Review', kind: 'news', adapter: 'feed', url: 'https://www.technologyreview.com/feed/', access: 'may be paywalled' },
  { id: 'epoch', name: 'Epoch AI', kind: 'analysis', adapter: 'page', url: 'https://epoch.ai/publications', articlePath: /^\/(?:publications|data-insights)\/.+/ },
  { id: 'willison', name: 'Simon Willison', kind: 'analysis', adapter: 'feed', url: 'https://simonwillison.net/atom/everything/' },
  { id: 'import-ai', name: 'Import AI', kind: 'analysis', adapter: 'feed', url: 'https://importai.substack.com/feed' },
  { id: 'ai-weekly', name: 'AI Weekly', kind: 'discovery', adapter: 'feed', url: 'https://aiweekly.co/feed' },
  { id: 'techmeme', name: 'Techmeme', kind: 'discovery', adapter: 'feed', url: 'https://techmeme.com/feed.xml', hosts: ['www.techmeme.com'] },
];

export const hostKey = (id: string) => id.replace(/^www\./, '').toLowerCase();
export function allowedHost(source: Source, url: URL): boolean {
  return [new URL(source.url).hostname, ...(source.hosts ?? [])].map(hostKey).includes(hostKey(url.hostname));
}
