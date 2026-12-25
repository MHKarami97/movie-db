import { describe, it, expect } from 'vitest';
import {
  countActiveCreditFilters,
  countActivePeopleFilters,
  createDefaultCreditFilters,
  createDefaultPeopleFilters,
  describeCreditRoles,
  filterAndSortCredits,
  filterAndSortPeople,
  getDepartmentLabel,
  getJobLabel
} from '../src/services/PeopleFilters.js';
import { PersonCredit, PersonIndexEntry } from '../src/types/index.js';

const people: PersonIndexEntry[] = [
  {
    id: 1,
    name: 'تیموتی شالامه',
    profilePath: null,
    roles: ['acting'],
    popularity: 90,
    creditCount: 5,
    movieCount: 4,
    tvCount: 1,
    yearFrom: 2014,
    yearTo: 2024,
    rating: 8.1,
    genres: [28, 878]
  },
  {
    id: 2,
    name: 'دنی ویلنوو',
    profilePath: null,
    roles: ['directing', 'writing', 'production'],
    popularity: 40,
    creditCount: 12,
    movieCount: 10,
    tvCount: 2,
    yearFrom: 1998,
    yearTo: 2024,
    rating: 7.4,
    genres: [18, 878]
  },
  {
    id: 3,
    name: 'Hans Zimmer',
    profilePath: null,
    roles: ['sound'],
    popularity: 55,
    creditCount: 3,
    movieCount: 3,
    tvCount: 0,
    yearFrom: 2020,
    yearTo: 2023,
    rating: 6.5,
    genres: [12]
  }
];

describe('PeopleFilters', () => {
  it('filters people by normalized Persian query', () => {
    const filters = { ...createDefaultPeopleFilters(), query: 'شالامه' };
    expect(filterAndSortPeople(people, filters).map((p) => p.id)).toEqual([1]);

    // Arabic yeh in the query must still match the Persian yeh in the stored name
    const arabic = { ...createDefaultPeopleFilters(), query: 'تيموتي' };
    expect(filterAndSortPeople(people, arabic).map((p) => p.id)).toEqual([1]);
    expect(
      filterAndSortPeople(
        [{ ...people[0], name: 'تيموتي شالامه' }],
        arabic
      ).map((p) => p.id)
    ).toEqual([1]);
  });

  it('filters people by role, type, genre and rating', () => {
    expect(
      filterAndSortPeople(people, { ...createDefaultPeopleFilters(), role: 'directing' }).map((p) => p.id)
    ).toEqual([2]);
    expect(
      filterAndSortPeople(people, { ...createDefaultPeopleFilters(), type: 'tv' }).map((p) => p.id)
    ).toEqual([1, 2]);
    expect(
      filterAndSortPeople(people, { ...createDefaultPeopleFilters(), type: 'movie' }).map((p) => p.id)
    ).toEqual([1, 3, 2]);
    expect(
      filterAndSortPeople(people, { ...createDefaultPeopleFilters(), genreId: 12 }).map((p) => p.id)
    ).toEqual([3]);
    expect(
      filterAndSortPeople(people, { ...createDefaultPeopleFilters(), minRating: 8 }).map((p) => p.id)
    ).toEqual([1]);
  });

  it('sorts people by popularity, credits, rating, newest and name', () => {
    expect(filterAndSortPeople(people, createDefaultPeopleFilters()).map((p) => p.id)).toEqual([1, 3, 2]);
    expect(
      filterAndSortPeople(people, { ...createDefaultPeopleFilters(), sort: 'credits' }).map((p) => p.id)
    ).toEqual([2, 1, 3]);
    expect(
      filterAndSortPeople(people, { ...createDefaultPeopleFilters(), sort: 'rating' }).map((p) => p.id)
    ).toEqual([1, 2, 3]);
    expect(
      filterAndSortPeople(people, { ...createDefaultPeopleFilters(), sort: 'newest' }).map((p) => p.id)
    ).toEqual([1, 2, 3]);
  });

  it('counts active filters', () => {
    expect(countActivePeopleFilters(createDefaultPeopleFilters())).toBe(0);
    expect(
      countActivePeopleFilters({
        query: 'x',
        role: 'acting',
        type: 'movie',
        genreId: 28,
        minRating: 7,
        sort: 'name'
      })
    ).toBe(5);
    expect(countActiveCreditFilters(createDefaultCreditFilters())).toBe(0);
    expect(
      countActiveCreditFilters({
        query: 'x',
        type: 'tv',
        genreId: 18,
        minRating: 6,
        sort: 'rating_desc'
      })
    ).toBe(4);
  });
});

