import {
  MediaType,
  PersonCredit,
  PersonIndexEntry,
  PersonRole
} from '../types/index.js';
import { PersianUtils } from './PersianUtils.js';

export type PeopleRoleFilter = 'all' | PersonRole;
export type PeopleTypeFilter = 'all' | MediaType;
export type PeopleSortKey = 'popularity' | 'credits' | 'rating' | 'name' | 'newest';
export type CreditSortKey = 'year_desc' | 'year_asc' | 'rating_desc' | 'title_asc';

export interface PeopleFilters {
  query: string;
  role: PeopleRoleFilter;
  type: PeopleTypeFilter;
  genreId: number | null;
  minRating: number;
  sort: PeopleSortKey;
}

export interface CreditFilters {
  query: string;
  type: PeopleTypeFilter;
  genreId: number | null;
  minRating: number;
  sort: CreditSortKey;
}

export const PERSON_ROLE_LABELS: Record<PersonRole, string> = {
  acting: 'بازیگر',
  directing: 'کارگردان',
  writing: 'نویسنده',
  production: 'تهیه‌کننده',
  sound: 'آهنگساز',
  camera: 'فیلم‌بردار',
  editing: 'تدوینگر'
};

export const PERSON_ROLE_FILTER_OPTIONS: { value: PeopleRoleFilter; label: string }[] = [
  { value: 'all', label: 'همه نقش‌ها' },
  { value: 'acting', label: PERSON_ROLE_LABELS.acting },
  { value: 'directing', label: PERSON_ROLE_LABELS.directing },
  { value: 'writing', label: PERSON_ROLE_LABELS.writing },
  { value: 'production', label: PERSON_ROLE_LABELS.production },
  { value: 'sound', label: PERSON_ROLE_LABELS.sound },
  { value: 'camera', label: PERSON_ROLE_LABELS.camera },
  { value: 'editing', label: PERSON_ROLE_LABELS.editing }
];

export const PEOPLE_SORT_OPTIONS: { value: PeopleSortKey; label: string }[] = [
  { value: 'popularity', label: 'محبوب‌ترین' },
  { value: 'credits', label: 'بیشترین آثار' },
  { value: 'rating', label: 'بهترین میانگین امتیاز' },
  { value: 'newest', label: 'تازه‌ترین آثار' },
  { value: 'name', label: 'نام (الفبا)' }
];

export const CREDIT_SORT_OPTIONS: { value: CreditSortKey; label: string }[] = [
  { value: 'year_desc', label: 'تازه‌ترین' },
  { value: 'year_asc', label: 'قدیمی‌ترین' },
  { value: 'rating_desc', label: 'بیشترین امتیاز' },
  { value: 'title_asc', label: 'عنوان (الفبا)' }
];

export const RATING_FILTER_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: 'همه' },
  { value: 6, label: '۶ به بالا' },
  { value: 7, label: '۷ به بالا' },
  { value: 8, label: '۸ به بالا' }
];

const CREW_JOB_LABELS: Record<string, string> = {
  Director: 'کارگردان',
  Writer: 'نویسنده',
  Screenplay: 'فیلم‌نامه‌نویس',
  Story: 'داستان',
  Creator: 'سازنده',
  Producer: 'تهیه‌کننده',
  'Executive Producer': 'تهیه‌کننده اجرایی',
  'Original Music Composer': 'آهنگساز',
  'Director of Photography': 'فیلم‌بردار',
  Editor: 'تدوینگر'
};

const DEPARTMENT_LABELS: Record<string, string> = {
  Acting: 'بازیگر',
  Directing: 'کارگردان',
  Writing: 'نویسنده',
  Production: 'تهیه‌کننده',
  Sound: 'آهنگساز',
  Camera: 'فیلم‌بردار',
  Editing: 'تدوینگر',
  Crew: 'عوامل',
  Creator: 'سازنده'
};

export function getJobLabel(job: string): string {
  return CREW_JOB_LABELS[job] ?? job;
}

export function getDepartmentLabel(department: string | undefined | null): string {
  if (!department) return '';
  return DEPARTMENT_LABELS[department] ?? department;
}

export function describeCreditRoles(credit: PersonCredit): string {
  const parts: string[] = [];
  if (credit.characters && credit.characters.length > 0) {
    parts.push(`در نقش ${credit.characters.join('، ')}`);
  }
  if (credit.jobs && credit.jobs.length > 0) {
    parts.push(Array.from(new Set(credit.jobs.map(getJobLabel))).join('، '));
  }
  return parts.join(' • ');
}

