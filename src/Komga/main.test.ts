import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import {
  ContentRating,
  DiscoverSectionType,
  type Chapter,
  type ChapterDetails,
  type PagedResults,
  type SearchResultItem,
  type SourceManga,
} from "@paperback/types";

import type { KomgaSearchParams } from "./client.js";
import {
  KOMGA_API_KEY_SECRET_KEY,
  KOMGA_DEFAULT_LIBRARY_KEY,
  KOMGA_SERVER_URL_KEY,
} from "./config.js";
import {
  KOMGA_SECTIONS,
  Komga,
  KomgaExtension,
  librarySectionId,
  type KomgaClientContract,
} from "./main.js";
import { KOMGA_SORTING_OPTIONS } from "./search.js";
import { TEST_SERVER_URL } from "./test-fixtures.js";

const originalApplication = globalThis.Application;

let state = new Map<string, unknown>();
let secureState = new Map<string, unknown>();

class FakeKomgaClient implements KomgaClientContract {
  lastSearchParams?: KomgaSearchParams;
  lastLibraryRequest?: { libraryId: string; page?: number };
  invalidations = 0;

  async getLibraries() {
    return [
      { id: "0LIBMANGA0001", name: "Manga", unavailable: false },
      { id: "0LIBCOMICS002", name: "Comics", unavailable: false },
      { id: "0LIBOFFLINE03", name: "Offline", unavailable: true },
    ];
  }

  async getFilterOptions() {
    return {
      libraries: await this.getLibraries(),
      genres: ["Fantasy"],
      tags: ["Magic"],
    };
  }

  async testConnection() {
    return {
      connected: true,
      message: "Connected (2 libraries)",
      libraries: await this.getLibraries(),
    };
  }

  async getRecentlyUpdatedSeries(page = 0) {
    return {
      items: [
        {
          mangaId: "0SER1",
          title: "Updated Series",
          imageUrl: `${TEST_SERVER_URL}/api/v1/series/0SER1/thumbnail`,
          subtitle: "Ongoing · 4 books",
          contentRating: ContentRating.EVERYONE,
        },
      ],
      nextPage: page + 1,
    };
  }

  async getRecentlyAddedSeries() {
    return {
      items: [
        {
          mangaId: "0SER2",
          title: "Added Series",
          imageUrl: `${TEST_SERVER_URL}/api/v1/series/0SER2/thumbnail`,
          contentRating: ContentRating.EVERYONE,
        },
      ],
    };
  }

  async getOnDeckBooks() {
    return {
      items: [
        {
          mangaId: "0SER1",
          chapterId: "0BOOK1",
          title: "Updated Series",
          subtitle: "Vol. 1 · Page 5/24",
          imageUrl: `${TEST_SERVER_URL}/api/v1/books/0BOOK1/thumbnail`,
          publishDate: new Date("2026-03-14T10:00:00Z"),
          contentRating: ContentRating.EVERYONE,
        },
      ],
    };
  }

  async getLibrarySeries(libraryId: string, page?: number) {
    this.lastLibraryRequest = { libraryId, page };
    return {
      items: [
        {
          mangaId: "0SER3",
          title: `Series in ${libraryId}`,
          imageUrl: `${TEST_SERVER_URL}/api/v1/series/0SER3/thumbnail`,
          contentRating: ContentRating.EVERYONE,
        },
      ],
    };
  }

  async searchSeries(params: KomgaSearchParams) {
    this.lastSearchParams = params;
    return {
      items: [
        {
          mangaId: "0SER1",
          title: "Witch Hat Atelier",
          imageUrl: `${TEST_SERVER_URL}/api/v1/series/0SER1/thumbnail`,
          contentRating: ContentRating.EVERYONE,
        },
      ],
      nextPage: 1,
    };
  }

  async resolvePastedUrl(query: string): Promise<PagedResults<SearchResultItem> | undefined> {
    if (query.startsWith(`${TEST_SERVER_URL}/series/`)) {
      return {
        items: [
          {
            mangaId: "0SER1",
            title: "Pasted Series",
            imageUrl: `${TEST_SERVER_URL}/api/v1/series/0SER1/thumbnail`,
            contentRating: ContentRating.EVERYONE,
          },
        ],
      };
    }
    return undefined;
  }

  async getMangaDetails(mangaId: string): Promise<SourceManga> {
    return {
      mangaId,
      mangaInfo: {
        primaryTitle: "Witch Hat Atelier",
        secondaryTitles: [],
        thumbnailUrl: `${TEST_SERVER_URL}/api/v1/series/${mangaId}/thumbnail`,
        synopsis: "Synopsis",
        contentRating: ContentRating.EVERYONE,
      },
    };
  }

  async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
    return [
      {
        chapterId: "0BOOK1",
        sourceManga,
        langCode: "en",
        chapNum: 1,
      },
    ];
  }

  async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
    return {
      id: chapter.chapterId,
      mangaId: chapter.sourceManga.mangaId,
      type: "images",
      pages: [`${TEST_SERVER_URL}/api/v1/books/${chapter.chapterId}/pages/1`],
    };
  }

  invalidateCaches(): void {
    this.invalidations += 1;
  }
}

