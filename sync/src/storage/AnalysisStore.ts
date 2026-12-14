import * as fs from 'node:fs';
import * as path from 'node:path';
import { AnalysisChannelFile, AnalysisIndexFile } from '../types.js';
import { JsonStore } from './JsonStore.js';

const SAFE_SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function isSafeAnalysisSlug(slug: string): boolean {
  return SAFE_SLUG.test(slug);
}

/**
 * Storage for the analysis section:
 *  - `analysis/<slug>.json` one file per channel,
 *  - `analysis/channels.json` the index the app uses for the channel tabs.
 *
 * Files are written atomically and only when their content changed, so a
 * 12-hour run with no new uploads leaves the data branch untouched.
 */
export class AnalysisStore {
  private readonly analysisDir: string;

  constructor(dataDir: string) {
    this.analysisDir = path.join(dataDir, 'analysis');
  }

  public getChannelPath(slug: string): string {
    if (!isSafeAnalysisSlug(slug)) {
      throw new Error(`Invalid analysis channel slug: ${slug}`);
    }
    return path.join(this.analysisDir, `${slug}.json`);
  }

  public getIndexPath(): string {
    return path.join(this.analysisDir, 'channels.json');
  }

  public readChannel(slug: string): AnalysisChannelFile | null {
    if (!isSafeAnalysisSlug(slug)) return null;
    const filePath = this.getChannelPath(slug);
    if (!fs.existsSync(filePath)) return null;

    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as AnalysisChannelFile;
      if (!parsed || !parsed.channel || !Array.isArray(parsed.videos)) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  public readIndex(): AnalysisIndexFile | null {
    const filePath = this.getIndexPath();
    if (!fs.existsSync(filePath)) return null;

    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as AnalysisIndexFile;
      if (!parsed || !Array.isArray(parsed.channels)) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  public writeChannel(slug: string, file: AnalysisChannelFile): boolean {
    return this.writeJson(this.getChannelPath(slug), file);
  }

  public writeIndex(index: AnalysisIndexFile): boolean {
    return this.writeJson(this.getIndexPath(), index);
  }

  private writeJson(filePath: string, value: unknown): boolean {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const content = JsonStore.stableStringify(value);
    if (fs.existsSync(filePath)) {
      try {
        if (fs.readFileSync(filePath, 'utf-8') === content) return false;
      } catch {
        // Fall through and overwrite.
      }
    }

    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, content);
    try {
      fs.renameSync(tmpPath, filePath);
    } catch {
      // Windows can refuse to replace a file that is temporarily locked.
      fs.writeFileSync(filePath, content);
      fs.rmSync(tmpPath, { force: true });
    }
    return true;
  }
}