export function normalizeSearchText(value: string): string {
  return PersianUtils.normalizePersianText(PersianUtils.toEnglishDigits(value || ''));
}

export function createDefaultPeopleFilters(): PeopleFilters {
  return {
    query: '',
    role: 'all',
    type: 'all',
    genreId: null,
    minRating: 0,
    sort: 'popularity'
  };
}

export function createDefaultCreditFilters(): CreditFilters {
  return {
    query: '',
    type: 'all',
    genreId: null,
    minRating: 0,
    sort: 'year_desc'
  };
}

export function countActivePeopleFilters(filters: PeopleFilters): number {
  let count = 0;
  if (filters.role !== 'all') count++;
  if (filters.type !== 'all') count++;
  if (filters.genreId !== null) count++;
  if (filters.minRating > 0) count++;
  if (filters.sort !== 'popularity') count++;
  return count;
}

export function countActiveCreditFilters(filters: CreditFilters): number {
  let count = 0;
  if (filters.type !== 'all') count++;
  if (filters.genreId !== null) count++;
  if (filters.minRating > 0) count++;
  if (filters.sort !== 'year_desc') count++;
  return count;
}

export function filterAndSortPeople(
  people: PersonIndexEntry[],
  filters: PeopleFilters
): PersonIndexEntry[] {
  const query = normalizeSearchText(filters.query);

  const filtered = people.filter((person) => {
    if (query && !normalizeSearchText(person.name).includes(query)) return false;
    if (filters.role !== 'all' && !person.roles.includes(filters.role)) return false;
    if (filters.type === 'movie' && person.movieCount <= 0) return false;
    if (filters.type === 'tv' && person.tvCount <= 0) return false;
    if (filters.genreId !== null && !person.genres.includes(filters.genreId)) return false;
    if (filters.minRating > 0 && person.rating < filters.minRating) return false;
    return true;
  });

  const sorted = [...filtered];
  switch (filters.sort) {
    case 'credits':
      sorted.sort((a, b) => b.creditCount - a.creditCount || b.popularity - a.popularity);
      break;
    case 'rating':
      sorted.sort((a, b) => b.rating - a.rating || b.creditCount - a.creditCount);
      break;
    case 'name':
      sorted.sort((a, b) => a.name.localeCompare(b.name, 'fa'));
      break;
    case 'newest':
      sorted.sort((a, b) => b.yearTo - a.yearTo || b.popularity - a.popularity);
      break;
    case 'popularity':
    default:
      sorted.sort((a, b) => b.popularity - a.popularity || a.name.localeCompare(b.name, 'fa'));
      break;
  }
  return sorted;
}

export function filterAndSortCredits(
  credits: PersonCredit[],
  filters: CreditFilters
): PersonCredit[] {
  const query = normalizeSearchText(filters.query);

  const filtered = credits.filter((credit) => {
    if (query) {
      const haystack = [
        credit.title,
        credit.originalTitle,
        ...(credit.characters ?? []),
        ...(credit.jobs ?? [])
      ]
        .map((part) => normalizeSearchText(part || ''))
        .join(' ');
      if (!haystack.includes(query)) return false;
    }
    if (filters.type !== 'all' && credit.type !== filters.type) return false;
    if (filters.genreId !== null && !credit.genres.includes(filters.genreId)) return false;
    if (filters.minRating > 0 && credit.rating < filters.minRating) return false;
    return true;
  });

  const byYearDesc = (a: PersonCredit, b: PersonCredit): number => {
    if (a.year !== b.year) {
      if (a.year === 0) return 1;
      if (b.year === 0) return -1;
      return b.year - a.year;
    }
    return b.rating - a.rating || a.title.localeCompare(b.title, 'fa') || a.id - b.id;
  };

  const sorted = [...filtered];
  switch (filters.sort) {
    case 'year_asc':
      sorted.sort((a, b) => {
        if (a.year !== b.year) {
          if (a.year === 0) return 1;
          if (b.year === 0) return -1;
          return a.year - b.year;
        }
        return b.rating - a.rating || a.title.localeCompare(b.title, 'fa') || a.id - b.id;
      });
      break;
    case 'rating_desc':
      sorted.sort((a, b) => b.rating - a.rating || b.voteCount - a.voteCount || byYearDesc(a, b));
      break;
    case 'title_asc':
      sorted.sort((a, b) => a.title.localeCompare(b.title, 'fa') || byYearDesc(a, b));
      break;
    case 'year_desc':
    default:
      sorted.sort(byYearDesc);
      break;
  }
  return sorted;
}
