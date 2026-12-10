import { CONFIG } from '../config.js';
import { RateLimiter } from './RateLimiter.js';

export interface YoutubeStatsResponse {
  id: string;
  views: number;
  likes: number;
  dislikes: number;
  rating: number;
  deleted: boolean;
}

export class RateLimitError extends Error {
  constructor(message = 'Trailer stats API rate limit reached') {
    super(message);
    this.name = 'RateLimitError';
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */

const ENDPOINT = 'https://returnyoutubedislikeapi.com/votes';
const USER_AGENT = 'movie-db-release-calendar/1.0 (trailer stats collector)';

/**
 * Minimal client for the public, keyless Return YouTube Dislike API.
 *
 * The service is a third party without an SLA, so the client:
 *  - paces requests and limits concurrency,
 *  - retries 429/5xx with exponential backoff (Retry-After is honoured),
 *  - opens a circuit breaker after repeated 429s so the job can stop gracefully
 *    instead of hammering the service,
 *  - validates and clamps every number before it reaches our data files.
 */
export class YoutubeStatsClient {
  private readonly limiter: RateLimiter;
  private readonly timeoutMs: number;
  private readonly minIntervalMs: number;
  private readonly maxConsecutiveRateLimits: number;
  private nextSlotAt = 0;
  private consecutiveRateLimits = 0;
  private circuitOpen = false;

  constructor(options?: {
    concurrency?: number;
    minIntervalMs?: number;
    timeoutMs?: number;
    maxRetries?: number;
    baseRetryDelayMs?: number;
    maxConsecutiveRateLimits?: number;
  }) {
    const cfg = CONFIG.trailerStats;
    this.timeoutMs = options?.timeoutMs ?? cfg.requestTimeoutMs;
    this.minIntervalMs = options?.minIntervalMs ?? cfg.minRequestIntervalMs;
    this.maxConsecutiveRateLimits = options?.maxConsecutiveRateLimits ?? cfg.maxConsecutiveRateLimits;
    this.limiter = new RateLimiter({
      concurrency: options?.concurrency ?? cfg.concurrency,
      maxRetries: options?.maxRetries ?? cfg.maxRetries,
      baseRetryDelayMs: options?.baseRetryDelayMs ?? cfg.baseRetryDelayMs
    });
  }

  public isCircuitOpen(): boolean {
    return this.circuitOpen;
  }

  public resetCircuit(): void {
    this.circuitOpen = false;
    this.consecutiveRateLimits = 0;
  }

  public async fetch(videoId: string): Promise<YoutubeStatsResponse> {
    if (this.circuitOpen) throw new RateLimitError('Circuit is open; skipping request');

    const url = `${ENDPOINT}?videoId=${encodeURIComponent(videoId)}`;

    const response = await this.limiter.schedule(async () => {
      await this.pace();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        return await fetch(url, {
          method: 'GET',
          headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
          signal: controller.signal
        });
      } finally {
        clearTimeout(timer);
      }
    });

    if (response.status === 429) {
      this.consecutiveRateLimits++;
      if (this.consecutiveRateLimits >= this.maxConsecutiveRateLimits) {
        this.circuitOpen = true;
      }
      throw new RateLimitError();
    }

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(
        `Trailer stats API request failed [${response.status} ${response.statusText}] for ${videoId}: ${text.slice(0, 200)}`
      );
    }

    const payload = (await response.json()) as any;
    const parsed = this.parse(payload, videoId);
    this.consecutiveRateLimits = 0;
    return parsed;
  }

  private parse(payload: any, videoId: string): YoutubeStatsResponse {
    if (!payload || typeof payload !== 'object') {
      throw new Error(`Invalid trailer stats payload for ${videoId}`);
    }

    const views = this.toCount(payload.viewCount);
    const likes = this.toCount(payload.likes);
    const dislikes = this.toCount(payload.dislikes);
    const rating = this.toRating(payload.rating);

    if (views === null || likes === null || dislikes === null || rating === null) {
      throw new Error(`Non-numeric trailer stats for ${videoId}`);
    }

    return {
      id: typeof payload.id === 'string' ? payload.id : videoId,
      views,
      likes,
      dislikes,
      rating,
      deleted: payload.deleted === true
    };
  }

  private toCount(value: unknown): number | null {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    return Math.max(0, Math.round(value));
  }

  private toRating(value: unknown): number | null {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    return Math.min(5, Math.max(0, Math.round(value * 100) / 100));
  }

  private async pace(): Promise<void> {
    const now = Date.now();
    const wait = this.nextSlotAt - now;
    this.nextSlotAt = Math.max(now, this.nextSlotAt) + this.minIntervalMs;
    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}
