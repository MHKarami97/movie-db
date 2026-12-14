/* eslint-disable @typescript-eslint/no-explicit-any */

/** Keep identical to worker/src/extrasExtractor.ts (the packages build separately). */
export class ExtrasExtractor {
  public static appends(type: 'movie' | 'tv'): string {
    const own = type === 'movie' ? 'release_dates' : 'content_ratings';
    return `videos,credits,watch/providers,external_ids,translations,keywords,recommendations,reviews,images,${own}`;
  }

  public static extract(raw: any, type: 'movie' | 'tv') {
    const crew: any[] = raw.credits?.crew ?? [];
    const byJob = (jobs: string[]): string[] => [...new Set<string>(crew.filter((c) => jobs.includes(c.job)).map((c) => c.name))];
    const names = (list?: any[]): string[] => (list ?? []).map((x) => x.name).filter(Boolean);
    const paths = (list?: any[]): string[] => (list ?? []).slice(0, 8).map((x) => x.file_path);
    const us = (list?: any[]) => list?.find((x) => x.iso_3166_1 === 'US');
    const certification: string | undefined =
      type === 'movie'
        ? us(raw.release_dates?.results)?.release_dates.find((d: any) => d.certification)?.certification
        : us(raw.content_ratings?.results)?.rating;

    return {
      directors: byJob(['Director']),
      writers: byJob(['Writer', 'Screenplay', 'Story']),
      creators: names(raw.created_by),
      networks: names(raw.networks),
      budget: (raw.budget || undefined) as number | undefined,
      revenue: (raw.revenue || undefined) as number | undefined,
      homepage: (raw.homepage || undefined) as string | undefined,
      collection: (raw.belongs_to_collection?.name || undefined) as string | undefined,
      certification: certification || undefined,
      seasonsCount: (raw.number_of_seasons || undefined) as number | undefined,
      episodesCount: (raw.number_of_episodes || undefined) as number | undefined,
      lastAirDate: (raw.last_air_date || undefined) as string | undefined,
      backdrops: paths(raw.images?.backdrops),
      posters: paths(raw.images?.posters),
      reviews: (raw.reviews?.results ?? []).slice(0, 5).map((r: any) => ({
        author: r.author as string,
        content: String(r.content ?? '').slice(0, 1500),
        url: r.url as string
      })),
      recommendations: (raw.recommendations?.results ?? []).slice(0, 12).map((r: any) => ({
        id: r.id as number,
        type: (r.media_type ?? type) as 'movie' | 'tv',
        title: (r.title ?? r.name) as string,
        posterPath: (r.poster_path ?? null) as string | null
      }))
    };
  }
}
