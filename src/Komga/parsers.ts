import {
  ContentRating,
  URL as PaperbackURL,
  type Chapter,
  type ChapterDetails,
  type SourceManga,
  type TagSection,
} from "@paperback/types";

import { contentRatingForTags } from "../shared/html.js";
import { encodePaperbackIdComponent, validateOpaqueId } from "../shared/ids.js";
import { isKomgaServerUrl, normalizeKomgaServerUrl } from "./config.js";
import type {
  KomgaAuthorDto,
  KomgaBookDto,
  KomgaLibrary,
  KomgaLibraryDto,
  KomgaPageDto,
  KomgaPageResponse,
  KomgaSeriesDto,
  KomgaSeriesStatus,
} from "./models.js";
import {
  buildBookPageImageUrl,
  buildBookThumbnailUrl,
  buildSeriesShareUrl,
  buildSeriesThumbnailUrl,
} from "./network.js";

const DIRECT_IMAGE_MEDIA_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

const AUTHOR_ROLES = new Set(["writer", "author", "story", "script", "original creator"]);
const ARTIST_ROLES = new Set(["penciller", "inker", "colorist", "artist", "illustrator", "cover"]);

const VOLUME_PATTERN = /(?:^|[\s._(-])(?:vol(?:ume)?\.?|v)\s*0*(\d+(?:\.\d+)?)(?=$|[\s._)-])/i;

const SERIES_STATUS_LABELS: Record<KomgaSeriesStatus, string> = {
  ONGOING: "Ongoing",
  ENDED: "Completed",
  ABANDONED: "Dropped",
  HIATUS: "Hiatus",
};

const READING_DIRECTION_LABELS: Record<string, string> = {
  LEFT_TO_RIGHT: "Left to right",
  RIGHT_TO_LEFT: "Right to left",
  VERTICAL: "Vertical",
  WEBTOON: "Webtoon",
};

const MEDIA_FORMAT_LABELS: Array<[RegExp, string]> = [
  [/(?:comicbook\+zip|x-cbz|application\/zip)/i, "CBZ"],
  [/(?:comicbook-rar|x-cbr|x-rar-compressed|vnd\.rar)/i, "CBR"],
  [/(?:x-cb7|x-7z-compressed)/i, "CB7"],
  [/(?:x-cbt|x-tar)/i, "CBT"],
  [/application\/pdf/i, "PDF"],
  [/application\/epub\+zip/i, "EPUB"],
];

export interface KomgaSeriesSummary {
  mangaId: string;
  title: string;
  imageUrl: string;
  subtitle?: string;
  contentRating: ContentRating;
}

export interface KomgaOnDeckItem {
  mangaId: string;
  chapterId: string;
  title: string;
  subtitle?: string;
  imageUrl: string;
  publishDate?: Date;
  contentRating: ContentRating;
}

export interface KomgaPagedList<T> {
  items: T[];
  nextPage?: number;
}

