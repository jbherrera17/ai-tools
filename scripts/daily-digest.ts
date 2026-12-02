import { writeFile } from 'node:fs/promises';
import { generateAudit, generateEdition } from '../api/lib/digest/run.js';
import { editionMarkdown } from '../api/lib/digest/markdown.js';

async function main() {
  const isAudit = process.argv.includes('--audit');
  const json = process.argv.includes('--json');
  const outputFlag = process.argv.indexOf('--out');
  const output = outputFlag >= 0 ? process.argv[outputFlag + 1] : undefined;
  if (outputFlag >= 0 && !output) throw new Error('--out requires a path');
  const now = new Date();
  const result = isAudit ? await generateAudit(now) : (await generateEdition(now)).edition;
  const report = json || isAudit || !('stories' in result) ? JSON.stringify(result, null, 2) + '\n' :
    editionMarkdown(result, true);
  if (output) await writeFile(output, report, { encoding: 'utf8', flag: 'wx' });
  else process.stdout.write(report);
}

main().catch(e => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; });
