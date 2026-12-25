/* eslint-disable @typescript-eslint/no-explicit-any */

export type WorkerPersonRole =
  | 'acting'
  | 'directing'
  | 'writing'
  | 'production'
  | 'sound'
  | 'camera'
  | 'editing';

const ROLE_FOR_CREW_JOB: Record<string, WorkerPersonRole> = {
  Director: 'directing',
  Writer: 'writing',
  Screenplay: 'writing',
  Story: 'writing',
  Creator: 'writing',
  Producer: 'production',
  'Executive Producer': 'production',
  'Original Music Composer': 'sound',
  'Director of Photography': 'camera',
  Editor: 'editing'
};

const PERSON_ROLE_ORDER: WorkerPersonRole[] = [
  'acting',
  'directing',
  'writing',
  'production',
  'sound',
  'camera',
  'editing'
];

export const PERSON_CREW_JOBS = new Set([
  'Director',
  'Writer',
  'Screenplay',
  'Story',
  'Producer',
  'Executive Producer',
  'Original Music Composer',
  'Director of Photography',
  'Editor'
]);

export function roleForCrewJob(job: unknown): WorkerPersonRole | null {
  if (typeof job !== 'string' || !job) return null;
  return ROLE_FOR_CREW_JOB[job] ?? null;
}

function roundOne(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function extractCrew(crew: any, createdBy?: any): any[] {
  const seen = new Set<string>();
  const result: any[] = [];
  const add = (member: any): void => {
    if (!member || typeof member.id !== 'number' || !member.job) return;
    const key = `${member.id}-${member.job}`;
    if (seen.has(key)) return;
    seen.add(key);
    result.push({
      id: member.id,
      name: member.name || '',
      job: member.job,
      profilePath: member.profile_path || null
    });
  };

  if (Array.isArray(crew)) {
    for (const member of crew) {
      if (!member || !PERSON_CREW_JOBS.has(member.job)) continue;
      add(member);
    }
  }

  if (Array.isArray(createdBy)) {
    for (const creator of createdBy) {
      if (!creator || typeof creator.id !== 'number') continue;
      add({
        id: creator.id,
        name: creator.name || '',
        job: 'Creator',
        profile_path: creator.profile_path || null
      });
    }
  }

  return result;
}

export function mapSearchPerson(item: any): any {
  const knownFor = (Array.isArray(item?.known_for) ? item.known_for : [])
    .filter((m: any) => m && (m.media_type === 'movie' || m.media_type === 'tv'))
    .map((m: any) => ({
      type: m.media_type,
      id: m.id,
      title: m.title || m.name || m.original_title || m.original_name || '',
      posterPath: m.poster_path || null
    }));

  return {
    id: item.id,
    name: item.name || '',
    profilePath: item.profile_path || null,
    knownForDepartment: item.known_for_department || undefined,
    popularity: typeof item.popularity === 'number' ? roundOne(item.popularity) : 0,
    gender: typeof item.gender === 'number' ? item.gender : undefined,
    knownFor
  };
}

export function normalizePersonDetail(raw: any): any {
  const translations: any[] = Array.isArray(raw.translations?.translations)
    ? raw.translations.translations
    : [];
  const faTranslation = translations.find((t) => t?.iso_639_1 === 'fa');
  const faBiography =
    typeof faTranslation?.data?.biography === 'string'
      ? faTranslation.data.biography.trim()
      : '';
  const biography = faBiography || asString(raw.biography);

  const roles = new Set<WorkerPersonRole>();
  const creditMap = new Map<string, any>();

  const titleFields = (item: any): any => {
    const dateRaw = item.release_date || item.first_air_date || '';
    const releaseDate = typeof dateRaw === 'string' ? dateRaw.split('T')[0] : '';
    const year = releaseDate ? parseInt(releaseDate.substring(0, 4), 10) || 0 : 0;
    return {
      id: item.id,
      type: item.media_type,
      title: item.title || item.name || item.original_title || item.original_name || '',
      originalTitle: item.original_title || item.original_name || '',
      posterPath: item.poster_path || null,
      year,
      releaseDate,
      rating: typeof item.vote_average === 'number' ? roundOne(item.vote_average) : 0,
      voteCount: typeof item.vote_count === 'number' ? item.vote_count : 0,
      genres: Array.isArray(item.genre_ids)
        ? item.genre_ids.filter((id: unknown) => typeof id === 'number')
        : []
    };
  };

  const ensureCredit = (item: any): any | null => {
    if (!item || typeof item.id !== 'number') return null;
    if (item.media_type !== 'movie' && item.media_type !== 'tv') return null;
    const key = `${item.media_type}-${item.id}`;
    let credit = creditMap.get(key);
    if (!credit) {
      credit = titleFields(item);
      creditMap.set(key, credit);
    }
    return credit;
  };

  const combined = raw.combined_credits || {};

  if (Array.isArray(combined.cast)) {
    for (const item of combined.cast) {
      const credit = ensureCredit(item);
      if (!credit) continue;
      roles.add('acting');
      const character = asString(item.character);
      if (character) {
        const characters = credit.characters ?? [];
        if (!characters.includes(character)) characters.push(character);
        credit.characters = characters;
      }
    }
  }

  if (Array.isArray(combined.crew)) {
    for (const item of combined.crew) {
      const role = roleForCrewJob(item?.job);
      if (!role) continue;
      const credit = ensureCredit(item);
      if (!credit) continue;
      roles.add(role);
      const jobs = credit.jobs ?? [];
      if (!jobs.includes(item.job)) jobs.push(item.job);
      credit.jobs = jobs;
    }
  }

  const credits = Array.from(creditMap.values()).sort((a, b) => {
    if (a.year !== b.year) {
      if (a.year === 0) return 1;
      if (b.year === 0) return -1;
      return b.year - a.year;
    }
    if (a.title !== b.title) return a.title.localeCompare(b.title);
    return a.id - b.id;
  });

  const external = raw.external_ids || {};
  const externalIds: any = {
    imdbId: external.imdb_id || raw.imdb_id || undefined,
    wikidataId: external.wikidata_id || undefined,
    facebookId: external.facebook_id || undefined,
    instagramId: external.instagram_id || undefined,
    twitterId: external.twitter_id || undefined
  };
  for (const key of Object.keys(externalIds)) {
    if (!externalIds[key]) delete externalIds[key];
  }

  const detail: any = {
    id: raw.id,
    name: raw.name || '',
    profilePath: raw.profile_path || null,
    roles: PERSON_ROLE_ORDER.filter((role) => roles.has(role)),
    popularity: typeof raw.popularity === 'number' ? roundOne(raw.popularity) : 0,
    credits,
    externalIds
  };

  if (raw.original_name) detail.originalName = raw.original_name;
  if (typeof raw.gender === 'number') detail.gender = raw.gender;
  if (raw.known_for_department) detail.knownForDepartment = raw.known_for_department;
  if (raw.birthday) detail.birthday = raw.birthday;
  if (raw.deathday) detail.deathday = raw.deathday;
  if (raw.place_of_birth) detail.placeOfBirth = raw.place_of_birth;
  if (biography) detail.biography = biography;
  if (raw.homepage) detail.homepage = raw.homepage;
  if (Array.isArray(raw.also_known_as) && raw.also_known_as.length > 0) {
    detail.alsoKnownAs = raw.also_known_as
      .filter((name: unknown): name is string => typeof name === 'string' && name.trim() !== '')
      .slice(0, 10);
  }

  return detail;
}
