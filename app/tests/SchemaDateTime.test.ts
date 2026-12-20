import { describe, expect, it } from 'vitest';
// @ts-expect-error the SEO script ships as plain ESM without type declarations
import { schemaDateTime } from '../scripts/schema-datetime.mjs';

describe('schemaDateTime', () => {
  it('anchors a bare date to midnight UTC', () => {
    expect(schemaDateTime('2026-06-23')).toBe('2026-06-23T00:00:00+00:00');
  });

  it('keeps a full timestamp with its timezone', () => {
    expect(schemaDateTime('2026-06-23T15:00:00.000Z')).toBe('2026-06-23T15:00:00.000Z');
    expect(schemaDateTime('2026-06-23T18:30:00+03:30')).toBe('2026-06-23T18:30:00+03:30');
  });

  it('assumes UTC when the timestamp has no timezone', () => {
    expect(schemaDateTime('2026-06-23T15:00:00')).toBe('2026-06-23T15:00:00Z');
    expect(schemaDateTime('2026-06-23 15:00:00')).toBe('2026-06-23T15:00:00Z');
  });

  it('accepts epoch milliseconds and Date objects from sync metadata', () => {
    expect(schemaDateTime(1797237624533)).toBe('2026-12-14T08:40:24.533Z');
    expect(schemaDateTime(new Date('2026-12-14T09:56:12.067Z'))).toBe('2026-12-14T09:56:12.067Z');
    expect(schemaDateTime(Number.NaN)).toBeUndefined();
    expect(schemaDateTime(new Date('invalid'))).toBeUndefined();
  });

  it('drops empty and unparseable values instead of emitting an invalid date', () => {
    expect(schemaDateTime('')).toBeUndefined();
    expect(schemaDateTime('   ')).toBeUndefined();
    expect(schemaDateTime(undefined)).toBeUndefined();
    expect(schemaDateTime(null)).toBeUndefined();
    expect(schemaDateTime('not-a-date')).toBeUndefined();
    expect(schemaDateTime('2026-13-45')).toBeUndefined();
  });
});
