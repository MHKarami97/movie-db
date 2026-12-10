import * as path from 'node:path';
import { TrailerStatsJob } from './services/TrailerStatsJob.js';

export interface RunTrailerStatsOptions {
  dataDir?: string;
  now?: Date;
  dryRun?: boolean;
}

export async function runTrailerStats(options?: RunTrailerStatsOptions): Promise<void> {
  const dataDir = options?.dataDir || path.resolve(process.cwd(), '../data-branch');
  const dryRun = options?.dryRun ?? process.argv.includes('--dry-run');

  console.log(`[trailer-stats] Data directory: ${dataDir}`);
  if (dryRun) console.log('[trailer-stats] DRY RUN: no file will be written and no request is sent.');

  const job = new TrailerStatsJob({ dataDir, now: options?.now, dryRun });
  const result = await job.run();

  console.log(
    `[trailer-stats] Summary: entries=${Object.keys(result.file.entries).length} ` +
      `fetched=${result.fetched} kept=${result.kept} failed=${result.failed} ` +
      `written=${result.written}${result.circuitOpen ? ' (rate limited)' : ''}`
  );
}

const entryArg = (process.argv[1] ?? '').replace(/\\/g, '/');
const isDirectCall = entryArg.endsWith('dist/stats.js') || entryArg.endsWith('src/stats.ts');
if (isDirectCall) {
  runTrailerStats().catch((err) => {
    console.error('[trailer-stats] Fatal error:', err);
    process.exit(1);
  });
}
