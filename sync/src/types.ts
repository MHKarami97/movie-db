export type MediaType = 'movie' | 'tv';

export interface KnownId {
  type: MediaType;
  id: number;
}

export interface CalendarItem {
  id: number;
  type: MediaType;
  title: string;
  originalTitle: string;
  date: string; // ISO YYYY-MM-DD
  releaseTypes: string[];
  posterPath: string | null;
  rating: number;
  voteCount: number;
  genreIds: number[];
  originalLanguage: string;
  countries: string[];
  providers: number[];
  hasTrailer: boolean;
  popularity?: number;
  /** OMDb / IMDb score (0..10), when available. */
  imdbRating?: number;
  /** Rotten Tomatoes Tomatometer (0..100), when available. */
  rtScore?: number;
  /** Metacritic Metascore (0..100), when available. */
  metascore?: number;
}

/**
 * Compact subset of the OMDb response. OMDb is used for scores and facts that
 * TMDB does not expose (RT, Metacritic, IMDb votes, awards, box office...).
 */
export interface TitleExtras {
  directors: string[];
  writers: string[];
  creators: string[];
  networks: string[];
  budget?: number;
  revenue?: number;
  homepage?: string;
  collection?: string;
  certification?: string;
  seasonsCount?: number;
  episodesCount?: number;
  lastAirDate?: string;
  backdrops: string[];
  posters: string[];
  reviews: { author: string; content: string; url: string }[];
  recommendations: { id: number; type: MediaType; title: string; posterPath: string | null }[];
}

export interface OmdbData {
  imdbId: string;
  rated?: string;
  released?: string;
  runtimeMinutes?: number;
  genres: string[];
  director?: string;
  writers: string[];
  actors: string[];
  plot?: string;
  awards?: string;
  imdbRating?: number;
  imdbVotes?: number;
  rtScore?: number;
  metascore?: number;
  boxOffice?: string;
  production?: string;
  year?: string;
  language?: string;
  country?: string;
  poster?: string;
  website?: string;
  dvd?: string;
  totalSeasons?: string;
  fetchedAt: number;
}

export interface RegionReleaseDates {
  premiere?: string;
  theatricalLimited?: string;
  theatrical?: string;
  digital?: string;
  physical?: string;
  tv?: string;
}

export interface ProviderItem {
  id: number;
  name: string;
  logoPath: string;
}

export interface RegionWatchProviders {
  link?: string;
  flatrate: ProviderItem[];
  rent: ProviderItem[];
  buy: ProviderItem[];
  free: ProviderItem[];
  ads: ProviderItem[];
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profilePath: string | null;
}

export interface CrewMember {
  id: number;
  name: string;
  job: string;
  profilePath: string | null;
}

export type PersonRole =
  | 'acting'
  | 'directing'
  | 'writing'
  | 'production'
  | 'sound'
  | 'camera'
  | 'editing';

export interface PersonCredit {
  id: number;
  type: MediaType;
  title: string;
  originalTitle: string;
  posterPath: string | null;
  year: number;
  releaseDate: string;
  rating: number;
  voteCount: number;
  genres: number[];
  characters?: string[];
  jobs?: string[];
}

export interface PersonDetail {
  id: number;
  name: string;
  profilePath: string | null;
  roles: PersonRole[];
  popularity: number;
  credits: PersonCredit[];
  originalName?: string;
  gender?: number;
  knownForDepartment?: string;
  birthday?: string;
  deathday?: string;
  placeOfBirth?: string;
  biography?: string;
  homepage?: string;
  alsoKnownAs?: string[];
  externalIds?: {
    imdbId?: string;
    wikidataId?: string;
    facebookId?: string;
    instagramId?: string;
    twitterId?: string;
  };
}

export interface PersonIndexEntry {
  id: number;
  name: string;
  profilePath: string | null;
  roles: PersonRole[];
  popularity: number;
  creditCount: number;
  movieCount: number;
  tvCount: number;
  yearFrom: number;
  yearTo: number;
  rating: number;
  genres: number[];
}

export interface PersonIndexFile {
  version: number;
  generatedAt?: string;
  people: PersonIndexEntry[];
}

export interface PersonSearchKnownFor {
  type: MediaType;
  id: number;
  title: string;
  posterPath: string | null;
}

export interface PersonSearchResult {
  id: number;
  name: string;
  profilePath: string | null;
  knownForDepartment?: string;
  popularity?: number;
  gender?: number;
  knownFor?: PersonSearchKnownFor[];
}

export interface PopularPeopleResponse {
  page: number;
  totalPages: number;
  totalResults: number;
  results: PersonSearchResult[];
}

export interface VideoItem {
  key: string;
  name: string;
  type: string;
  official: boolean;
  language?: string;
  size?: number;
  publishedAt?: string;
}

export interface PrimaryTrailer {
  key: string;
  name: string;
  type: string;
  official: boolean;
  language?: string;
  size?: number;
  publishedAt?: string;
}

export interface TrailerStatsEntry {
  key: string;
  name: string;
  language?: string;
  publishedAt?: string;
  views: number;
  likes: number;
  /** Estimated by the third-party service; YouTube hides dislike counts. */
  dislikes: number;
  /** 1..5 engagement ratio estimated by the third-party service. */
  rating: number;
  deleted: boolean;
  /** Epoch ms of the last successful fetch. */
  statsAt: number;
  /** Consecutive failed attempts; reset to 0 on success. */
  failures: number;
}

