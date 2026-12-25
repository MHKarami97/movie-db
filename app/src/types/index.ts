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
  countries?: string[];
  providers?: number[];
  hasTrailer?: boolean;
  /** TMDB daily popularity of the title (not the trailer). */
  popularity?: number;
  /** OMDb / IMDb score (0..10), when available. */
  imdbRating?: number;
  /** Rotten Tomatoes Tomatometer (0..100), when available. */
  rtScore?: number;
  /** Metacritic Metascore (0..100), when available. */
  metascore?: number;
  /** Merged from stats/trailers.json at load time (not stored per month). */
  trailer?: TrailerStats;
}

/**
 * Compact subset of the OMDb response, stored inside a title record. OMDb is
 * used only for fields TMDB does not provide.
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

export interface TrailerStats {
  key: string;
  name: string;
  language?: string;
  publishedAt?: string;
  views: number;
  likes: number;
  /** Estimated; YouTube hides dislike counts. */
  dislikes: number;
  /** 1..5, estimated from likes/dislikes. */
  rating: number;
  deleted: boolean;
  statsAt: number;
  failures: number;
}

export interface TrailerStatsFile {
  generatedAt: string;
  window: { start: string; end: string };
  counts?: {
    attempted: number;
    succeeded: number;
    failed: number;
    skipped: number;
  };
  entries: Record<string, TrailerStats>;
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
  primaryTrailer?: PrimaryTrailer | null;
  /** OMDb enrichment; `null` means "asked, but no data was found". */
  omdb?: OmdbData | null;
  extra?: TitleExtras;
  /** Epoch ms of the last OMDb lookup (successful or not found). */
  omdbCheckedAt?: number;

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
  releaseDate?: string;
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

// IndexedDB Models
export interface ListItemRecord {
  type: MediaType;
  id: number;
  addedAt: number;
  watched?: boolean;
  title?: string;
  posterPath?: string | null;
}

export interface CustomList {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  items: ListItemRecord[];
}

/** Local-only profile; never uploaded anywhere. */
export interface UserProfile {
  name: string;
  updatedAt?: number;
}

/**
 * A private, device-local opinion about one title. This is not a public poll:
 * it is exported/imported together with the rest of the user data.
 */
export interface PollEntry {
  type: MediaType;
  id: number;
  title: string;
  posterPath: string | null;
  releaseDate: string;
  watched: boolean;
  /** 1..5, or null when the user has not rated the title. */
  rating: number | null;
  comment: string;
  updatedAt: number;
  /** Epoch ms of the moment it was marked watched; absent on older entries. */
  watchedAt?: number;
}

/** One video mirrored from a YouTube channel by the sync job. */
export interface AnalysisVideo {
  id: string;
  title: string;
  /** Editorial description from the channel feed; usually empty. */
  description?: string;
  /** ISO date; may be empty when the archive has no exact date. */
  publishedAt: string;
  thumbnail: string;
  link: string;
  /** Length in seconds from yt-dlp; `null` until it has been read. */
  duration: number | null;
  /** View count from Return YouTube Dislike, never from YouTube itself. */
  views: number | null;
  likes: number | null;
  /** Estimated; YouTube hides dislike counts. */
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

/** Local-only mark for one analysis video (seen + personal rating). */
export interface AnalysisEntry {
  videoId: string;
  channelSlug: string;
  title: string;
  watched: boolean;
  /** 1..5, or null when the user has not rated the video. */
  rating: number | null;
  updatedAt: number;
  watchedAt?: number;
}
