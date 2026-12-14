import { JsonLocalStorage } from './JsonLocalStorage.js';
import { ListRepository } from './ListRepository.js';
import { PollRepository } from './PollRepository.js';
import { AnalysisRepository } from './AnalysisRepository.js';
import { readStoredProfile, writeStoredProfile } from './ProfileStorage.js';
import { UserProfile } from '../types/index.js';

/**
 * A single backup file for all local user data:
 * favorites, custom lists, private poll entries, the profile name and the
 * seen/rating marks of the analysis section.
 *
 * Version 1 files (lists only) and version 2 files (lists + poll + profile)
 * are still accepted.
 */
export class BackupService {
  constructor(
    private readonly listRepo = new ListRepository(),
    private readonly pollRepo = new PollRepository(),
    private readonly storage = new JsonLocalStorage(),
    private readonly analysisRepo = new AnalysisRepository()
  ) {}

  public async exportBackup(): Promise<string> {
    const [favorites, customLists, pollEntries, analysisEntries] = await Promise.all([
      this.listRepo.getFavorites(),
      this.listRepo.getCustomLists(),
      this.pollRepo.getAll(),
      this.analysisRepo.getAll()
    ]);

    const backup = {
      version: 3,
      exportedAt: new Date().toISOString(),
      profile: readStoredProfile(this.storage),
      favorites,
      customLists,
      pollEntries,
      analysisEntries
    };

    return JSON.stringify(backup, null, 2);
  }

  public async importBackup(jsonString: string): Promise<void> {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(jsonString) as Record<string, unknown>;
    } catch {
      throw new Error('فایل انتخاب‌شده یک JSON معتبر نیست.');
    }

    if (!parsed || (parsed.version !== 1 && parsed.version !== 2 && parsed.version !== 3)) {
      throw new Error('فایل پشتیبان نامعتبر یا ناسازگار است.');
    }

    // Reuse the existing list importer (it validates v1, v2 and v3).
    await this.listRepo.importBackup(jsonString);

    if (parsed.version === 2 || parsed.version === 3) {
      await this.pollRepo.importEntries(parsed.pollEntries);

      const profile = parsed.profile as Partial<UserProfile> | undefined;
      if (profile && typeof profile.name === 'string') {
        writeStoredProfile({ name: profile.name }, this.storage);
      }
    }

    if (parsed.version === 3) {
      await this.analysisRepo.importEntries(parsed.analysisEntries);
    }
  }
}
