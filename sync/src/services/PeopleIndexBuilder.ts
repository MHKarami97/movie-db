import {
  PersonCredit,
  PersonDetail,
  PersonIndexEntry,
  PersonIndexFile,
  PersonRole,
  TitleDetail
} from '../types.js';
import { PERSON_ROLE_ORDER, roleForCrewJob } from './PersonRoles.js';

export const PERSON_SHARD_SIZE = 10000;

export interface PeopleBuildResult {
  index: PersonIndexFile;
  genres: { id: number; name: string }[];
  shards: Record<string, Record<number, PersonDetail>>;
}

interface PersonAccumulator {
  id: number;
  name: string;
  profilePath: string | null;
  roles: Set<PersonRole>;
  popularity: number;
  credits: Map<string, PersonCredit>;
}

export class PeopleIndexBuilder {
  public static build(
    titles: TitleDetail[],
    generatedAt = new Date().toISOString()
  ): PeopleBuildResult {
    const genreMap = new Map<number, string>();
    const people = new Map<number, PersonAccumulator>();

    const ensurePerson = (
      id: number,
      name: string,
      profilePath: string | null
    ): PersonAccumulator => {
      let person = people.get(id);
      if (!person) {
        person = {
          id,
          name: name || '',
          profilePath: profilePath || null,
          roles: new Set<PersonRole>(),
          popularity: 0,
          credits: new Map<string, PersonCredit>()
        };
        people.set(id, person);
      } else {
        if (!person.name && name) person.name = name;
        if (!person.profilePath && profilePath) person.profilePath = profilePath;
      }
      return person;
    };

    const ensureCredit = (
      person: PersonAccumulator,
      title: TitleDetail,
      base: Omit<PersonCredit, 'characters' | 'jobs'>
    ): PersonCredit => {
      const key = `${title.type}-${title.id}`;
      let credit = person.credits.get(key);
      if (!credit) {
        credit = { ...base };
        person.credits.set(key, credit);
      }
      return credit;
    };

    for (const title of titles) {
      for (const g of title.genres || []) {
        genreMap.set(g.id, g.name);
      }

      const releaseDate = title.theatricalDate || title.digitalDate || '';
      const year = releaseDate ? parseInt(releaseDate.substring(0, 4), 10) || 0 : 0;
      const base = {
        id: title.id,
        type: title.type,
        title: title.title || title.originalTitle || '',
        originalTitle: title.originalTitle || title.title || '',
        posterPath: title.posterPath || null,
        year,
        releaseDate,
        rating: title.rating || 0,
        voteCount: title.voteCount || 0,
        genres: (title.genres || []).map((g) => g.id)
      };
      const titlePopularity = typeof title.popularity === 'number' ? title.popularity : 0;

      for (const member of title.cast || []) {
        if (!member || !member.id) continue;
        const person = ensurePerson(member.id, member.name, member.profilePath);
        person.roles.add('acting');
        person.popularity = Math.max(person.popularity, titlePopularity);
        const credit = ensureCredit(person, title, base);
        if (member.character) {
          const characters = credit.characters ?? [];
          if (!characters.includes(member.character)) characters.push(member.character);
          credit.characters = characters;
        }
      }

      for (const member of title.crew || []) {
        if (!member || !member.id) continue;
        const role = roleForCrewJob(member.job);
        if (!role) continue;
        const person = ensurePerson(member.id, member.name, member.profilePath);
        person.roles.add(role);
        person.popularity = Math.max(person.popularity, titlePopularity);
        const credit = ensureCredit(person, title, base);
        const jobs = credit.jobs ?? [];
        if (member.job && !jobs.includes(member.job)) jobs.push(member.job);
        credit.jobs = jobs;
      }
    }

    const sortedGenres = Array.from(genreMap.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const index: PersonIndexEntry[] = [];
    const shards: Record<string, Record<number, PersonDetail>> = {};

    for (const person of people.values()) {
      const credits = Array.from(person.credits.values()).sort((a, b) => {
        if (a.year !== b.year) {
          if (a.year === 0) return 1;
          if (b.year === 0) return -1;
          return b.year - a.year;
        }
        if (a.title !== b.title) return a.title.localeCompare(b.title);
        return a.id - b.id;
      });

      const roles = PERSON_ROLE_ORDER.filter((role) => person.roles.has(role));
      const movieCount = credits.filter((c) => c.type === 'movie').length;
      const tvCount = credits.length - movieCount;
      const years = credits.map((c) => c.year).filter((y) => y > 0);
      const rated = credits.filter((c) => c.rating > 0);
      const avgRating =
        rated.length > 0
          ? Math.round(
              (rated.reduce((sum, c) => sum + c.rating, 0) / rated.length + Number.EPSILON) * 10
            ) / 10
          : 0;
      const genreIds = Array.from(new Set(credits.flatMap((c) => c.genres))).sort((a, b) => a - b);
      const popularity = Math.round((person.popularity + Number.EPSILON) * 10) / 10;

      index.push({
        id: person.id,
        name: person.name,
        profilePath: person.profilePath,
        roles,
        popularity,
        creditCount: credits.length,
        movieCount,
        tvCount,
        yearFrom: years.length > 0 ? Math.min(...years) : 0,
        yearTo: years.length > 0 ? Math.max(...years) : 0,
        rating: avgRating,
        genres: genreIds
      });

      const bucket = Math.floor(person.id / PERSON_SHARD_SIZE).toString();
      if (!shards[bucket]) shards[bucket] = {};
      shards[bucket][person.id] = {
        id: person.id,
        name: person.name,
        profilePath: person.profilePath,
        roles,
        popularity,
        credits
      };
    }

    index.sort((a, b) => {
      if (a.popularity !== b.popularity) return b.popularity - a.popularity;
      return a.name.localeCompare(b.name);
    });

    return {
      index: { version: 1, generatedAt, people: index },
      genres: sortedGenres,
      shards
    };
  }
}