const cleanText = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.replace(/\r\n?/g, "\n").trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const parseDate = (value: unknown): Date | undefined => {
  const text = cleanText(value);
  if (!text) return undefined;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T00:00:00Z` : text;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

const dedupeStrings = (values: readonly (string | undefined)[]): string[] => {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const raw of values) {
    const text = cleanText(raw);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(text);
  }
  return result;
};

const inferContentRating = (
  ageRating: number | null | undefined,
  labels: readonly string[],
): ContentRating => {
  if (typeof ageRating === "number" && Number.isFinite(ageRating)) {
    if (ageRating >= 18) return ContentRating.ADULT;
    if (ageRating >= 16) return ContentRating.MATURE;
  }
  return contentRatingForTags(labels);
};

export const mapKomgaStatus = (status: unknown): string | undefined => {
  const normalized = cleanText(status)?.toUpperCase();
  if (!normalized) return undefined;
  if (normalized in SERIES_STATUS_LABELS) {
    return SERIES_STATUS_LABELS[normalized as KomgaSeriesStatus];
  }
  return undefined;
};

export const formatMediaType = (mediaType: unknown): string | undefined => {
  const text = cleanText(mediaType);
  if (!text) return undefined;
  for (const [pattern, label] of MEDIA_FORMAT_LABELS) {
    if (pattern.test(text)) return label;
  }
  const slashIndex = text.lastIndexOf("/");
  const subtype = slashIndex >= 0 ? text.slice(slashIndex + 1) : text;
  const cleaned = subtype.split(";")[0]?.trim();
  return cleaned ? cleaned.toUpperCase() : undefined;
};

export const needsPngConversion = (mediaType: unknown): boolean => {
  const raw = cleanText(mediaType);
  if (!raw) return true;
  const normalized = (raw.split(";")[0] ?? "").trim().toLowerCase();
  return !DIRECT_IMAGE_MEDIA_TYPES.has(normalized);
};

export const extractVolumeNumber = (title: string): number | undefined => {
  const match = title.match(VOLUME_PATTERN);
  if (!match?.[1]) return undefined;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
};

const nextPageFromResponse = (
  page: KomgaPageResponse<unknown>,
  fallbackPage: number,
): number | undefined => {
  const current =
    typeof page.number === "number" && Number.isSafeInteger(page.number) && page.number >= 0
      ? page.number
      : fallbackPage;
  if (page.last === true || page.empty === true) return undefined;
  if (typeof page.totalPages === "number" && Number.isSafeInteger(page.totalPages)) {
    return current + 1 < page.totalPages ? current + 1 : undefined;
  }
  return undefined;
};

export const parseLibraries = (raw: unknown): KomgaLibrary[] => {
  if (!Array.isArray(raw)) {
    throw new Error("Komga returned an invalid libraries response.");
  }
  const libraries: KomgaLibrary[] = [];
  const seen = new Set<string>();
  for (const item of raw as KomgaLibraryDto[]) {
    if (!item || typeof item !== "object") continue;
    const id = validateOpaqueId(item.id);
    const name = cleanText(item.name);
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    libraries.push({ id, name, unavailable: item.unavailable === true });
  }
  return libraries.sort((left, right) => left.name.localeCompare(right.name));
};

export const parseStringList = (raw: unknown, label: string): string[] => {
  if (!Array.isArray(raw)) {
    throw new Error(`Komga returned an invalid ${label} response.`);
  }
  return dedupeStrings(raw.filter((item): item is string => typeof item === "string")).sort(
    (left, right) => left.localeCompare(right),
  );
};

const seriesSubtitle = (series: KomgaSeriesDto): string | undefined => {
  const parts: string[] = [];
  const status = mapKomgaStatus(series.metadata?.status);
  if (status) parts.push(status);
  if (
    typeof series.booksCount === "number" &&
    Number.isSafeInteger(series.booksCount) &&
    series.booksCount >= 0
  ) {
    parts.push(`${series.booksCount} ${series.booksCount === 1 ? "book" : "books"}`);
  }
  return parts.length > 0 ? parts.join(" · ") : undefined;
};

export const parseSeriesSummary = (
  series: KomgaSeriesDto,
  serverUrl: string,
): KomgaSeriesSummary | undefined => {
  if (!series || typeof series !== "object" || series.deleted === true) return undefined;
  const mangaId = validateOpaqueId(series.id);
  const title = cleanText(series.metadata?.title) ?? cleanText(series.name);
  if (!mangaId || !title) return undefined;

  const labels = dedupeStrings([
    ...(series.metadata?.genres ?? []),
    ...(series.metadata?.tags ?? []),
    ...(series.booksMetadata?.tags ?? []),
  ]);
  const subtitle = seriesSubtitle(series);
  return {
    mangaId,
    title,
    imageUrl: buildSeriesThumbnailUrl(serverUrl, mangaId),
    ...(subtitle && { subtitle }),
    contentRating: inferContentRating(series.metadata?.ageRating, labels),
  };
};

export const parseSeriesPage = (
  raw: unknown,
  serverUrl: string,
  requestedPage = 0,
): KomgaPagedList<KomgaSeriesSummary> => {
  if (
    !raw ||
    typeof raw !== "object" ||
    !Array.isArray((raw as KomgaPageResponse<unknown>).content)
  ) {
    throw new Error("Komga returned an invalid series page.");
  }
  const page = raw as KomgaPageResponse<KomgaSeriesDto>;
  const items: KomgaSeriesSummary[] = [];
  const seen = new Set<string>();
  for (const entry of page.content) {
    const summary = parseSeriesSummary(entry, serverUrl);
    if (!summary || seen.has(summary.mangaId)) continue;
    seen.add(summary.mangaId);
    items.push(summary);
  }
  const nextPage = nextPageFromResponse(page, requestedPage);
  return { items, ...(nextPage !== undefined && { nextPage }) };
};

const formatOnDeckSubtitle = (book: KomgaBookDto): string | undefined => {
  const parts: string[] = [];
  const numberLabel = cleanText(book.metadata?.number);
  const title = cleanText(book.metadata?.title) ?? cleanText(book.name);
  if (title) {
    parts.push(title);
  } else if (numberLabel) {
    parts.push(`#${numberLabel}`);
  }
  const page = book.readProgress?.page;
  const total = book.media?.pagesCount;
  if (
    typeof page === "number" &&
    Number.isSafeInteger(page) &&
    page > 0 &&
    typeof total === "number" &&
    Number.isSafeInteger(total) &&
    total > 0
  ) {
    parts.push(`Page ${page}/${total}`);
  }
  return parts.length > 0 ? parts.join(" · ") : undefined;
};

