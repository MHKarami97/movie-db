import { describe, it, expect } from 'vitest';
import { PeopleIndexBuilder, PERSON_SHARD_SIZE } from '../src/services/PeopleIndexBuilder.js';
import { TitleDetail } from '../src/types.js';

function makeTitle(overrides: Partial<TitleDetail>): TitleDetail {
  return {
    id: 1,
    type: 'movie',
    title: 'Test Movie',
    originalTitle: 'Test Movie',
    overview: '',
    tagline: '',
    runtime: null,
    status: 'Released',
    genres: [],
    countries: [],
    languages: [],
    companies: [],
    keywords: [],
    cast: [],
    videos: [],
    releaseDates: {},
    watchProviders: {},
    externalIds: {},
    translations: {},
    theatricalDate: null,
    digitalDate: null,
    gapDays: null,
    regionGaps: {},
    posterPath: null,
    backdropPath: null,
    rating: 0,
    voteCount: 0,
    fetchedAt: 0,
    ...overrides
  };
}

describe('PeopleIndexBuilder', () => {
  const titles: TitleDetail[] = [
    makeTitle({
      id: 10,
      type: 'movie',
      title: 'Alpha',
      originalTitle: 'Alpha',
      theatricalDate: '2020-05-01',
      rating: 8,
      voteCount: 100,
      popularity: 50,
      genres: [{ id: 28, name: 'Action' }],
      cast: [
        { id: 10001, name: 'Actor One', character: 'Hero', profilePath: '/a1.jpg' },
        { id: 10001, name: 'Actor One', character: 'Flashback Hero', profilePath: null }
      ],
      crew: [
        { id: 10001, name: 'Actor One', job: 'Director', profilePath: null },
        { id: 20002, name: 'Crew Two', job: 'Producer', profilePath: '/c2.jpg' },
        { id: 30003, name: 'Ignored Job', job: 'Caterer', profilePath: null }
      ]
    }),
    makeTitle({
      id: 20,
      type: 'tv',
      title: 'Beta Series',
      originalTitle: 'Beta Series',
      digitalDate: '2018-01-10',
      rating: 6,
      voteCount: 40,
      popularity: 10,
      genres: [{ id: 18, name: 'Drama' }, { id: 28, name: 'Action' }],
      cast: [{ id: 10001, name: 'Actor One', character: 'Guest', profilePath: '/a1.jpg' }]
    })
  ];

  const result = PeopleIndexBuilder.build(titles, '2026-01-01T00:00:00.000Z');

  it('merges cast and crew credits per person and title', () => {
    const detail = result.shards[String(Math.floor(10001 / PERSON_SHARD_SIZE))][10001];
    expect(detail).toBeDefined();
    expect(detail.roles).toEqual(['acting', 'directing']);
    expect(detail.credits).toHaveLength(2);
    expect(detail.credits[0].title).toBe('Alpha');
    expect(detail.credits[0].characters).toEqual(['Hero', 'Flashback Hero']);
    expect(detail.credits[0].jobs).toEqual(['Director']);
    expect(detail.credits[1].type).toBe('tv');
  });

  it('drops crew jobs that are not part of the people taxonomy', () => {
    const allIds = Object.values(result.shards).flatMap((shard) => Object.keys(shard));
    expect(allIds).not.toContain('30003');
  });

  it('computes index stats, popularity and sorting', () => {
    expect(result.index.version).toBe(1);
    expect(result.index.generatedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(result.index.people.map((p) => p.id)).toEqual([10001, 20002]);

    const actor = result.index.people.find((p) => p.id === 10001)!;
    expect(actor.movieCount).toBe(1);
    expect(actor.tvCount).toBe(1);
    expect(actor.creditCount).toBe(2);
    expect(actor.yearFrom).toBe(2018);
    expect(actor.yearTo).toBe(2020);
    expect(actor.rating).toBe(7);
    expect(actor.popularity).toBe(50);
    expect(actor.genres).toEqual([18, 28]);
    expect(actor.profilePath).toBe('/a1.jpg');
  });

  it('collects sorted genre dictionary', () => {
    expect(result.genres).toEqual([
      { id: 28, name: 'Action' },
      { id: 18, name: 'Drama' }
    ]);
  });

  it('places people into shards of 10000 ids', () => {
    const expectedBucket = String(Math.floor(10001 / 10000));
    expect(result.shards[expectedBucket][10001]).toBeDefined();
    expect(result.shards[String(Math.floor(20002 / 10000))][20002]).toBeDefined();
  });
});
