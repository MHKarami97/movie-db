import { JsonLocalStorage } from './JsonLocalStorage.js';
import { ListRepository } from './ListRepository.js';
import { PollRepository } from './PollRepository.js';
import { readStoredProfile, writeStoredProfile } from './ProfileStorage.js';
import { UserProfile } from '../types/index.js';

/**
 * A single backup file for all local user data:
 * favorites, custom lists, private poll entries and the profile name.
 *
 * Version 1 files (lists only) are still accepted.
 */
export class BackupService {
  constructor(
    private readonly listRepo = new ListRepository(),
    private readonly pollRepo = new PollRepository(),
    private readonly storage = new JsonLocalStorage()
  ) {}

  public async exportBackup(): Promise<string> {
    const [favorites, customLists, pollEntries] = await Promise.all([
      this.listRepo.getFavorites(),
      this.listRepo.getCustomLists(),
      this.pollRepo.getAll()
    ]);

    const backup = {
      version: 2,
      exportedAt: new Date().toISOString(),
      profile: readStoredProfile(this.storage),
      favorites,
      customLists,
      pollEntries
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

    if (!parsed || (parsed.version !== 1 && parsed.version !== 2)) {
      throw new Error('فایل پشتیبان نامعتبر یا ناسازگار است.');
    }

    // Reuse the existing list importer (it validates v1 and v2).
    await this.listRepo.importBackup(jsonString);

    if (parsed.version === 2) {
      await this.pollRepo.importEntries(parsed.pollEntries);

      const profile = parsed.profile as Partial<UserProfile> | undefined;
      if (profile && typeof profile.name === 'string') {
        writeStoredProfile({ name: profile.name }, this.storage);
      }
    }
  }
}