describe('Credit filters', () => {
  const credits: PersonCredit[] = [
    {
      id: 10,
      type: 'movie',
      title: 'Dune',
      originalTitle: 'Dune',
      posterPath: null,
      year: 2021,
      releaseDate: '2021-01-01',
      rating: 8.0,
      voteCount: 100,
      genres: [878],
      characters: ['Paul'],
      jobs: ['Director']
    },
    {
      id: 20,
      type: 'tv',
      title: 'Show',
      originalTitle: 'Show',
      posterPath: null,
      year: 2018,
      releaseDate: '2018-01-01',
      rating: 7.0,
      voteCount: 50,
      genres: [18],
      jobs: ['Producer']
    },
    {
      id: 30,
      type: 'movie',
      title: 'Empty Year',
      originalTitle: 'Empty Year',
      posterPath: null,
      year: 0,
      releaseDate: '',
      rating: 9.0,
      voteCount: 10,
      genres: [28]
    }
  ];

  it('filters credits by title, type, genre and rating', () => {
    expect(
      filterAndSortCredits(credits, { ...createDefaultCreditFilters(), query: 'dune' }).map((c) => c.id)
    ).toEqual([10]);
    expect(
      filterAndSortCredits(credits, { ...createDefaultCreditFilters(), query: 'Paul' }).map((c) => c.id)
    ).toEqual([10]);
    expect(
      filterAndSortCredits(credits, { ...createDefaultCreditFilters(), type: 'tv' }).map((c) => c.id)
    ).toEqual([20]);
    expect(
      filterAndSortCredits(credits, { ...createDefaultCreditFilters(), genreId: 28 }).map((c) => c.id)
    ).toEqual([30]);
    expect(
      filterAndSortCredits(credits, { ...createDefaultCreditFilters(), minRating: 8 }).map((c) => c.id)
    ).toEqual([10, 30]);
  });

  it('sorts credits with unknown years last', () => {
    expect(filterAndSortCredits(credits, createDefaultCreditFilters()).map((c) => c.id)).toEqual([10, 20, 30]);
    expect(
      filterAndSortCredits(credits, { ...createDefaultCreditFilters(), sort: 'year_asc' }).map((c) => c.id)
    ).toEqual([20, 10, 30]);
    expect(
      filterAndSortCredits(credits, { ...createDefaultCreditFilters(), sort: 'rating_desc' }).map((c) => c.id)
    ).toEqual([30, 10, 20]);
    expect(
      filterAndSortCredits(credits, { ...createDefaultCreditFilters(), sort: 'title_asc' }).map((c) => c.id)
    ).toEqual([10, 30, 20]);
  });

  it('describes job roles and departments in Persian', () => {
    expect(getJobLabel('Director')).toBe('کارگردان');
    expect(getJobLabel('Unknown Job')).toBe('Unknown Job');
    expect(getDepartmentLabel('Acting')).toBe('بازیگر');
    expect(getDepartmentLabel('Camera')).toBe('فیلم‌بردار');
    expect(getDepartmentLabel('Other')).toBe('Other');
    expect(describeCreditRoles(credits[0])).toBe('در نقش Paul • کارگردان');
    expect(describeCreditRoles(credits[1])).toBe('تهیه‌کننده');
  });
});
