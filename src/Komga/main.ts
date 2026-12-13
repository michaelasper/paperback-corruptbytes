import {
  BasicRateLimiter,
  DiscoverSectionType,
  type AdvancedSearchForm,
  type Chapter,
  type ChapterDetails,
  type DiscoverSection,
  type DiscoverSectionItem,
  type ExtensionImpl,
  type Form,
  type PagedResults,
  type SearchQuery,
  type SearchResultItem,
  type SortingOption,
  type SourceManga,
} from "@paperback/types";

import { KomgaClient, type KomgaSearchParams } from "./client.js";
import { getDefaultLibraryId, hasConfiguredKomgaServer } from "./config.js";
import { KomgaInterceptor } from "./interceptor.js";
import type {
  KomgaConnectionResult,
  KomgaFilterOptions,
  KomgaLibrary,
  KomgaPageMetadata,
  KomgaSearchMetadata,
} from "./models.js";
import type { KomgaOnDeckItem, KomgaPagedList, KomgaSeriesSummary } from "./parsers.js";
import type KomgaConfig from "./pbconfig.js";
import { KOMGA_SORTING_OPTIONS, KomgaAdvancedSearchForm, resolveSortParameter } from "./search.js";
import { KomgaSettingsForm } from "./settings.js";

export interface KomgaClientContract {
  getLibraries(): Promise<KomgaLibrary[]>;
  getFilterOptions(): Promise<KomgaFilterOptions>;
  testConnection(): Promise<KomgaConnectionResult>;
  getRecentlyUpdatedSeries(page?: number): Promise<KomgaPagedList<KomgaSeriesSummary>>;
  getRecentlyAddedSeries(page?: number): Promise<KomgaPagedList<KomgaSeriesSummary>>;
  getOnDeckBooks(page?: number): Promise<KomgaPagedList<KomgaOnDeckItem>>;
  getLibrarySeries(libraryId: string, page?: number): Promise<KomgaPagedList<KomgaSeriesSummary>>;
  searchSeries(params: KomgaSearchParams): Promise<KomgaPagedList<KomgaSeriesSummary>>;
  resolvePastedUrl(query: string): Promise<PagedResults<SearchResultItem> | undefined>;
  getMangaDetails(mangaId: string): Promise<SourceManga>;
  getChapters(sourceManga: SourceManga, sinceDate?: Date): Promise<Chapter[]>;
  getChapterDetails(chapter: Chapter): Promise<ChapterDetails>;
  invalidateCaches(): void;
}

export const KOMGA_SECTIONS = {
  ON_DECK: "on_deck",
  RECENTLY_UPDATED: "recently_updated",
  RECENTLY_ADDED: "recently_added",
} as const;

export const LIBRARY_SECTION_PREFIX = "library:";

export const librarySectionId = (libraryId: string): string =>
  `${LIBRARY_SECTION_PREFIX}${libraryId}`;

const simpleItems = (
  page: KomgaPagedList<KomgaSeriesSummary>,
): PagedResults<DiscoverSectionItem> => ({
  items: page.items.map((item) => ({
    type: "simpleCarouselItem",
    mangaId: item.mangaId,
    title: item.title,
    imageUrl: item.imageUrl,
    ...(item.subtitle && { subtitle: item.subtitle }),
    contentRating: item.contentRating,
  })),
  ...(page.nextPage !== undefined && {
    metadata: { page: page.nextPage } satisfies KomgaPageMetadata,
  }),
});

const prominentItems = (
  page: KomgaPagedList<KomgaSeriesSummary>,
): PagedResults<DiscoverSectionItem> => ({
  items: page.items.map((item) => ({
    type: "prominentCarouselItem",
    mangaId: item.mangaId,
    title: item.title,
    imageUrl: item.imageUrl,
    ...(item.subtitle && { subtitle: item.subtitle }),
    contentRating: item.contentRating,
  })),
  ...(page.nextPage !== undefined && {
    metadata: { page: page.nextPage } satisfies KomgaPageMetadata,
  }),
});

const onDeckItems = (page: KomgaPagedList<KomgaOnDeckItem>): PagedResults<DiscoverSectionItem> => ({
  items: page.items.map((item) => ({
    type: "chapterUpdatesCarouselItem",
    mangaId: item.mangaId,
    chapterId: item.chapterId,
    title: item.title,
    imageUrl: item.imageUrl,
    ...(item.subtitle && { subtitle: item.subtitle }),
    ...(item.publishDate && { publishDate: item.publishDate }),
    contentRating: item.contentRating,
  })),
  ...(page.nextPage !== undefined && {
    metadata: { page: page.nextPage } satisfies KomgaPageMetadata,
  }),
});

const searchItems = (page: KomgaPagedList<KomgaSeriesSummary>): PagedResults<SearchResultItem> => ({
  items: page.items.map((item) => ({
    mangaId: item.mangaId,
    title: item.title,
    imageUrl: item.imageUrl,
    ...(item.subtitle && { subtitle: item.subtitle }),
    contentRating: item.contentRating,
  })),
  ...(page.nextPage !== undefined && {
    metadata: { page: page.nextPage } satisfies KomgaPageMetadata,
  }),
});

