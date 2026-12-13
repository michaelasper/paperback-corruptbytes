import type {
  KomgaBookDto,
  KomgaLibraryDto,
  KomgaPageDto,
  KomgaPageResponse,
  KomgaSeriesDto,
  KomgaUserDto,
} from "./models.js";

export const TEST_SERVER_URL = "https://komga.tailnet.example:25600";

export const FIXTURE_LIBRARIES: KomgaLibraryDto[] = [
  { id: "0LIBMANGA0001", name: "Manga", root: "/data/manga", unavailable: false },
  { id: "0LIBCOMICS002", name: "Comics", root: "/data/comics", unavailable: false },
  { id: "0LIBOFFLINE03", name: "Offline Drive", root: "/mnt/offline", unavailable: true },
];

export const FIXTURE_USER: KomgaUserDto = {
  id: "0USER00000001",
  email: "reader@example.invalid",
  roles: ["USER", "ADMIN"],
};

export const FIXTURE_SERIES: KomgaSeriesDto = {
  id: "0SER000000001",
  libraryId: "0LIBMANGA0001",
  name: "witch-hat-atelier",
  created: "2026-01-10T10:00:00Z",
  lastModified: "2026-03-14T08:30:00Z",
  booksCount: 12,
  booksReadCount: 3,
  booksUnreadCount: 8,
  booksInProgressCount: 1,
  deleted: false,
  metadata: {
    status: "ONGOING",
    title: "Witch Hat Atelier",
    titleSort: "Witch Hat Atelier",
    summary: "In a world where everyone takes wonders like magic spells for granted.",
    readingDirection: "RIGHT_TO_LEFT",
    publisher: "Kodansha",
    ageRating: 13,
    language: "en",
    genres: ["Fantasy", "Adventure"],
    tags: ["Magic", "Seinen"],
    alternateTitles: [
      { label: "Japanese", title: "Tongari Boushi no Atelier" },
      { label: "English", title: "Witch Hat Atelier" },
    ],
  },
  booksMetadata: {
    authors: [
      { name: "Kamome Shirahama", role: "writer" },
      { name: "Kamome Shirahama", role: "penciller" },
    ],
    tags: ["Seinen", "Award Winner"],
    summary: "Fallback book summary.",
  },
};

export const FIXTURE_SERIES_SECOND: KomgaSeriesDto = {
  id: "0SER000000002",
  libraryId: "0LIBCOMICS002",
  name: "Saga",
  created: "2026-02-01T12:00:00Z",
  lastModified: "2026-03-10T09:00:00Z",
  booksCount: 1,
  deleted: false,
  metadata: {
    status: "HIATUS",
    title: "Saga",
    ageRating: 18,
    genres: ["Sci-Fi"],
    tags: ["Space Opera"],
  },
};

export const FIXTURE_SERIES_PAGE: KomgaPageResponse<KomgaSeriesDto> = {
  content: [FIXTURE_SERIES, FIXTURE_SERIES_SECOND],
  number: 0,
  size: 20,
  totalPages: 2,
  totalElements: 24,
  first: true,
  last: false,
  empty: false,
};

export const FIXTURE_BOOKS: KomgaBookDto[] = [
  {
    id: "0BOOK00000001",
    seriesId: "0SER000000001",
    seriesTitle: "Witch Hat Atelier",
    libraryId: "0LIBMANGA0001",
    name: "Witch Hat Atelier v01",
    number: 1,
    created: "2026-01-10T10:05:00Z",
    lastModified: "2026-01-10T10:05:00Z",
    fileLastModified: "2026-01-09T09:00:00Z",
    deleted: false,
    media: {
      status: "READY",
      mediaType: "application/zip",
      pagesCount: 192,
    },
    metadata: {
      title: "Vol. 1 - The First Spell",
      number: "1",
      numberSort: 1,
      releaseDate: "2019-04-09",
    },
    readProgress: {
      page: 192,
      completed: true,
      readDate: "2026-02-01T18:00:00Z",
    },
  },
  {
    id: "0BOOK00000002",
    seriesId: "0SER000000001",
    seriesTitle: "Witch Hat Atelier",
    libraryId: "0LIBMANGA0001",
    name: "Witch Hat Atelier v02.5",
    number: 2,
    created: "2026-03-14T08:30:00Z",
    lastModified: "2026-03-14T08:30:00Z",
    deleted: false,
    media: {
      status: "READY",
      mediaType: "application/pdf",
      pagesCount: 28,
    },
    metadata: {
      title: "Volume 2.5 - Bonus Side Story",
      number: "2.5",
      numberSort: 2.5,
      releaseDate: "2020-01-15",
    },
    readProgress: {
      page: 12,
      completed: false,
      readDate: "2026-03-14T19:45:00Z",
    },
  },
  {
    id: "0BOOK00000003",
    seriesId: "0SER000000001",
    seriesTitle: "Witch Hat Atelier",
    libraryId: "0LIBMANGA0001",
    name: "Broken Archive",
    number: 3,
    created: "2026-03-15T08:30:00Z",
    deleted: false,
    media: {
      status: "ERROR",
      mediaType: "application/x-rar-compressed",
      pagesCount: 0,
    },
    metadata: {
      title: "Broken Chapter",
      number: "3",
      numberSort: 3,
    },
  },
];

export const FIXTURE_BOOKS_PAGE: KomgaPageResponse<KomgaBookDto> = {
  content: FIXTURE_BOOKS,
  number: 0,
  size: 20,
  totalPages: 1,
  totalElements: 3,
  first: true,
  last: true,
  empty: false,
};

export const FIXTURE_ON_DECK_PAGE: KomgaPageResponse<KomgaBookDto> = {
  content: [FIXTURE_BOOKS[1]!],
  number: 0,
  size: 20,
  totalPages: 1,
  totalElements: 1,
  first: true,
  last: true,
  empty: false,
};

export const FIXTURE_PAGES: KomgaPageDto[] = [
  { number: 3, fileName: "003.jxl", mediaType: "image/jxl", width: 1200, height: 1800 },
  { number: 1, fileName: "001.jpg", mediaType: "image/jpeg", width: 1200, height: 1800 },
  { number: 2, fileName: "002.webp", mediaType: "image/webp", width: 1200, height: 1800 },
  { number: 4, fileName: "004.png", mediaType: "image/png", width: 1200, height: 1800 },
  { number: 5, fileName: "005.tiff", mediaType: "image/tiff", width: 1200, height: 1800 },
];
