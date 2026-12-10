import { JsonLocalStorage } from './JsonLocalStorage.js';
import { UserProfile } from '../types/index.js';

export const PROFILE_STORAGE_KEY = 'user_profile_v1';
const MAX_NAME_LENGTH = 60;

function sanitizeName(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, MAX_NAME_LENGTH) : '';
}

export function readStoredProfile(storage = new JsonLocalStorage()): UserProfile {
  const raw = storage.read<Partial<UserProfile> | null>(PROFILE_STORAGE_KEY, null);
  return {
    name: sanitizeName(raw?.name),
    updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : undefined
  };
}

export function writeStoredProfile(
  profile: UserProfile,
  storage = new JsonLocalStorage()
): UserProfile {
  const safe: UserProfile = {
    name: sanitizeName(profile.name),
    updatedAt: Date.now()
  };
  storage.write(PROFILE_STORAGE_KEY, safe);
  return safe;
}
