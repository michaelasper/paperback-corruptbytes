import type {
  Chapter,
  ChapterDetails,
  PagedResults,
  SearchResultItem,
  SourceManga,
} from "@paperback/types";

import { AsyncKeyedCache } from "../shared/async-cache.js";
import {
  readKomgaConfig,
  requireKomgaConfig,
  type KomgaServerConfig,
  type KomgaValidatedConfig,
} from "./config.js";
import type {
  KomgaConnectionResult,
  KomgaFilterOptions,
  KomgaLibrary,
  KomgaSeriesStatus,
  KomgaUserDto,
} from "./models.js";
import {
  KOMGA_PAGE_SIZE,
  buildBookPagesUrl,
  buildCurrentUserUrl,
  buildGenresUrl,
  buildLibrariesUrl,
  buildOnDeckUrl,
  buildSeriesBooksUrl,
  buildSeriesDetailsUrl,
  buildSeriesListUrl,
  buildSeriesTagsUrl,
  fetchKomgaJson,
} from "./network.js";
import {
  extractPastedSeriesId,
  parseBookPages,
  parseLibraries,
  parseOnDeckPage,
  parseSeriesBooks,
  parseSeriesDetails,
  parseSeriesPage,
  parseSeriesSummary,
  parseStringList,
  type KomgaOnDeckItem,
  type KomgaPagedList,
  type KomgaSeriesSummary,
} from "./parsers.js";

const TAXONOMY_TTL_MS = 2 * 60 * 1_000;
const SERIES_TTL_MS = 60 * 1_000;

export interface KomgaSearchParams {
  search?: string;
  libraryIds?: readonly string[];
  statuses?: readonly KomgaSeriesStatus[];
  genres?: readonly string[];
  tags?: readonly string[];
  sort?: string;
  page?: number;
}

export class KomgaClient {
  private readonly librariesCache = new AsyncKeyedCache<string, KomgaLibrary[]>({
    ttlMs: TAXONOMY_TTL_MS,
    maxEntries: 4,
  });
  private readonly filterOptionsCache = new AsyncKeyedCache<string, KomgaFilterOptions>({
    ttlMs: TAXONOMY_TTL_MS,
    maxEntries: 8,
  });
  private readonly seriesDetailsCache = new AsyncKeyedCache<string, SourceManga>({
    ttlMs: SERIES_TTL_MS,
    maxEntries: 32,
  });

  constructor(private readonly getConfig: () => KomgaServerConfig = readKomgaConfig) {}

  private validatedConfig(): KomgaValidatedConfig {
    return requireKomgaConfig(this.getConfig());
  }

  private cacheKey(config: KomgaValidatedConfig, suffix: string): string {
    return `${config.serverUrl}|${config.authMode}|${suffix}`;
  }

  invalidateCaches(): void {
    this.librariesCache.clear();
    this.filterOptionsCache.clear();
    this.seriesDetailsCache.clear();
  }

  async getLibraries(): Promise<KomgaLibrary[]> {
    const config = this.validatedConfig();
    const key = this.cacheKey(config, "libraries");
    return this.librariesCache.get(key, async () =>
      parseLibraries(await fetchKomgaJson<unknown>(buildLibrariesUrl(config.serverUrl), config)),
    );
  }

  async getFilterOptions(): Promise<KomgaFilterOptions> {
    const config = this.validatedConfig();
    const defaultLibs = config.defaultLibraryId ? [config.defaultLibraryId] : [];
    const key = this.cacheKey(config, `filters:${defaultLibs.join(",")}`);
    return this.filterOptionsCache.get(key, async () => {
      const libraries = await this.getLibraries();
      const [genresRaw, tagsRaw] = await Promise.all([
        fetchKomgaJson<unknown>(buildGenresUrl(config.serverUrl, defaultLibs), config).catch(
          () => [],
        ),
        fetchKomgaJson<unknown>(buildSeriesTagsUrl(config.serverUrl, defaultLibs), config).catch(
          () => [],
        ),
      ]);
      return {
        libraries,
        genres: Array.isArray(genresRaw) ? parseStringList(genresRaw, "genres") : [],
        tags: Array.isArray(tagsRaw) ? parseStringList(tagsRaw, "tags") : [],
      };
    });
  }

