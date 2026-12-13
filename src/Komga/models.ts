import type { JSONObject } from "@paperback/types";

export type KomgaAuthMode = "api_key" | "basic";

export type KomgaSeriesStatus = "ONGOING" | "ENDED" | "ABANDONED" | "HIATUS";

export interface KomgaLibraryDto {
  id: string;
  name: string;
  root?: string;
  unavailable?: boolean;
}

export interface KomgaAuthorDto {
  name: string;
  role?: string;
}

export interface KomgaAlternateTitleDto {
  label?: string;
  title: string;
}

export interface KomgaSeriesMetadataDto {
  status?: string;
  title?: string;
  titleSort?: string;
  summary?: string;
  readingDirection?: string;
  publisher?: string;
  ageRating?: number | null;
  language?: string;
  genres?: string[];
  tags?: string[];
  totalBookCount?: number | null;
  alternateTitles?: KomgaAlternateTitleDto[];
}

export interface KomgaBooksMetadataAggregationDto {
  authors?: KomgaAuthorDto[];
  tags?: string[];
  releaseDate?: string | null;
  summary?: string;
  summaryNumber?: string;
}

export interface KomgaSeriesDto {
  id: string;
  libraryId?: string;
  name: string;
  created?: string;
  lastModified?: string;
  booksCount?: number;
  booksReadCount?: number;
  booksUnreadCount?: number;
  booksInProgressCount?: number;
  deleted?: boolean;
  oneshot?: boolean;
  metadata?: KomgaSeriesMetadataDto;
  booksMetadata?: KomgaBooksMetadataAggregationDto;
}

export interface KomgaBookMediaDto {
  status?: string;
  mediaType?: string;
  pagesCount?: number;
  comment?: string;
  mediaProfile?: string;
}

export interface KomgaBookMetadataDto {
  title?: string;
  summary?: string;
  number?: string;
  numberSort?: number;
  releaseDate?: string | null;
  authors?: KomgaAuthorDto[];
  tags?: string[];
}

export interface KomgaReadProgressDto {
  page?: number;
  completed?: boolean;
  readDate?: string;
}

export interface KomgaBookDto {
  id: string;
  seriesId: string;
  seriesTitle?: string;
  libraryId?: string;
  name: string;
  number?: number;
  created?: string;
  lastModified?: string;
  fileLastModified?: string;
  sizeBytes?: number;
  size?: string;
  deleted?: boolean;
  oneshot?: boolean;
  media?: KomgaBookMediaDto;
  metadata?: KomgaBookMetadataDto;
  readProgress?: KomgaReadProgressDto | null;
}

export interface KomgaPageDto {
  number: number;
  fileName?: string;
  mediaType?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  size?: string;
}

export interface KomgaUserDto {
  id?: string;
  email?: string;
  roles?: string[];
}

export interface KomgaPageResponse<T> {
  content: T[];
  last?: boolean;
  totalPages?: number;
  totalElements?: number;
  size?: number;
  number?: number;
  first?: boolean;
  numberOfElements?: number;
  empty?: boolean;
}

export interface KomgaLibrary {
  id: string;
  name: string;
  unavailable: boolean;
}

export interface KomgaFilterOptions {
  libraries: KomgaLibrary[];
  genres: string[];
  tags: string[];
}

export interface KomgaConnectionResult {
  connected: boolean;
  message: string;
  libraries: KomgaLibrary[];
  userEmail?: string;
}

export interface KomgaPageMetadata extends JSONObject {
  page?: number;
}

export interface KomgaSearchMetadata extends JSONObject {
  libraries?: string[];
  statuses?: KomgaSeriesStatus[];
  genres?: string[];
  tags?: string[];
}