export class KomgaExtension implements ExtensionImpl<typeof KomgaConfig> {
  private readonly rateLimiter = new BasicRateLimiter("komgaRateLimiter", {
    numberOfRequests: 25,
    bufferInterval: 1,
    ignoreImages: true,
  });
  private readonly interceptor = new KomgaInterceptor();

  constructor(private readonly client: KomgaClientContract = new KomgaClient()) {}

  async initialise(): Promise<void> {
    this.rateLimiter.registerInterceptor();
    this.interceptor.registerInterceptor();
  }

  async getSettingsForm(): Promise<Form> {
    let libraries: KomgaLibrary[] = [];
    if (hasConfiguredKomgaServer()) {
      try {
        libraries = await this.client.getLibraries();
      } catch {
        // Always open Settings cleanly even when the server is currently unreachable.
      }
    }
    return new KomgaSettingsForm(
      {
        testConnection: () => this.client.testConnection(),
        onSettingsChanged: () => this.client.invalidateCaches(),
      },
      libraries,
    );
  }

  async getDiscoverSections(): Promise<DiscoverSection[]> {
    const sections: DiscoverSection[] = [
      {
        id: KOMGA_SECTIONS.ON_DECK,
        title: "On deck",
        type: DiscoverSectionType.chapterUpdates,
      },
      {
        id: KOMGA_SECTIONS.RECENTLY_UPDATED,
        title: "Recently updated",
        type: DiscoverSectionType.simpleCarousel,
      },
      {
        id: KOMGA_SECTIONS.RECENTLY_ADDED,
        title: "Recently added",
        type: DiscoverSectionType.prominentCarousel,
      },
    ];

    if (!hasConfiguredKomgaServer()) return sections;

    try {
      const libraries = (await this.client.getLibraries()).filter(
        (library) => !library.unavailable,
      );
      const defaultLibraryId = getDefaultLibraryId();
      const visibleLibraries = defaultLibraryId
        ? libraries.filter((library) => library.id === defaultLibraryId)
        : libraries;
      for (const library of visibleLibraries) {
        sections.push({
          id: librarySectionId(library.id),
          title: library.name,
          type: DiscoverSectionType.simpleCarousel,
        });
      }
    } catch {
      // Keep base discover sections so item loading surfaces the exact connection error.
    }

    return sections;
  }

  async getDiscoverSectionItems(
    section: DiscoverSection,
    metadata: KomgaPageMetadata | null | undefined,
  ): Promise<PagedResults<DiscoverSectionItem>> {
    const page = metadata?.page ?? 0;

    if (section.id === KOMGA_SECTIONS.ON_DECK) {
      return onDeckItems(await this.client.getOnDeckBooks(page));
    }
    if (section.id === KOMGA_SECTIONS.RECENTLY_UPDATED) {
      return simpleItems(await this.client.getRecentlyUpdatedSeries(page));
    }
    if (section.id === KOMGA_SECTIONS.RECENTLY_ADDED) {
      return prominentItems(await this.client.getRecentlyAddedSeries(page));
    }
    if (section.id.startsWith(LIBRARY_SECTION_PREFIX)) {
      const libraryId = section.id.slice(LIBRARY_SECTION_PREFIX.length);
      if (!libraryId) return { items: [] };
      return simpleItems(await this.client.getLibrarySeries(libraryId, page));
    }
    return { items: [] };
  }

  async getSortingOptions(_query: SearchQuery<KomgaSearchMetadata>): Promise<SortingOption[]> {
    return KOMGA_SORTING_OPTIONS;
  }

  async getAdvancedSearchForm(
    query: SearchQuery<KomgaSearchMetadata>,
  ): Promise<AdvancedSearchForm> {
    const options = await this.client.getFilterOptions();
    return new KomgaAdvancedSearchForm(query, options);
  }

  async getSearchResults(
    query: SearchQuery<KomgaSearchMetadata>,
    metadata: KomgaPageMetadata | null | undefined,
    sortingOption?: SortingOption,
  ): Promise<PagedResults<SearchResultItem>> {
    const page = metadata?.page ?? 0;
    if (page === 0) {
      const pasted = await this.client.resolvePastedUrl(query.title ?? "");
      if (pasted) return pasted;
    }

    const search = query.title?.trim();
    const filter = query.metadata ?? {};
    const result = await this.client.searchSeries({
      ...(search && { search }),
      ...(filter.libraries && filter.libraries.length > 0 && { libraryIds: filter.libraries }),
      ...(filter.statuses && filter.statuses.length > 0 && { statuses: filter.statuses }),
      ...(filter.genres && filter.genres.length > 0 && { genres: filter.genres }),
      ...(filter.tags && filter.tags.length > 0 && { tags: filter.tags }),
      sort: resolveSortParameter(sortingOption),
      page,
    });
    return searchItems(result);
  }

  async getMangaDetails(mangaId: string): Promise<SourceManga> {
    return this.client.getMangaDetails(mangaId);
  }

  async getChapters(sourceManga: SourceManga, sinceDate?: Date): Promise<Chapter[]> {
    return this.client.getChapters(sourceManga, sinceDate);
  }

  async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
    return this.client.getChapterDetails(chapter);
  }
}

export const Komga = new KomgaExtension();