  async testConnection(): Promise<KomgaConnectionResult> {
    this.invalidateCaches();
    let config: KomgaValidatedConfig;
    try {
      config = this.validatedConfig();
    } catch (error: unknown) {
      return {
        connected: false,
        message: error instanceof Error ? error.message : "Komga configuration is incomplete.",
        libraries: [],
      };
    }

    try {
      const libraries = parseLibraries(
        await fetchKomgaJson<unknown>(buildLibrariesUrl(config.serverUrl), config),
      );
      let userEmail: string | undefined;
      try {
        const user = await fetchKomgaJson<KomgaUserDto>(
          buildCurrentUserUrl(config.serverUrl),
          config,
        );
        if (typeof user?.email === "string" && user.email.trim()) {
          userEmail = user.email.trim();
        }
      } catch {
        // Older Komga versions or restricted keys may not expose /api/v2/users/me.
      }

      const availableCount = libraries.filter((lib) => !lib.unavailable).length;
      const libraryLabel = `${availableCount} ${availableCount === 1 ? "library" : "libraries"}`;
      const message = userEmail
        ? `Connected as ${userEmail} (${libraryLabel})`
        : `Connected (${libraryLabel})`;
      return {
        connected: true,
        message,
        libraries,
        ...(userEmail && { userEmail }),
      };
    } catch (error: unknown) {
      return {
        connected: false,
        message: error instanceof Error ? error.message : "Failed to connect to Komga.",
        libraries: [],
      };
    }
  }

  async getRecentlyUpdatedSeries(page = 0): Promise<KomgaPagedList<KomgaSeriesSummary>> {
    const config = this.validatedConfig();
    const url = buildSeriesListUrl(config.serverUrl, {
      ...(config.defaultLibraryId && { libraryIds: [config.defaultLibraryId] }),
      sort: "lastModified,desc",
      page,
      size: KOMGA_PAGE_SIZE,
    });
    const raw = await fetchKomgaJson<unknown>(url, config);
    return parseSeriesPage(raw, config.serverUrl, page);
  }

  async getRecentlyAddedSeries(page = 0): Promise<KomgaPagedList<KomgaSeriesSummary>> {
    const config = this.validatedConfig();
    const url = buildSeriesListUrl(config.serverUrl, {
      ...(config.defaultLibraryId && { libraryIds: [config.defaultLibraryId] }),
      sort: "createdDate,desc",
      page,
      size: KOMGA_PAGE_SIZE,
    });
    const raw = await fetchKomgaJson<unknown>(url, config);
    return parseSeriesPage(raw, config.serverUrl, page);
  }

  async getOnDeckBooks(page = 0): Promise<KomgaPagedList<KomgaOnDeckItem>> {
    const config = this.validatedConfig();
    const url = buildOnDeckUrl(config.serverUrl, {
      ...(config.defaultLibraryId && { libraryIds: [config.defaultLibraryId] }),
      page,
      size: KOMGA_PAGE_SIZE,
    });
    const raw = await fetchKomgaJson<unknown>(url, config);
    return parseOnDeckPage(raw, config.serverUrl, page);
  }

  async getLibrarySeries(libraryId: string, page = 0): Promise<KomgaPagedList<KomgaSeriesSummary>> {
    const config = this.validatedConfig();
    const url = buildSeriesListUrl(config.serverUrl, {
      libraryIds: [libraryId],
      sort: "metadata.titleSort,asc",
      page,
      size: KOMGA_PAGE_SIZE,
    });
    const raw = await fetchKomgaJson<unknown>(url, config);
    return parseSeriesPage(raw, config.serverUrl, page);
  }

