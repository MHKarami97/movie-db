import * as fs from 'node:fs';
import * as path from 'node:path';
import { TrailerStatsFile } from '../types.js';
import { JsonStore } from './JsonStore.js';

export class StatsStore {
  private readonly dataDir: string;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
  }

  public getFilePath(): string {
    return path.join(this.dataDir, 'stats', 'trailers.json');
  }

  public read(): TrailerStatsFile | null {
    const filePath = this.getFilePath();
    if (!fs.existsSync(filePath)) return null;

    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as TrailerStatsFile;
      if (!parsed || typeof parsed !== 'object' || typeof parsed.entries !== 'object' || parsed.entries === null) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  /**
   * Writes the stats file atomically so a killed run never leaves a truncated
   * JSON behind. Returns true when the content actually changed.
   */
  public write(file: TrailerStatsFile): boolean {
    const filePath = this.getFilePath();
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const content = JsonStore.stableStringify(file);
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
      // Windows can refuse to replace an existing file while another process
      // holds it open; fall back to an in-place write.
      fs.writeFileSync(filePath, content);
      fs.rmSync(tmpPath, { force: true });
    }
    return true;
  }
}
