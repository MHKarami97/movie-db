import { describe, expect, it } from 'vitest';
import { TrailerSelector } from '../src/services/TrailerSelector.js';
import { VideoItem } from '../src/types.js';

function video(partial: Partial<VideoItem> & { key: string }): VideoItem {
  return {
    key: partial.key,
    name: partial.name ?? 'Official Trailer',
    type: partial.type ?? 'Trailer',
    official: partial.official ?? true,
    language: partial.language,
    size: partial.size,
    publishedAt: partial.publishedAt
  };
}

describe('TrailerSelector', () => {
  it('prefers an official trailer over a teaser', () => {
    const selected = TrailerSelector.select(
      [
        video({ key: 'teaser', type: 'Teaser', name: 'Official Teaser', official: true }),
        video({ key: 'trailer', type: 'Trailer', name: 'Official Trailer', official: true })
      ],
      'en'
    );

    expect(selected?.key).toBe('trailer');
  });

  it('prefers the original language over English', () => {
    const selected = TrailerSelector.select(
      [
        video({ key: 'en', name: 'Official Trailer', language: 'en' }),
        video({ key: 'ja', name: 'Official Trailer', language: 'ja' })
      ],
      'ja'
    );

    expect(selected?.key).toBe('ja');
  });

  it('ignores clips, featurettes and interviews', () => {
    const selected = TrailerSelector.select(
      [
        video({ key: 'clip', type: 'Clip', name: 'Movie Clip' }),
        video({ key: 'featurette', type: 'Featurette', name: 'Behind the Scenes' }),
        video({ key: 'interview', type: 'Interview', name: 'Cast Interview' }),
        video({ key: 'real', name: 'Official Trailer', type: 'Trailer' })
      ],
      'en'
    );

    expect(selected?.key).toBe('real');
  });

  it('is deterministic regardless of input order', () => {
    const videos: VideoItem[] = [
      video({ key: 'a', name: 'Official Trailer', publishedAt: '2026-01-01' }),
      video({ key: 'b', name: 'Official Trailer', publishedAt: '2026-06-01' }),
      video({ key: 'c', name: 'Main Trailer', publishedAt: '2026-06-01' })
    ];

    const first = TrailerSelector.select(videos, 'en')?.key;
    const second = TrailerSelector.select([...videos].reverse(), 'en')?.key;
    const third = TrailerSelector.select([videos[2], videos[0], videos[1]], 'en')?.key;

    expect(first).toBe(second);
    expect(second).toBe(third);
    // "Official" beats "Main"; the newer upload breaks the remaining tie.
    expect(first).toBe('b');
  });

  it('breaks a full tie by video key so the result is stable', () => {
    const videos: VideoItem[] = [
      video({ key: 'zzz', name: 'Official Trailer', publishedAt: '2026-06-01' }),
      video({ key: 'aaa', name: 'Official Trailer', publishedAt: '2026-06-01' })
    ];

    expect(TrailerSelector.select(videos, 'en')?.key).toBe('aaa');
    expect(TrailerSelector.select([...videos].reverse(), 'en')?.key).toBe('aaa');
  });

  it('falls back to the newest teaser when there is no trailer', () => {
    const selected = TrailerSelector.select(
      [
        video({ key: 'old', type: 'Teaser', name: 'Teaser', publishedAt: '2025-01-01' }),
        video({ key: 'new', type: 'Teaser', name: 'Teaser', publishedAt: '2026-01-01' })
      ],
      'en'
    );

    expect(selected?.key).toBe('new');
  });

  it('returns null when only extras exist', () => {
    const selected = TrailerSelector.select(
      [
        video({ key: 'clip', type: 'Clip', name: 'Clip' }),
        video({ key: 'bloopers', type: 'Bloopers', name: 'Bloopers' })
      ],
      'en'
    );

    expect(selected).toBeNull();
  });

  it('works with legacy video records that have no language or size', () => {
    const selected = TrailerSelector.select(
      [{ key: 'legacy', name: 'Official Trailer', type: 'Trailer', official: true }],
      'en'
    );

    expect(selected).toMatchObject({ key: 'legacy', name: 'Official Trailer' });
  });
});