  async searchSeries(params: KomgaSearchParams): Promise<KomgaPagedList<KomgaSeriesSummary>> {
    const config = this.validatedConfig();
    const libraryIds =
      params.libraryIds && params.libraryIds.length > 0
        ? params.libraryIds
        : config.defaultLibraryId
          ? [config.defaultLibraryId]
          : undefined;
    const url = buildSeriesListUrl(config.serverUrl, {
      ...(params.search && { search: params.search }),
      ...(libraryIds && { libraryIds }),
      ...(params.statuses && params.statuses.length > 0 && { statuses: params.statuses }),
      ...(params.genres && params.genres.length > 0 && { genres: params.genres }),
      ...(params.tags && params.tags.length > 0 && { tags: params.tags }),
      sort: params.sort ?? "metadata.titleSort,asc",
      page: params.page ?? 0,
      size: KOMGA_PAGE_SIZE,
    });
    const raw = await fetchKomgaJson<unknown>(url, config);
    return parseSeriesPage(raw, config.serverUrl, params.page ?? 0);
  }

  async resolvePastedUrl(query: string): Promise<PagedResults<SearchResultItem> | undefined> {
    const trimmed = query.trim();
    if (!/^https?:\/\//i.test(trimmed)) return undefined;
    const config = this.validatedConfig();
    const seriesId = extractPastedSeriesId(trimmed, config.serverUrl);
    if (!seriesId) return undefined;

    const raw = await fetchKomgaJson<unknown>(
      buildSeriesDetailsUrl(config.serverUrl, seriesId),
      config,
    );
    const summary = parseSeriesSummary(
      raw as Parameters<typeof parseSeriesSummary>[0],
      config.serverUrl,
    );
    if (!summary) return undefined;
    return {
      items: [
        {
          mangaId: summary.mangaId,
          title: summary.title,
          imageUrl: summary.imageUrl,
          ...(summary.subtitle && { subtitle: summary.subtitle }),
          contentRating: summary.contentRating,
        },
      ],
    };
  }

  async getMangaDetails(mangaId: string): Promise<SourceManga> {
    const config = this.validatedConfig();
    const key = this.cacheKey(config, `series:${mangaId}`);
    return this.seriesDetailsCache.get(key, async () => {
      const raw = await fetchKomgaJson<unknown>(
        buildSeriesDetailsUrl(config.serverUrl, mangaId),
        config,
      );
      let libraryName: string | undefined;
      const libraryId =
        raw &&
        typeof raw === "object" &&
        typeof (raw as { libraryId?: unknown }).libraryId === "string"
          ? (raw as { libraryId: string }).libraryId
          : undefined;
      if (libraryId) {
        try {
          const libraries = await this.getLibraries();
          libraryName = libraries.find((library) => library.id === libraryId)?.name;
        } catch {
          // Library name enrichment is optional.
        }
      }
      return parseSeriesDetails(raw, config.serverUrl, libraryName);
    });
  }

  async getChapters(sourceManga: SourceManga, sinceDate?: Date): Promise<Chapter[]> {
    const config = this.validatedConfig();
    const raw = await fetchKomgaJson<unknown>(
      buildSeriesBooksUrl(config.serverUrl, sourceManga.mangaId),
      config,
    );
    const chapters = parseSeriesBooks(raw, sourceManga);
    if (!sinceDate || Number.isNaN(sinceDate.getTime())) return chapters;

    const threshold = sinceDate.getTime();
    return chapters.filter((chapter) => {
      const publishMs = chapter.publishDate?.getTime();
      const createdMs = chapter.creationDate?.getTime();
      if (publishMs === undefined && createdMs === undefined) return true;
      return (publishMs ?? -Infinity) > threshold || (createdMs ?? -Infinity) > threshold;
    });
  }

  async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
    const config = this.validatedConfig();
    const raw = await fetchKomgaJson<unknown>(
      buildBookPagesUrl(config.serverUrl, chapter.chapterId),
      config,
    );
    return parseBookPages(raw, config.serverUrl, chapter);
  }
}
