import {
  DEFAULT_MAX_RESPONSE_BYTES,
  SourceHttpError,
  fetchSourceJson,
  requestContext,
} from "../shared/http.js";
import { validateOpaqueId } from "../shared/ids.js";
import { isKomgaServerUrl, type KomgaValidatedConfig } from "./config.js";
import type { KomgaSeriesStatus } from "./models.js";

export const KOMGA_SOURCE_NAME = "Komga";
export const KOMGA_PAGE_SIZE = 20;
export const KOMGA_MAX_JSON_BYTES = DEFAULT_MAX_RESPONSE_BYTES;

const encodeQuery = (params: Array<[string, string]>): string => {
  if (params.length === 0) return "";
  return `?${params
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&")}`;
};

const requireId = (id: string, label: string): string => {
  const safeId = validateOpaqueId(id);
  if (!safeId) throw new Error(`Invalid Komga ${label} ID.`);
  return safeId;
};

export const buildLibrariesUrl = (serverUrl: string): string => `${serverUrl}/api/v1/libraries`;

export const buildCurrentUserUrl = (serverUrl: string): string => `${serverUrl}/api/v2/users/me`;

export const buildGenresUrl = (serverUrl: string, libraryIds: readonly string[] = []): string => {
  const params: Array<[string, string]> = [];
  for (const id of libraryIds) {
    const safeId = validateOpaqueId(id);
    if (safeId) params.push(["library_id", safeId]);
  }
  return `${serverUrl}/api/v1/genres${encodeQuery(params)}`;
};

export const buildSeriesTagsUrl = (
  serverUrl: string,
  libraryIds: readonly string[] = [],
): string => {
  const params: Array<[string, string]> = [];
  for (const id of libraryIds) {
    const safeId = validateOpaqueId(id);
    if (safeId) params.push(["library_id", safeId]);
  }
  return `${serverUrl}/api/v1/tags/series${encodeQuery(params)}`;
};

export interface KomgaSeriesListQuery {
  search?: string;
  libraryIds?: readonly string[];
  statuses?: readonly KomgaSeriesStatus[];
  genres?: readonly string[];
  tags?: readonly string[];
  sort?: string;
  page?: number;
  size?: number;
}

export const buildSeriesListUrl = (serverUrl: string, query: KomgaSeriesListQuery = {}): string => {
  const params: Array<[string, string]> = [["deleted", "false"]];
  const search = query.search?.trim();
  if (search) params.push(["search", search]);

  for (const libraryId of query.libraryIds ?? []) {
    const safeId = validateOpaqueId(libraryId);
    if (safeId) params.push(["library_id", safeId]);
  }
  for (const status of query.statuses ?? []) {
    params.push(["status", status]);
  }
  for (const genre of query.genres ?? []) {
    const trimmed = genre.trim();
    if (trimmed) params.push(["genre", trimmed]);
  }
  for (const tag of query.tags ?? []) {
    const trimmed = tag.trim();
    if (trimmed) params.push(["tag", trimmed]);
  }
  if (query.sort) params.push(["sort", query.sort]);

  const page =
    typeof query.page === "number" && Number.isSafeInteger(query.page) && query.page >= 0
      ? query.page
      : 0;
  const size =
    typeof query.size === "number" && Number.isSafeInteger(query.size) && query.size > 0
      ? query.size
      : KOMGA_PAGE_SIZE;
  params.push(["page", String(page)], ["size", String(size)]);

  return `${serverUrl}/api/v1/series${encodeQuery(params)}`;
};

export const buildOnDeckUrl = (
  serverUrl: string,
  options: { libraryIds?: readonly string[]; page?: number; size?: number } = {},
): string => {
  const params: Array<[string, string]> = [];
  for (const libraryId of options.libraryIds ?? []) {
    const safeId = validateOpaqueId(libraryId);
    if (safeId) params.push(["library_id", safeId]);
  }
  const page =
    typeof options.page === "number" && Number.isSafeInteger(options.page) && options.page >= 0
      ? options.page
      : 0;
  const size =
    typeof options.size === "number" && Number.isSafeInteger(options.size) && options.size > 0
      ? options.size
      : KOMGA_PAGE_SIZE;
  params.push(["page", String(page)], ["size", String(size)]);
  return `${serverUrl}/api/v1/books/ondeck${encodeQuery(params)}`;
};

