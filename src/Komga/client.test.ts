import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import type { Request, Response } from "@paperback/types";

import { KomgaClient } from "./client.js";
import type { KomgaServerConfig } from "./config.js";
import {
  FIXTURE_BOOKS_PAGE,
  FIXTURE_LIBRARIES,
  FIXTURE_ON_DECK_PAGE,
  FIXTURE_PAGES,
  FIXTURE_SERIES,
  FIXTURE_SERIES_PAGE,
  FIXTURE_USER,
  TEST_SERVER_URL,
} from "./test-fixtures.js";

const originalApplication = globalThis.Application;

let requests: Request[] = [];
let routes: Record<string, { status?: number; body: unknown }> = {};

const jsonResponse = (request: Request, status: number, body: unknown): [Response, ArrayBuffer] => [
  { url: request.url, status, headers: { "content-type": "application/json" }, cookies: [] },
  new TextEncoder().encode(JSON.stringify(body)).buffer,
];

beforeEach(() => {
  requests = [];
  routes = {
    "/api/v1/libraries": { body: FIXTURE_LIBRARIES },
    "/api/v2/users/me": { body: FIXTURE_USER },
    "/api/v1/genres": { body: ["Fantasy", "Sci-Fi"] },
    "/api/v1/tags/series": { body: ["Magic", "Seinen"] },
    "/api/v1/series": { body: FIXTURE_SERIES_PAGE },
    "/api/v1/books/ondeck": { body: FIXTURE_ON_DECK_PAGE },
    "/api/v1/series/0SER000000001": { body: FIXTURE_SERIES },
    "/api/v1/series/0SER000000001/books": { body: FIXTURE_BOOKS_PAGE },
    "/api/v1/books/0BOOK00000002/pages": { body: FIXTURE_PAGES },
  };
  Object.assign(globalThis, {
    Application: {
      arrayBufferToUTF8String: (buffer: ArrayBuffer) => new TextDecoder().decode(buffer),
      scheduleRequest: async (request: Request): Promise<[Response, ArrayBuffer]> => {
        requests.push(request);
        const path = new URL(request.url).pathname;
        const route = routes[path];
        if (!route) return jsonResponse(request, 404, { error: "Not Found" });
        return jsonResponse(request, route.status ?? 200, route.body);
      },
    },
  });
});

afterEach(() => {
  Object.assign(globalThis, { Application: originalApplication });
});

const defaultConfig = (overrides: Partial<KomgaServerConfig> = {}): KomgaServerConfig => ({
  serverUrl: TEST_SERVER_URL,
  authMode: "api_key",
  apiKey: "test-api-key",
  ...overrides,
});

describe("KomgaClient", () => {
  it("fetches and caches libraries, filter options, series details, books, and pages", async () => {
    const client = new KomgaClient(() => defaultConfig());

    const filters = await client.getFilterOptions();
    assert.equal(filters.libraries.length, 3);
    assert.deepEqual(filters.genres, ["Fantasy", "Sci-Fi"]);
    assert.deepEqual(filters.tags, ["Magic", "Seinen"]);

    const details = await client.getMangaDetails("0SER000000001");
    assert.equal(details.mangaInfo.primaryTitle, "Witch Hat Atelier");
    assert.equal(details.mangaInfo.additionalInfo?.["Library"], "Manga");

    // Second call hits seriesDetailsCache and librariesCache without extra network requests.
    const requestCountBefore = requests.length;
    await client.getMangaDetails("0SER000000001");
    assert.equal(requests.length, requestCountBefore);

    const chapters = await client.getChapters(details);
    assert.equal(chapters.length, 2);

    // sinceDate retains backfilled books whose creationDate is newer even with an older releaseDate.
    const recentChapters = await client.getChapters(details, new Date("2026-02-01T00:00:00Z"));
    assert.deepEqual(
      recentChapters.map((chapter) => chapter.chapterId),
      ["0BOOK00000002"],
    );

    const pages = await client.getChapterDetails(chapters[0]!);
    assert.equal(pages.type, "images");
    assert.equal(pages.pages.length, 5);
  });

  it("tests connection cleanly and surfaces auth/connectivity failures", async () => {
    const client = new KomgaClient(() => defaultConfig());
    const ok = await client.testConnection();
    assert.equal(ok.connected, true);
    assert.equal(ok.userEmail, "reader@example.invalid");
    assert.equal(ok.message, "Connected as reader@example.invalid (2 libraries)");

    routes["/api/v1/libraries"] = { status: 401, body: { error: "Unauthorized" } };
    const unauthorized = await client.testConnection();
    assert.equal(unauthorized.connected, false);
    assert.match(unauthorized.message, /HTTP 401/);

    const unconfigured = new KomgaClient(() => ({ serverUrl: "", authMode: "api_key" }));
    const missing = await unconfigured.testConnection();
    assert.equal(missing.connected, false);
    assert.match(missing.message, /server URL is not configured/i);
  });

  it("applies default library scope to discovery and search unless overridden", async () => {
    const client = new KomgaClient(() => defaultConfig({ defaultLibraryId: "0LIBMANGA0001" }));

    await client.getRecentlyUpdatedSeries(0);
    assert.match(requests.at(-1)?.url ?? "", /library_id=0LIBMANGA0001/);
    assert.match(requests.at(-1)?.url ?? "", /sort=lastModified%2Cdesc/);

    await client.getRecentlyAddedSeries(1);
    assert.match(requests.at(-1)?.url ?? "", /sort=createdDate%2Cdesc/);
    assert.match(requests.at(-1)?.url ?? "", /page=1/);

    await client.getOnDeckBooks(0);
    assert.match(requests.at(-1)?.url ?? "", /\/api\/v1\/books\/ondeck\?library_id=0LIBMANGA0001/);

    await client.searchSeries({ libraryIds: ["0LIBCOMICS002"], search: "Saga" });
    assert.match(requests.at(-1)?.url ?? "", /library_id=0LIBCOMICS002/);
    assert.doesNotMatch(requests.at(-1)?.url ?? "", /0LIBMANGA0001/);
  });

  it("resolves pasted Komga series URLs directly", async () => {
    const client = new KomgaClient(() => defaultConfig());
    const resolved = await client.resolvePastedUrl(`${TEST_SERVER_URL}/series/0SER000000001`);
    assert.equal(resolved?.items.length, 1);
    assert.equal(resolved?.items[0]?.mangaId, "0SER000000001");
    assert.equal(resolved?.items[0]?.title, "Witch Hat Atelier");
  });
});