export const parseOnDeckPage = (
  raw: unknown,
  serverUrl: string,
  requestedPage = 0,
): KomgaPagedList<KomgaOnDeckItem> => {
  if (
    !raw ||
    typeof raw !== "object" ||
    !Array.isArray((raw as KomgaPageResponse<unknown>).content)
  ) {
    throw new Error("Komga returned an invalid On Deck response.");
  }
  const page = raw as KomgaPageResponse<KomgaBookDto>;
  const items: KomgaOnDeckItem[] = [];
  const seen = new Set<string>();
  for (const book of page.content) {
    if (!book || typeof book !== "object" || book.deleted === true) continue;
    const chapterId = validateOpaqueId(book.id);
    const mangaId = validateOpaqueId(book.seriesId);
    if (!chapterId || !mangaId || seen.has(chapterId)) continue;
    const title =
      cleanText(book.seriesTitle) ?? cleanText(book.metadata?.title) ?? cleanText(book.name);
    if (!title) continue;
    seen.add(chapterId);
    const subtitle = formatOnDeckSubtitle(book);
    const publishDate =
      parseDate(book.readProgress?.readDate) ??
      parseDate(book.metadata?.releaseDate) ??
      parseDate(book.lastModified) ??
      parseDate(book.created);
    items.push({
      mangaId,
      chapterId,
      title,
      ...(subtitle && { subtitle }),
      imageUrl: buildBookThumbnailUrl(serverUrl, chapterId),
      ...(publishDate && { publishDate }),
      contentRating: contentRatingForTags(book.metadata?.tags ?? []),
    });
  }
  const nextPage = nextPageFromResponse(page, requestedPage);
  return { items, ...(nextPage !== undefined && { nextPage }) };
};

const extractAuthorsAndArtists = (
  authors: readonly KomgaAuthorDto[] | undefined,
): { author?: string; artist?: string } => {
  const writerNames: string[] = [];
  const artistNames: string[] = [];
  const fallbackNames: string[] = [];

  for (const entry of authors ?? []) {
    const name = cleanText(entry?.name);
    if (!name) continue;
    const role = cleanText(entry?.role)?.toLowerCase() ?? "";
    if (AUTHOR_ROLES.has(role)) {
      writerNames.push(name);
    } else if (ARTIST_ROLES.has(role)) {
      artistNames.push(name);
    } else {
      fallbackNames.push(name);
    }
  }

  const finalWriters = dedupeStrings(writerNames.length > 0 ? writerNames : fallbackNames);
  const finalArtists = dedupeStrings(artistNames);
  return {
    ...(finalWriters.length > 0 && { author: finalWriters.join(", ") }),
    ...(finalArtists.length > 0 && { artist: finalArtists.join(", ") }),
  };
};

