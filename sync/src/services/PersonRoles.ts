import { PersonRole } from '../types.js';

/** TMDB crew jobs that make a person worth listing in the people directory. */
export const PERSON_CREW_JOBS = [
  'Director',
  'Writer',
  'Screenplay',
  'Story',
  'Producer',
  'Executive Producer',
  'Original Music Composer',
  'Director of Photography',
  'Editor'
] as const;

const ROLE_FOR_CREW_JOB: Record<string, PersonRole> = {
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

export const PERSON_ROLE_ORDER: PersonRole[] = [
  'acting',
  'directing',
  'writing',
  'production',
  'sound',
  'camera',
  'editing'
];

export function roleForCrewJob(job: string | null | undefined): PersonRole | null {
  if (!job) return null;
  return ROLE_FOR_CREW_JOB[job] ?? null;
}
