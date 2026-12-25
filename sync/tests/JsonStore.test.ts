import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { JsonStore } from '../src/storage/JsonStore.js';

describe('JsonStore Deterministic Serialization', () => {
  it('produces identical output regardless of object key order', () => {
    const objA = {
      z: 1,
      a: 'hello',
      nested: { b: 2, a: 1 },
      arr: [1, 2, { y: 10, x: 5 }]
    };

    const objB = {
      a: 'hello',
      nested: { a: 1, b: 2 },
      z: 1,
      arr: [1, 2, { x: 5, y: 10 }]
    };

    const jsonA = JsonStore.stableStringify(objA);
    const jsonB = JsonStore.stableStringify(objB);

    expect(jsonA).toBe(jsonB);
    expect(jsonA.endsWith('\n')).toBe(true);

    // Verify key ordering in string
    const parsedKeys = Object.keys(JSON.parse(jsonA));
    expect(parsedKeys).toEqual(['a', 'arr', 'nested', 'z']);
  });

  it('writes people index/genres/shards and cleans stale shards', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'movie-db-store-'));
    try {
      const store = new JsonStore(dir);
      store.ensureDirectories();
      store.writePeopleIndex({ version: 1, people: [] });
      store.writePeopleGenres([{ id: 28, name: 'Action' }]);
      store.writePersonShards({
        '1': {
          10001: {
            id: 10001,
            name: 'Actor One',
            profilePath: null,
            roles: ['acting'],
            popularity: 1,
            credits: []
          }
        },
        '2': { 20002: { id: 20002, name: 'Actor Two', profilePath: null, roles: ['acting'], popularity: 1, credits: [] } }
      });
      store.writePersonShards({ '1': { 10001: { id: 10001, name: 'Actor One', profilePath: null, roles: ['acting'], popularity: 1, credits: [] } } });

      expect(JSON.parse(fs.readFileSync(path.join(dir, 'people', 'index.json'), 'utf-8'))).toEqual({ version: 1, people: [] });
      expect(JSON.parse(fs.readFileSync(path.join(dir, 'people', 'genres.json'), 'utf-8'))).toEqual([{ id: 28, name: 'Action' }]);
      expect(fs.existsSync(path.join(dir, 'people', 'shards', '1.json'))).toBe(true);
      expect(fs.existsSync(path.join(dir, 'people', 'shards', '2.json'))).toBe(false);
      expect(fs.readFileSync(path.join(dir, 'people', 'shards', '1.json'), 'utf-8').trim().includes('\n')).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
