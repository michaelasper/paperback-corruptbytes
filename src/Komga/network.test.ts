import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import type { Request, Response } from "@paperback/types";

import { SourceHttpError } from "../shared/http.js";
import type { KomgaValidatedConfig } from "./config.js";
import {
  buildBookPageImageUrl,
  buildBookPagesUrl,
  buildLibrariesUrl,
  buildOnDeckUrl,
  buildSeriesBooksUrl,
  buildSeriesListUrl,
  classifyKomgaError,
  fetchKomgaJson,
} from "./network.js";
import { TEST_SERVER_URL } from "./test-fixtures.js";

const originalApplication = globalThis.Application;

const TEST_CONFIG: KomgaValidatedConfig = {
  serverUrl: TEST_SERVER_URL,
  authMode: "api_key",
  authHeaders: { "X-API-Key": "test-key" },
};

beforeEach(() => {
  Object.assign(globalThis, {
    Application: {
      arrayBufferToUTF8String: (buffer: ArrayBuffer) => new TextDecoder().decode(buffer),
      scheduleRequest: async (request: Request): Promise<[Response, ArrayBuffer]> => [
        { url: request.url, status: 200, headers: {}, cookies: [] },
        new TextEncoder().encode("[]").buffer,
      ],
    },
  });
});

afterEach(() => {
  Object.assign(globalThis, { Application: originalApplication });
});

describe("Komga network URL builders and error classification", () => {
  it("builds Komga REST v1 series, books, on-deck, and page URLs", () => {
    assert.equal(buildLibrariesUrl(TEST_SERVER_URL), `${TEST_SERVER_URL}/api/v1/libraries`);
    assert.equal(
      buildSeriesListUrl(TEST_SERVER_URL, {
        search: "witch hat",
        libraryIds: ["0LIB1", "0LIB2"],
        statuses: ["ONGOING", "HIATUS"],
        genres: ["Fantasy"],
        tags: ["Slice of Life"],
        sort: "lastModified,desc",
        page: 2,
        size: 15,
      }),
      `${TEST_SERVER_URL}/api/v1/series?deleted=false&search=witch%20hat&library_id=0LIB1&library_id=0LIB2&status=ONGOING&status=HIATUS&genre=Fantasy&tag=Slice%20of%20Life&sort=lastModified%2Cdesc&page=2&size=15`,
    );
    assert.equal(
      buildOnDeckUrl(TEST_SERVER_URL, { libraryIds: ["0LIB1"], page: 1, size: 10 }),
      `${TEST_SERVER_URL}/api/v1/books/ondeck?library_id=0LIB1&page=1&size=10`,
    );
    assert.equal(
      buildSeriesBooksUrl(TEST_SERVER_URL, "0SER1"),
      `${TEST_SERVER_URL}/api/v1/series/0SER1/books?unpaged=true&deleted=false&sort=metadata.numberSort%2Cdesc`,
    );
    assert.equal(
      buildBookPagesUrl(TEST_SERVER_URL, "0BOOK1"),
      `${TEST_SERVER_URL}/api/v1/books/0BOOK1/pages`,
    );
    assert.equal(
      buildBookPageImageUrl(TEST_SERVER_URL, "0BOOK1", 1, false),
      `${TEST_SERVER_URL}/api/v1/books/0BOOK1/pages/1`,
    );
    assert.equal(
      buildBookPageImageUrl(TEST_SERVER_URL, "0BOOK1", 3, true),
      `${TEST_SERVER_URL}/api/v1/books/0BOOK1/pages/3?convert=png`,
    );
  });

  it("rejects unsafe path traversal IDs in URL builders", () => {
    assert.throws(() => buildSeriesBooksUrl(TEST_SERVER_URL, "../etc"), /Invalid Komga series ID/);
    assert.throws(() => buildBookPagesUrl(TEST_SERVER_URL, "a/b"), /Invalid Komga book ID/);
    assert.throws(() => buildBookPageImageUrl(TEST_SERVER_URL, "0BOOK1", 0, false), /page number/i);
  });

  it("classifies HTTP 401, 403, 404, 429, 5xx, and transport failures clearly", () => {
    assert.match(
      classifyKomgaError(new SourceHttpError("Komga", 401), TEST_SERVER_URL).message,
      /401/,
    );
    assert.match(
      classifyKomgaError(new SourceHttpError("Komga", 403), TEST_SERVER_URL).message,
      /403/,
    );
    assert.match(
      classifyKomgaError(new SourceHttpError("Komga", 404), TEST_SERVER_URL).message,
      /404/,
    );
    assert.match(
      classifyKomgaError(new SourceHttpError("Komga", 429), TEST_SERVER_URL).message,
      /429/,
    );
    assert.match(
      classifyKomgaError(new SourceHttpError("Komga", 502), TEST_SERVER_URL).message,
      /502/,
    );
    assert.match(
      classifyKomgaError(new Error("ECONNREFUSED"), TEST_SERVER_URL).message,
      /Could not reach the Komga server/,
    );
  });

  it("attaches auth headers and blocks cross-origin response URLs", async () => {
    let capturedRequest: Request | undefined;
    Object.assign(globalThis.Application, {
      scheduleRequest: async (request: Request): Promise<[Response, ArrayBuffer]> => {
        capturedRequest = request;
        return [
          { url: request.url, status: 200, headers: {}, cookies: [] },
          new TextEncoder().encode('[{"id":"0LIB1","name":"Manga"}]').buffer,
        ];
      },
    });

    const data = await fetchKomgaJson<Array<{ id: string }>>(
      buildLibrariesUrl(TEST_SERVER_URL),
      TEST_CONFIG,
    );
    assert.equal(data[0]?.id, "0LIB1");
    assert.equal(capturedRequest?.headers?.["X-API-Key"], "test-key");
    assert.equal(capturedRequest?.headers?.["Accept"], "application/json");

    Object.assign(globalThis.Application, {
      scheduleRequest: async (): Promise<[Response, ArrayBuffer]> => [
        { url: "https://evil.example/api/v1/libraries", status: 200, headers: {}, cookies: [] },
        new TextEncoder().encode("[]").buffer,
      ],
    });

    await assert.rejects(
      () => fetchKomgaJson(buildLibrariesUrl(TEST_SERVER_URL), TEST_CONFIG),
      /not trusted/i,
    );
  });

  it("maps HTTP 401 responses to clear authentication errors", async () => {
    Object.assign(globalThis.Application, {
      scheduleRequest: async (request: Request): Promise<[Response, ArrayBuffer]> => [
        { url: request.url, status: 401, headers: {}, cookies: [] },
        new TextEncoder().encode("Unauthorized").buffer,
      ],
    });

    await assert.rejects(
      () => fetchKomgaJson(buildLibrariesUrl(TEST_SERVER_URL), TEST_CONFIG),
      /authentication failed \(HTTP 401\)/i,
    );
  });
});
