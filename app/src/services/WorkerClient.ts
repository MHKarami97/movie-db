import { IWorkerClient, YoutubeThumbQuality } from './interfaces.js';
import {
  MediaType,
  PersonDetail,
  PersonSearchResult,
  PopularPeopleResponse,
  TitleDetail
} from '../types/index.js';

export class WorkerClient implements IWorkerClient {
  private workerUrl: string;

  constructor(workerUrl = import.meta.env.VITE_WORKER_URL || '') {
    const effectiveUrl = workerUrl || '';
    this.workerUrl = effectiveUrl.endsWith('/') ? effectiveUrl.slice(0, -1) : effectiveUrl;
  }

  public getImageUrl(size: string, imagePath: string | null): string {
    if (!imagePath) return '';
    const cleanPath = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
    if (!this.workerUrl) {
      // Direct TMDB fallback if worker URL is not configured
      return `https://image.tmdb.org/t/p/${size}${cleanPath}`;
    }
    return `${this.workerUrl}/img/${size}${cleanPath}`;
  }

  public getYoutubeThumbnailUrl(videoId: string, quality: YoutubeThumbQuality = 'mqdefault'): string {
    if (!videoId) return '';
    const file = `${quality}.jpg`;
    if (!this.workerUrl) {
      // Direct YouTube fallback if worker URL is not configured. It will not
      // load from Iran, but there is nothing else to fall back to.
      return `https://i.ytimg.com/vi/${videoId}/${file}`;
    }
    return `${this.workerUrl}/ytimg/${encodeURIComponent(videoId)}/${file}`;
  }

  public async getTitleDetail(type: MediaType, id: number): Promise<TitleDetail> {
    const url = `${this.workerUrl}/api/title/${type}/${id}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Worker title request failed with status ${res.status}`);
    }
    return (await res.json()) as TitleDetail;
  }

  public async searchLive(query: string): Promise<{ results: any[] }> {
    const url = `${this.workerUrl}/api/search?q=${encodeURIComponent(query)}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Worker search failed with status ${res.status}`);
    }
    return (await res.json()) as { results: any[] };
  }

  public async getPersonDetail(id: number): Promise<PersonDetail | null> {
    const url = `${this.workerUrl}/api/person/${id}`;
    const res = await fetch(url);
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`Worker person request failed with status ${res.status}`);
    }
    return (await res.json()) as PersonDetail;
  }

  public async searchPeopleLive(query: string): Promise<{ results: PersonSearchResult[] }> {
    const url = `${this.workerUrl}/api/search/person?q=${encodeURIComponent(query)}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Worker person search failed with status ${res.status}`);
    }
    return (await res.json()) as { results: PersonSearchResult[] };
  }

  public async getPopularPeople(page = 1): Promise<PopularPeopleResponse> {
    const url = `${this.workerUrl}/api/people/popular?page=${page}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Worker popular people request failed with status ${res.status}`);
    }
    return (await res.json()) as PopularPeopleResponse;
  }
}