export const parseSeriesDetails = (
  raw: unknown,
  serverUrl: string,
  libraryName?: string,
): SourceManga => {
  if (!raw || typeof raw !== "object") {
    throw new Error("Komga returned an invalid series details response.");
  }
  const series = raw as KomgaSeriesDto;
  const mangaId = validateOpaqueId(series.id);
  const primaryTitle = cleanText(series.metadata?.title) ?? cleanText(series.name);
  if (!mangaId || !primaryTitle) {
    throw new Error("Komga series details response is missing a valid ID or title.");
  }

  const secondaryTitles = dedupeStrings([
    ...(series.metadata?.alternateTitles ?? []).map((entry) => entry?.title),
    series.name,
  ]).filter((title) => title.toLowerCase() !== primaryTitle.toLowerCase());

  const genres = dedupeStrings(series.metadata?.genres ?? []);
  const tags = dedupeStrings([
    ...(series.metadata?.tags ?? []),
    ...(series.booksMetadata?.tags ?? []),
  ]);

  const tagGroups: TagSection[] = [];
  if (genres.length > 0) {
    tagGroups.push({
      id: "genres",
      title: "Genres",
      tags: genres.map((genre) => ({
        id: `genre:${encodePaperbackIdComponent(genre)}`,
        title: genre,
      })),
    });
  }
  if (tags.length > 0) {
    tagGroups.push({
      id: "tags",
      title: "Tags",
      tags: tags.map((tag) => ({
        id: `tag:${encodePaperbackIdComponent(tag)}`,
        title: tag,
      })),
    });
  }

  const { author, artist } = extractAuthorsAndArtists(series.booksMetadata?.authors);
  const status = mapKomgaStatus(series.metadata?.status);
  const synopsis =
    cleanText(series.metadata?.summary) ?? cleanText(series.booksMetadata?.summary) ?? "";

  const additionalInfo: Record<string, string> = {};
  const cleanLibrary = cleanText(libraryName);
  if (cleanLibrary) additionalInfo["Library"] = cleanLibrary;
  const publisher = cleanText(series.metadata?.publisher);
  if (publisher) additionalInfo["Publisher"] = publisher;
  const rawDirection = cleanText(series.metadata?.readingDirection)?.toUpperCase();
  if (rawDirection) {
    additionalInfo["Reading direction"] = READING_DIRECTION_LABELS[rawDirection] ?? rawDirection;
  }
  const language = cleanText(series.metadata?.language);
  if (language) additionalInfo["Language"] = language;
  if (
    typeof series.booksCount === "number" &&
    Number.isSafeInteger(series.booksCount) &&
    series.booksCount >= 0
  ) {
    additionalInfo["Books"] = String(series.booksCount);
  }

  return {
    mangaId,
    mangaInfo: {
      primaryTitle,
      secondaryTitles,
      thumbnailUrl: buildSeriesThumbnailUrl(serverUrl, mangaId),
      synopsis,
      contentRating: inferContentRating(series.metadata?.ageRating, [...genres, ...tags]),
      contentType: "comic",
      ...(status && { status }),
      ...(author && { author }),
      ...(artist && { artist }),
      ...(tagGroups.length > 0 && { tagGroups }),
      ...(Object.keys(additionalInfo).length > 0 && { additionalInfo }),
      shareUrl: buildSeriesShareUrl(serverUrl, mangaId),
    },
  };
};

const parseBookChapterNumber = (book: KomgaBookDto, fallback: number): number => {
  const numberSort = book.metadata?.numberSort;
  if (typeof numberSort === "number" && Number.isFinite(numberSort)) return numberSort;

  const rawNumber = cleanText(book.metadata?.number);
  if (rawNumber) {
    const parsed = Number(rawNumber);
    if (Number.isFinite(parsed)) return parsed;
  }

  if (typeof book.number === "number" && Number.isFinite(book.number)) return book.number;
  return fallback;
};

const isReadableBook = (book: KomgaBookDto): boolean => {
  if (book.deleted === true) return false;
  const status = cleanText(book.media?.status)?.toUpperCase();
  if (status && status !== "READY" && status !== "OUTDATED") return false;
  if (typeof book.media?.pagesCount === "number" && book.media.pagesCount <= 0) return false;
  return true;
};

const seriesLanguageCode = (sourceManga: SourceManga): string => {
  const raw = cleanText(sourceManga.mangaInfo.additionalInfo?.["Language"]);
  if (!raw) return "en";
  return raw.toLowerCase();
};

