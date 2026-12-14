import { describe, expect, it } from 'vitest';
import { WorkerClient } from '../src/services/WorkerClient.js';

describe('WorkerClient.getYoutubeThumbnailUrl', () => {
  it('routes thumbnails through the worker proxy', () => {
    const client = new WorkerClient('https://worker.example.com');
    expect(client.getYoutubeThumbnailUrl('dQw4w9WgXcQ')).toBe(
      'https://worker.example.com/ytimg/dQw4w9WgXcQ/mqdefault.jpg'
    );
    expect(client.getYoutubeThumbnailUrl('dQw4w9WgXcQ', 'hqdefault')).toBe(
      'https://worker.example.com/ytimg/dQw4w9WgXcQ/hqdefault.jpg'
    );
  });

  it('normalizes a trailing slash in the worker URL', () => {
    const client = new WorkerClient('https://worker.example.com/');
    expect(client.getYoutubeThumbnailUrl('abc123def45')).toBe(
      'https://worker.example.com/ytimg/abc123def45/mqdefault.jpg'
    );
  });

  it('falls back to i.ytimg.com when no worker URL is configured', () => {
    const client = new WorkerClient('');
    expect(client.getYoutubeThumbnailUrl('dQw4w9WgXcQ')).toBe(
      'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg'
    );
  });

  it('returns an empty string for a missing video id', () => {
    expect(new WorkerClient('https://worker.example.com').getYoutubeThumbnailUrl('')).toBe('');
  });
});