export const buildSeriesDetailsUrl = (serverUrl: string, seriesId: string): string =>
  `${serverUrl}/api/v1/series/${encodeURIComponent(requireId(seriesId, "series"))}`;

export const buildSeriesShareUrl = (serverUrl: string, seriesId: string): string =>
  `${serverUrl}/series/${encodeURIComponent(requireId(seriesId, "series"))}`;

export const buildSeriesThumbnailUrl = (serverUrl: string, seriesId: string): string =>
  `${serverUrl}/api/v1/series/${encodeURIComponent(requireId(seriesId, "series"))}/thumbnail`;

export const buildBookThumbnailUrl = (serverUrl: string, bookId: string): string =>
  `${serverUrl}/api/v1/books/${encodeURIComponent(requireId(bookId, "book"))}/thumbnail`;

export const buildSeriesBooksUrl = (serverUrl: string, seriesId: string): string => {
  const safeId = requireId(seriesId, "series");
  const params: Array<[string, string]> = [
    ["unpaged", "true"],
    ["deleted", "false"],
    ["sort", "metadata.numberSort,desc"],
  ];
  return `${serverUrl}/api/v1/series/${encodeURIComponent(safeId)}/books${encodeQuery(params)}`;
};

export const buildBookPagesUrl = (serverUrl: string, bookId: string): string =>
  `${serverUrl}/api/v1/books/${encodeURIComponent(requireId(bookId, "book"))}/pages`;

export const buildBookPageImageUrl = (
  serverUrl: string,
  bookId: string,
  pageNumber: number,
  convertToPng: boolean,
): string => {
  if (!Number.isSafeInteger(pageNumber) || pageNumber < 1) {
    throw new Error("Invalid Komga page number.");
  }
  const safeId = requireId(bookId, "book");
  const suffix = convertToPng ? "?convert=png" : "";
  return `${serverUrl}/api/v1/books/${encodeURIComponent(safeId)}/pages/${pageNumber}${suffix}`;
};

export const classifyKomgaError = (error: unknown, serverUrl: string): Error => {
  if (error instanceof SourceHttpError) {
    if (error.status === 401) {
      return new Error(
        "Komga authentication failed (HTTP 401). Check your API key or email and password in Settings.",
      );
    }
    if (error.status === 403) {
      return new Error(
        "Komga access was denied (HTTP 403). Verify that your account or API key has permission to view this resource.",
      );
    }
    if (error.status === 404) {
      return new Error(
        "Komga resource was not found (HTTP 404). Verify your server URL or refresh the series.",
      );
    }
    if (error.status === 429) {
      return new Error("Komga rate limit reached (HTTP 429). Please wait and try again.");
    }
    if (error.status >= 500 && error.status <= 599) {
      return new Error(
        `Komga server returned an error (HTTP ${error.status}). Check that your Komga server is running.`,
      );
    }
    return new Error(error.message);
  }

  if (error instanceof Error) {
    if (
      error.message.startsWith("Komga ") ||
      error.message.startsWith("Invalid Komga ") ||
      error.message.startsWith("Could not reach ")
    ) {
      return error;
    }
  }

  return new Error(
    `Could not reach the Komga server at ${requestContext(serverUrl)}. Check your server URL, network or Tailscale connection, and that Komga is running.`,
  );
};

export const fetchKomgaJson = async <T>(
  url: string,
  config: KomgaValidatedConfig,
  maxBodyBytes = KOMGA_MAX_JSON_BYTES,
): Promise<T> => {
  try {
    return await fetchSourceJson<T>(
      {
        url,
        method: "GET",
        headers: {
          Accept: "application/json",
          ...config.authHeaders,
        },
      },
      {
        sourceName: KOMGA_SOURCE_NAME,
        maxBodyBytes,
        isResponseUrlAllowed: (requestUrl, responseUrl) =>
          isKomgaServerUrl(requestUrl, config.serverUrl) &&
          isKomgaServerUrl(responseUrl, config.serverUrl),
      },
    );
  } catch (error: unknown) {
    throw classifyKomgaError(error, config.serverUrl);
  }
};
