import * as path from 'node:path';
import { YoutubeAnalysisJob } from './services/YoutubeAnalysisJob.js';

export interface RunAnalysisOptions {
  dataDir?: string;
  now?: Date;
  dryRun?: boolean;
}

export async function runAnalysis(options?: RunAnalysisOptions): Promise<void> {
  const dataDir = options?.dataDir || path.resolve(process.cwd(), '../data-branch');
  const dryRun = options?.dryRun ?? process.argv.includes('--dry-run');

  console.log(`[analysis] Data directory: ${dataDir}`);
  if (dryRun) console.log('[analysis] DRY RUN: no file will be written and no request is sent.');

  const job = new YoutubeAnalysisJob({ dataDir, now: options?.now, dryRun });
  const result = await job.run();

  console.log(
    `[analysis] Summary: channels=${result.index.channels.length} added=${result.added} ` +
      `updated=${result.updated} failed=${result.failed} written=${result.written}`
  );
}

const entryArg = (process.argv[1] ?? '').replace(/\\/g, '/');
const isDirectCall = entryArg.endsWith('dist/analysis.js') || entryArg.endsWith('src/analysis.ts');
if (isDirectCall) {
  runAnalysis().catch((err) => {
    console.error('[analysis] Fatal error:', err);
    process.exit(1);
  });
}
