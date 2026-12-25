import * as path from 'node:path';
import { CONFIG } from './config.js';
import { TmdbClient } from './client/TmdbClient.js';
import { OmdbClient } from './client/OmdbClient.js';
import { DiscoverService } from './services/DiscoverService.js';
import { TitleFetcher } from './services/TitleFetcher.js';
import { RefreshScheduler } from './services/RefreshScheduler.js';
import { Normalizer } from './services/Normalizer.js';
import { OmdbEnricher } from './services/OmdbEnricher.js';
import { SearchIndexBuilder } from './services/SearchIndexBuilder.js';
import { FacetBuilder } from './services/FacetBuilder.js';
import { PeopleIndexBuilder } from './services/PeopleIndexBuilder.js';
import { JsonStore } from './storage/JsonStore.js';
import { GitPublisher } from './storage/GitPublisher.js';
import { CalendarItem, KnownId, TitleDetail } from './types.js';

export async function runSync(options?: {
  dataDir?: string;
  publishGit?: boolean;
  targetDate?: Date;
}): Promise<void> {
  const targetDate = options?.targetDate || new Date();
  const dataDir = options?.dataDir || path.resolve(process.cwd(), '../data-branch');
  const shouldPublish = options?.publishGit ?? process.argv.includes('--publish');

  console.log(`[sync] Starting TMDB catalog synchronization...`);
  console.log(`[sync] Target date: ${targetDate.toISOString().split('T')[0]}`);
  console.log(`[sync] Target data directory: ${dataDir}`);

  // Calculate dynamic data window
  const windowStart = new Date(
    targetDate.getFullYear() - CONFIG.yearsPast,
    targetDate.getMonth(),
    targetDate.getDate()
  );
  const windowEnd = new Date(
    targetDate.getFullYear() + CONFIG.yearsFuture,
    targetDate.getMonth(),
    targetDate.getDate()
  );

  console.log(
    `[sync] Window: ${windowStart.toISOString().split('T')[0]} to ${windowEnd.toISOString().split('T')[0]}`
  );

  const jsonStore = new JsonStore(dataDir);
  jsonStore.ensureDirectories();

  const tmdbClient = new TmdbClient();
  const discoverService = new DiscoverService(tmdbClient);
  const titleFetcher = new TitleFetcher(tmdbClient);
  const scheduler = new RefreshScheduler();

  // Load existing data from disk
  const existingKnownIds = jsonStore.readKnownIds();
  const existingTitles = jsonStore.readAllExistingTitles();
  console.log(
    `[sync] Loaded from disk: ${existingKnownIds.length} known IDs, ${existingTitles.length} title details`
  );

  // Discover all titles in window
  console.log(`[sync] Discovering movie and TV titles in window slices...`);
  const discoveredInWindow = await discoverService.discoverAllInWindow(windowStart, windowEnd);
  console.log(`[sync] Discovered ${discoveredInWindow.length} titles in current window.`);

  // Update permanent IDs list
  const knownIdMap = new Map<string, KnownId>();
  for (const item of existingKnownIds) {
    knownIdMap.set(`${item.type}-${item.id}`, item);
  }
  for (const item of discoveredInWindow) {
    knownIdMap.set(`${item.type}-${item.id}`, item);
  }
  const allKnownIds = Array.from(knownIdMap.values());
  jsonStore.writeKnownIds(allKnownIds);

  // Plan refreshes, new fetches, and pruning
  const plan = scheduler.plan(discoveredInWindow, existingTitles, targetDate.getTime());
  console.log(
    `[sync] Plan: ${plan.toFetchNew.length} new titles to fetch, ` +
      `${plan.toRefreshOldest.length} titles to refresh (>90 days old, budget ${CONFIG.refreshBudgetPerRun}), ` +
      `${plan.toPruneFromDisk.length} out-of-window records to prune (>150 days old).`
  );

  // Prune expired out-of-window records
  for (const item of plan.toPruneFromDisk) {
    jsonStore.removeTitleDetail(item.type, item.id);
  }

  // Map of current active title details
  const titlesMap = new Map<string, TitleDetail>();
  for (const t of existingTitles) {
    // Exclude pruned
    const isPruned = plan.toPruneFromDisk.some(
      (p) => p.type === t.type && p.id === t.id
    );
    if (!isPruned) {
      titlesMap.set(`${t.type}-${t.id}`, t);
    }
  }

  // Fetch new items
  const fetchQueue = [...plan.toFetchNew, ...plan.toRefreshOldest];

  // Re-fetch in-window records stored with an outdated schema (e.g. wrong titles written by older versions).
  const discoveredKeys = new Set(discoveredInWindow.map((d) => `${d.type}-${d.id}`));
  const queuedKeys = new Set(fetchQueue.map((q) => `${q.type}-${q.id}`));
  const schemaBudget = Number(process.env.SYNC_REFRESH_BUDGET) || CONFIG.refreshBudgetPerRun;
  const outdated = Array.from(titlesMap.values())
    .filter((t) => {
      const key = `${t.type}-${t.id}`;
      return (t.schemaVersion ?? 0) < CONFIG.titleSchemaVersion && discoveredKeys.has(key) && !queuedKeys.has(key);
    })
    .slice(0, schemaBudget)
    .map((t): KnownId => ({ type: t.type, id: t.id }));
  console.log(`[sync] Outdated-schema records queued for re-fetch: ${outdated.length} (budget ${schemaBudget}).`);
  fetchQueue.push(...outdated);
  const refreshedKeys = new Set<string>();
  let processed = 0;

  for (const item of fetchQueue) {
    processed++;
    if (processed % 20 === 0 || processed === fetchQueue.length) {
      console.log(`[sync] Fetching title details: ${processed}/${fetchQueue.length}...`);
    }

    try {
      const key = `${item.type}-${item.id}`;
      const previous = titlesMap.get(key);

      const detail =
        item.type === 'movie'
          ? await titleFetcher.fetchMovie(item.id, targetDate.getTime())
          : await titleFetcher.fetchTv(item.id, windowStart, targetDate.getTime());

      // Re-fetching a title from TMDB replaces the whole record. Keep the
      // OMDb enrichment so a normal refresh does not throw away the scores and
      // make the next run spend its quota on the same titles again.
      if (previous && previous.omdb !== undefined) {
        detail.omdb = previous.omdb;
        detail.omdbCheckedAt = previous.omdbCheckedAt;
      }

      titlesMap.set(key, detail);
      jsonStore.writeTitleDetail(detail);
      refreshedKeys.add(key);
    } catch (err: unknown) {
      console.warn(`[sync] Failed to fetch ${item.type}/${item.id}:`, err);
    }
  }

  const allActiveTitles = Array.from(titlesMap.values());
  console.log(`[sync] Total active stored titles: ${allActiveTitles.length}`);

  // Popularity is only used for display/filtering and changes daily. Titles
  // refreshed above already carry the detail-API value, which is the one the
  // title page shows; for the rest, Discover is the only daily source, so use
  // it and persist the change to keep the calendar and the title page in sync.
  const popularityByKey = new Map<string, number>();
  for (const discovered of discoveredInWindow) {
    popularityByKey.set(`${discovered.type}-${discovered.id}`, discovered.popularity);
  }
  let popularityUpdates = 0;
  for (const title of allActiveTitles) {
    const key = `${title.type}-${title.id}`;
    if (refreshedKeys.has(key)) continue;
    const popularity = popularityByKey.get(key);
    if (popularity === undefined || title.popularity === popularity) continue;
    title.popularity = popularity;
    popularityUpdates++;
    jsonStore.writeTitleDetail(title);
  }
  console.log(`[sync] Popularity stored for ${popularityUpdates} non-refreshed title(s).`);

  // Enrich titles with OMDb data (RT / Metacritic / IMDb scores, awards,
  // box office...). This is a best-effort step: a missing key, a quota limit
  // or a broken response must never fail the catalog sync.
  try {
    const omdbClient = new OmdbClient();
    if (!omdbClient.isEnabled()) {
      console.warn('[sync] OMDB_API_KEY is not set; skipping OMDb enrichment.');
    } else {
      const enricher = new OmdbEnricher(omdbClient);
      const { result, changed } = await enricher.enrich(allActiveTitles);
      for (const title of changed) {
        jsonStore.writeTitleDetail(title);
      }
      console.log(
        `[sync] OMDb: eligible=${result.eligible} attempted=${result.attempted} ` +
          `enriched=${result.enriched} missing=${result.missing} failed=${result.failed} ` +
          `skipped=${result.skipped}${result.stoppedEarly ? ' (stopped early)' : ''}.`
      );
    }
  } catch (err) {
    console.warn('[sync] OMDb enrichment failed; continuing without it:', err);
  }

  // Generate calendar items
  console.log(`[sync] Generating calendar entries...`);
  const calendarItems: CalendarItem[] = [];
  const startIso = windowStart.toISOString().split('T')[0];
  const endIso = windowEnd.toISOString().split('T')[0];

  for (const title of allActiveTitles) {
    const items = Normalizer.toCalendarItems(title);
    for (const item of items) {
      if (item.date >= startIso && item.date <= endIso) {
        calendarItems.push(item);
      }
    }
  }
  jsonStore.writeCalendar(calendarItems);

  // Build and save MiniSearch index
  console.log(`[sync] Building search index...`);
  const searchIndexJson = SearchIndexBuilder.build(allActiveTitles);
  jsonStore.writeSearchIndex(searchIndexJson);

  // Build and save Facets table
  console.log(`[sync] Building filters and facets table...`);
  const facetsData = FacetBuilder.build(allActiveTitles, targetDate.toISOString().split('T')[0]);
  jsonStore.writeFacets(facetsData);

  // Build and save people (actors & key crew) index, genres and detail shards
  console.log(`[sync] Building people index...`);
  const peopleData = PeopleIndexBuilder.build(allActiveTitles, targetDate.toISOString());
  jsonStore.writePeopleIndex(peopleData.index);
  jsonStore.writePeopleGenres(peopleData.genres);
  jsonStore.writePersonShards(peopleData.shards);
  console.log(
    `[sync] People: ${peopleData.index.people.length} people, ${Object.keys(peopleData.shards).length} shard(s).`
  );

  // Write meta.json
  const movieCount = allActiveTitles.filter((t) => t.type === 'movie').length;
  const tvCount = allActiveTitles.filter((t) => t.type === 'tv').length;
  jsonStore.writeMeta({
    schemaVersion: CONFIG.schemaVersion,
    generatedAt: targetDate.toISOString(),
    counts: {
      movies: movieCount,
      tv: tvCount,
      totalTitles: allActiveTitles.length,
      calendarItems: calendarItems.length
    },
    window: {
      start: startIso,
      end: endIso
    }
  });

  console.log(`[sync] Data files written successfully.`);

  if (shouldPublish) {
    console.log(`[sync] Publishing data branch via GitPublisher...`);
    const publisher = new GitPublisher(dataDir);
    const result = publisher.publish(targetDate.toISOString().split('T')[0]);
    console.log(`[sync] ${result.message}`);
  }
}

// Run CLI if called directly
const isDirectCall = process.argv[1]?.endsWith('dist/index.js') || process.argv[1]?.endsWith('src/index.ts');
if (isDirectCall) {
  runSync().catch((err) => {
    console.error(`[sync] Fatal error:`, err);
    process.exit(1);
  });
}