export const parseSeriesBooks = (raw: unknown, sourceManga: SourceManga): Chapter[] => {
  let content: KomgaBookDto[];
  if (Array.isArray(raw)) {
    content = raw as KomgaBookDto[];
  } else if (
    raw &&
    typeof raw === "object" &&
    Array.isArray((raw as KomgaPageResponse<unknown>).content)
  ) {
    content = (raw as KomgaPageResponse<KomgaBookDto>).content;
  } else {
    throw new Error("Komga returned an invalid books response.");
  }

  const langCode = seriesLanguageCode(sourceManga);
  const parsed: Chapter[] = [];
  const seen = new Set<string>();

  for (let index = 0; index < content.length; index += 1) {
    const book = content[index];
    if (!book || typeof book !== "object" || !isReadableBook(book)) continue;
    const chapterId = validateOpaqueId(book.id);
    if (!chapterId || seen.has(chapterId)) continue;
    seen.add(chapterId);

    const chapNum = parseBookChapterNumber(book, content.length - index);
    const title = cleanText(book.metadata?.title) ?? cleanText(book.name);
    const volume = title ? extractVolumeNumber(title) : undefined;
    const format = formatMediaType(book.media?.mediaType);
    const pagesCount =
      typeof book.media?.pagesCount === "number" &&
      Number.isSafeInteger(book.media.pagesCount) &&
      book.media.pagesCount > 0
        ? book.media.pagesCount
        : undefined;

    const versionParts: string[] = [];
    if (format) versionParts.push(format);
    if (pagesCount !== undefined) {
      versionParts.push(`${pagesCount} ${pagesCount === 1 ? "page" : "pages"}`);
    }
    const version = versionParts.length > 0 ? versionParts.join(" · ") : undefined;

    const additionalInfo: Record<string, string> = {};
    if (format) additionalInfo["Format"] = format;
    if (pagesCount !== undefined) additionalInfo["Pages"] = String(pagesCount);
    if (book.readProgress?.completed === true) {
      additionalInfo["Progress"] = "Completed";
    } else if (
      typeof book.readProgress?.page === "number" &&
      Number.isSafeInteger(book.readProgress.page) &&
      book.readProgress.page > 0
    ) {
      additionalInfo["Progress"] =
        pagesCount !== undefined
          ? `Page ${book.readProgress.page}/${pagesCount}`
          : `Page ${book.readProgress.page}`;
    }

    const publishDate =
      parseDate(book.metadata?.releaseDate) ??
      parseDate(book.fileLastModified) ??
      parseDate(book.created);
    const creationDate = parseDate(book.created) ?? parseDate(book.lastModified);

    parsed.push({
      chapterId,
      sourceManga,
      langCode,
      chapNum,
      ...(title && { title }),
      ...(volume !== undefined && { volume }),
      ...(version && { version }),
      ...(Object.keys(additionalInfo).length > 0 && { additionalInfo }),
      ...(publishDate && { publishDate }),
      ...(creationDate && { creationDate }),
    });
  }

  parsed.sort((left, right) => {
    if (right.chapNum !== left.chapNum) return right.chapNum - left.chapNum;
    const rightTime = right.creationDate?.getTime() ?? right.publishDate?.getTime() ?? 0;
    const leftTime = left.creationDate?.getTime() ?? left.publishDate?.getTime() ?? 0;
    if (rightTime !== leftTime) return rightTime - leftTime;
    return left.chapterId.localeCompare(right.chapterId);
  });

  return parsed.map((chapter, index) => ({
    ...chapter,
    sortingIndex: parsed.length - index,
  }));
};

export const parseBookPages = (
  raw: unknown,
  serverUrl: string,
  chapter: Chapter,
): ChapterDetails => {
  if (!Array.isArray(raw)) {
    throw new Error("Komga returned an invalid pages response.");
  }

  const byNumber = new Map<number, KomgaPageDto>();
  for (const entry of raw as KomgaPageDto[]) {
    if (!entry || typeof entry !== "object") continue;
    if (!Number.isSafeInteger(entry.number) || entry.number < 1) continue;
    if (!byNumber.has(entry.number)) byNumber.set(entry.number, entry);
  }

  const ordered = [...byNumber.values()].sort((left, right) => left.number - right.number);
  const pages = ordered.map((page) =>
    buildBookPageImageUrl(
      serverUrl,
      chapter.chapterId,
      page.number,
      needsPngConversion(page.mediaType),
    ),
  );

  if (pages.length === 0) {
    throw new Error("Komga book has no readable pages.");
  }

  return {
    id: chapter.chapterId,
    mangaId: chapter.sourceManga.mangaId,
    type: "images",
    pages,
  };
};

/** Resolve a pasted Komga web UI series/oneshot URL matching the configured server origin. */
export const extractPastedSeriesId = (query: string, serverUrl: string): string | undefined => {
  const trimmed = query.trim();
  if (!/^https?:\/\//i.test(trimmed)) return undefined;
  const normalizedBase = normalizeKomgaServerUrl(serverUrl);
  if (!normalizedBase || !isKomgaServerUrl(trimmed, normalizedBase)) return undefined;

  let basePath = "";
  let candidatePath = "";
  try {
    basePath = new PaperbackURL(normalizedBase).path.replace(/\/+$/, "");
    candidatePath = new PaperbackURL(trimmed).path;
  } catch {
    return undefined;
  }

  const relativePath =
    basePath && basePath !== "/" && candidatePath.startsWith(basePath)
      ? candidatePath.slice(basePath.length)
      : candidatePath;
  const match = relativePath.match(/^\/(?:series|oneshot)\/([^/?#]+)(?:\/|$)/i);
  if (!match?.[1]) return undefined;

  let decoded: string;
  try {
    decoded = decodeURIComponent(match[1]);
  } catch {
    return undefined;
  }
  return validateOpaqueId(decoded);
};
