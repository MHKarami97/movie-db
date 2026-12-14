import { openDB, IDBPDatabase } from 'idb';

/**
 * Single IndexedDB connection shared by lists and poll entries. Keeping one
 * version here avoids the "VersionError" that happens when two repositories
 * open the same database with different version numbers.
 */
const DB_NAME = 'movie_db_user_data';
const DB_VERSION = 3;

let dbPromise: Promise<IDBPDatabase> | null = null;

export function openUserDatabase(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('favorites')) {
          db.createObjectStore('favorites', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('custom_lists')) {
          db.createObjectStore('custom_lists', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('poll_entries')) {
          db.createObjectStore('poll_entries', { keyPath: 'key' });
        }
        // v3: seen / rating marks for the YouTube analysis section.
        if (!db.objectStoreNames.contains('analysis_entries')) {
          db.createObjectStore('analysis_entries', { keyPath: 'key' });
        }
      }
    });
  }
  return dbPromise;
}