export interface TrailerStatsFile {
  generatedAt: string;
  window: {
    start: string;
    end: string;
  };
  counts: {
    attempted: number;
    succeeded: number;
    failed: number;
    skipped: number;
  };
  entries: Record<string, TrailerStatsEntry>;
}

export interface TvSeasonSummary {
  seasonNumber: number;
  name: string;
  episodeCount: number;
  airDate: string | null;
  posterPath: string | null;
  overview: string;
}

export interface TvEpisodeSummary {
  id: number;
  name: string;
  airDate: string;
  seasonNumber: number;
  episodeNumber: number;
  overview: string;
}

export interface SeasonEpisodeDetail {
  episodeNumber: number;
  name: string;
  airDate: string | null;
  overview: string;
  stillPath: string | null;
  voteAverage: number;
}

export interface RegionGap {
  theatricalDate: string | null;
  digitalDate: string | null;
  gapDays: number | null;
}

export interface TitleDetail {
  id: number;
  type: MediaType;
  title: string;
  originalTitle: string;
  overview: string;
  tagline: string;
  runtime: number | null;
  status: string;
  genres: { id: number; name: string }[];
  countries: { code: string; name: string }[];
  languages: { code: string; name: string }[];
  companies: { id: number; name: string; logoPath: string | null }[];
  keywords: string[];
  cast: CastMember[];
  crew?: CrewMember[];
  videos: VideoItem[];
  releaseDates: Record<string, RegionReleaseDates>;
  watchProviders: Record<string, RegionWatchProviders>;
  externalIds: {
    imdbId?: string;
    wikidataId?: string;
    facebookId?: string;
    instagramId?: string;
    twitterId?: string;
  };
  translations: {
    faTitle?: string;
    faOverview?: string;
  };
  theatricalDate: string | null;
  digitalDate: string | null;
  gapDays: number | null;
  regionGaps: Record<string, RegionGap>;
  posterPath: string | null;
  backdropPath: string | null;
  rating: number;
  voteCount: number;
  popularity?: number;
  fetchedAt: number;
  schemaVersion?: number;
  primaryTrailer?: PrimaryTrailer | null;
  /** OMDb enrichment; `null` means "asked, but no data was found". */
  omdb?: OmdbData | null;
  extra?: TitleExtras;
  /** Epoch ms of the last OMDb lookup (successful or not found). */
  omdbCheckedAt?: number;

  // TV specific
  seasons?: TvSeasonSummary[];
  nextEpisodeToAir?: TvEpisodeSummary | null;
  lastEpisodeToAir?: TvEpisodeSummary | null;
  episodes?: Record<number, SeasonEpisodeDetail[]>;
}

export interface CompactFilterRecord {
  id: number;
  type: MediaType;
  title?: string;
  posterPath?: string | null;
  year: number;
  releaseDate: string;
  rating: number;
  voteCount: number;
  runtime: number;
  genres: number[];
  countries: string[];
  languages: string[];
  companies: number[];
  providers: number[];
  hasTrailer: boolean;
  inCinemaNotOnline: boolean;
  status: string;
  releaseTypes: string[];
  popularity?: number;
  imdbRating?: number;
  rtScore?: number;
  metascore?: number;
}

export interface FacetDictionaries {
  genres: { id: number; name: string }[];
  countries: { code: string; name: string }[];
  languages: { code: string; name: string }[];
  companies: { id: number; name: string }[];
  providers: { id: number; name: string; logoPath: string }[];
}

export interface FacetsData {
  titles: CompactFilterRecord[];
  dictionaries: FacetDictionaries;
}

export interface MetaData {
  schemaVersion: number;
  generatedAt: string;
  counts: {
    movies: number;
    tv: number;
    totalTitles: number;
    calendarItems: number;
  };
  window: {
    start: string;
    end: string;
  };
}

export interface AnalysisVideo {
  /** YouTube video id. */
  id: string;
  title: string;
  /** ISO date reported by the channel feed. */
  publishedAt: string;
  thumbnail: string;
  /** Canonical watch URL. */
  link: string;
  /** Length in seconds, read from yt-dlp; `null` until it has been read. */
  duration: number | null;
  /**
   * View count from the third-party Return YouTube Dislike API, never from
   * YouTube itself. `null` until the stats pass has fetched it.
   */
  views: number | null;
  likes: number | null;
  /** Estimated by the third-party service; YouTube hides dislike counts. */
  dislikes: number | null;
  /** Epoch ms of the last successful stats fetch; 0 when never fetched. */
  statsAt: number;
}

export interface AnalysisChannelInfo {
  id: string;
  slug: string;
  title: string;
  handle: string;
  url: string;
}

export interface AnalysisChannelFile {
  generatedAt: string;
  channel: AnalysisChannelInfo;
  videos: AnalysisVideo[];
}

export interface AnalysisChannelSummary {
  slug: string;
  title: string;
  handle: string;
  url: string;
  channelId: string;
  videoCount: number;
  lastVideoAt: string | null;
}

export interface AnalysisIndexFile {
  generatedAt: string;
  channels: AnalysisChannelSummary[];
}

export interface AnalysisChannelConfig {
  /** Stable, filesystem-safe identifier (`analysis/<slug>.json`). */
  slug: string;
  handle: string;
  url: string;
  /** Shown until the feed reports the real channel title. */
  fallbackTitle: string;
}

export interface SearchIndexDoc {
  id: string; // `${type}-${id}`
  title: string;
  originalTitle: string;
  faTitle: string;
  year: number;
  genres: string[];
  type: MediaType;
  posterPath?: string | null;
}
