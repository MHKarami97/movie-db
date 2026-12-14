import { MediaType, TitleDetail } from '../../types/index.js';

export interface WatchedRecord {
  type: MediaType;
  id: number;
  title: string;
  posterPath: string | null;
  rating: number | null;
  comment: string;
  watchedAt: number | null;
}

export type WatchedTitle = WatchedRecord & {
  detail: TitleDetail | null;
  lists: string[];
  favorite: boolean;
};

export interface Bucket {
  label: string;
  count: number;
}
