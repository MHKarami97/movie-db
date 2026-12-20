/**
 * Normalises a stored date/datetime into an ISO 8601 value with an explicit
 * timezone, which is what Google requires for schema.org DateTime properties
 * such as `VideoObject.uploadDate`.
 *
 * Data sources differ: TMDB video dates arrive as full timestamps, YouTube
 * feeds as ISO strings, while older snapshots on the data branch hold a bare
 * `YYYY-MM-DD`. A bare date is not a valid DateTime for Google, so it is
 * anchored to midnight UTC. Epoch milliseconds (e.g. a title's `fetchedAt`)
 * are accepted as well. Anything unparseable is dropped instead of being
 * emitted as an invalid value.
 */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const WITH_TIMEZONE = /(?:z|[+-]\d{2}:?\d{2})$/i;

export function schemaDateTime(value) {
  let raw;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return undefined;
    raw = value.toISOString();
  } else if (typeof value === 'number') {
    if (!Number.isFinite(value)) return undefined;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return undefined;
    raw = date.toISOString();
  } else {
    raw = String(value ?? '').trim();
    if (!raw) return undefined;
  }

  const normalized = raw.replace(' ', 'T');
  const withTimezone = DATE_ONLY.test(normalized)
    ? `${normalized}T00:00:00+00:00`
    : WITH_TIMEZONE.test(normalized)
      ? normalized
      : `${normalized}Z`;

  return Number.isNaN(Date.parse(withTimezone)) ? undefined : withTimezone;
}