beforeEach(() => {
  state = new Map();
  secureState = new Map();
  Object.assign(globalThis, {
    Application: {
      Selector: () => "selector",
      registerInterceptor: () => undefined,
      setRedirectHandler: () => undefined,
      formDidChange: () => undefined,
      getState: (key: string) => state.get(key),
      setState: (value: unknown, key: string) => state.set(key, value),
      getSecureState: (key: string) => secureState.get(key),
      setSecureState: (value: unknown, key: string) => secureState.set(key, value),
    },
  });
});

afterEach(() => {
  Object.assign(globalThis, { Application: originalApplication });
});

describe("KomgaExtension", () => {
  it("exports a singleton Komga instance", () => {
    assert.ok(Komga instanceof KomgaExtension);
  });

  it("shows base discover sections when unconfigured and adds per-library rails when configured", async () => {
    const client = new FakeKomgaClient();
    const extension = new KomgaExtension(client);

    const unconfigured = await extension.getDiscoverSections();
    assert.deepEqual(
      unconfigured.map((section) => section.id),
      [KOMGA_SECTIONS.ON_DECK, KOMGA_SECTIONS.RECENTLY_UPDATED, KOMGA_SECTIONS.RECENTLY_ADDED],
    );

    state.set(KOMGA_SERVER_URL_KEY, TEST_SERVER_URL);
    secureState.set(KOMGA_API_KEY_SECRET_KEY, "demo-key");

    const configured = await extension.getDiscoverSections();
    assert.deepEqual(
      configured.map((section) => section.id),
      [
        KOMGA_SECTIONS.ON_DECK,
        KOMGA_SECTIONS.RECENTLY_UPDATED,
        KOMGA_SECTIONS.RECENTLY_ADDED,
        librarySectionId("0LIBMANGA0001"),
        librarySectionId("0LIBCOMICS002"),
      ],
    );

    state.set(KOMGA_DEFAULT_LIBRARY_KEY, "0LIBMANGA0001");
    const scoped = await extension.getDiscoverSections();
    assert.deepEqual(
      scoped.map((section) => section.id),
      [
        KOMGA_SECTIONS.ON_DECK,
        KOMGA_SECTIONS.RECENTLY_UPDATED,
        KOMGA_SECTIONS.RECENTLY_ADDED,
        librarySectionId("0LIBMANGA0001"),
      ],
    );
  });

  it("routes On Deck, Recently Updated, Recently Added, and Library discover items", async () => {
    const client = new FakeKomgaClient();
    const extension = new KomgaExtension(client);

    const onDeck = await extension.getDiscoverSectionItems(
      { id: KOMGA_SECTIONS.ON_DECK, title: "On deck", type: DiscoverSectionType.chapterUpdates },
      undefined,
    );
    assert.equal(onDeck.items[0]?.type, "chapterUpdatesCarouselItem");

    const updated = await extension.getDiscoverSectionItems(
      {
        id: KOMGA_SECTIONS.RECENTLY_UPDATED,
        title: "Recently updated",
        type: DiscoverSectionType.simpleCarousel,
      },
      { page: 1 },
    );
    assert.equal(updated.items[0]?.type, "simpleCarouselItem");
    assert.deepEqual(updated.metadata, { page: 2 });

    const added = await extension.getDiscoverSectionItems(
      {
        id: KOMGA_SECTIONS.RECENTLY_ADDED,
        title: "Recently added",
        type: DiscoverSectionType.prominentCarousel,
      },
      undefined,
    );
    assert.equal(added.items[0]?.type, "prominentCarouselItem");

    const library = await extension.getDiscoverSectionItems(
      {
        id: librarySectionId("0LIBMANGA0001"),
        title: "Manga",
        type: DiscoverSectionType.simpleCarousel,
      },
      undefined,
    );
    assert.equal(library.items[0]?.type, "simpleCarouselItem");
    assert.deepEqual(client.lastLibraryRequest, { libraryId: "0LIBMANGA0001", page: 0 });
  });

  it("handles search queries, filters, sorting, pagination, and pasted URLs", async () => {
    const client = new FakeKomgaClient();
    const extension = new KomgaExtension(client);

    const pasted = await extension.getSearchResults(
      { title: `${TEST_SERVER_URL}/series/0SER1` },
      undefined,
    );
    assert.equal(pasted.items[0]?.title, "Pasted Series");

    const results = await extension.getSearchResults(
      {
        title: "Witch",
        metadata: {
          libraries: ["0LIBMANGA0001"],
          statuses: ["ONGOING"],
          genres: ["Fantasy"],
          tags: ["Magic"],
        },
      },
      { page: 0 },
      KOMGA_SORTING_OPTIONS[2],
    );
    assert.equal(results.items[0]?.title, "Witch Hat Atelier");
    assert.deepEqual(results.metadata, { page: 1 });
    assert.deepEqual(client.lastSearchParams, {
      search: "Witch",
      libraryIds: ["0LIBMANGA0001"],
      statuses: ["ONGOING"],
      genres: ["Fantasy"],
      tags: ["Magic"],
      sort: "lastModified,desc",
      page: 0,
    });
  });

  it("opens Settings cleanly even when the server is unreachable", async () => {
    const client = new FakeKomgaClient();
    client.getLibraries = async () => {
      throw new Error("Offline");
    };
    state.set(KOMGA_SERVER_URL_KEY, TEST_SERVER_URL);
    secureState.set(KOMGA_API_KEY_SECRET_KEY, "demo-key");

    const extension = new KomgaExtension(client);
    const form = await extension.getSettingsForm();
    assert.ok(form.getSections().length >= 3);
  });
});
