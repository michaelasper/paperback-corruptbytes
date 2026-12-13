import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ContentRating } from "@paperback/types";

import {
  extractPastedSeriesId,
  extractVolumeNumber,
  formatMediaType,
  mapKomgaStatus,
  needsPngConversion,
  parseBookPages,
  parseLibraries,
  parseOnDeckPage,
  parseSeriesBooks,
  parseSeriesDetails,
  parseSeriesPage,
  parseStringList,
} from "./parsers.js";
import {
  FIXTURE_BOOKS_PAGE,
  FIXTURE_LIBRARIES,
  FIXTURE_ON_DECK_PAGE,
  FIXTURE_PAGES,
  FIXTURE_SERIES,
  FIXTURE_SERIES_PAGE,
  TEST_SERVER_URL,
} from "./test-fixtures.js";

describe("Komga parsers", () => {
  it("parses and sorts libraries while skipping malformed IDs", () => {
    const libraries = parseLibraries([
      ...FIXTURE_LIBRARIES,
      { id: "../bad", name: "Traversal" },
      { id: "0LIBEMPTY", name: "   " },
    ]);
    assert.deepEqual(
      libraries.map((lib) => [lib.id, lib.name, lib.unavailable]),
      [
        ["0LIBCOMICS002", "Comics", false],
        ["0LIBMANGA0001", "Manga", false],
        ["0LIBOFFLINE03", "Offline Drive", true],
      ],
    );
  });

  it("deduplicates and sorts genre/tag string lists", () => {
    assert.deepEqual(
      parseStringList(["Fantasy", "action", "Fantasy", "  ", "Action", "Sci-Fi"], "genres"),
      ["action", "Fantasy", "Sci-Fi"],
    );
  });

  it("parses paginated series lists with nextPage and content ratings", () => {
    const page = parseSeriesPage(FIXTURE_SERIES_PAGE, TEST_SERVER_URL, 0);
    assert.equal(page.nextPage, 1);
    assert.equal(page.items.length, 2);
    assert.deepEqual(page.items[0], {
      mangaId: "0SER000000001",
      title: "Witch Hat Atelier",
      imageUrl: `${TEST_SERVER_URL}/api/v1/series/0SER000000001/thumbnail`,
      subtitle: "Ongoing · 12 books",
      contentRating: ContentRating.EVERYONE,
    });
    assert.equal(page.items[1]?.contentRating, ContentRating.ADULT);
    assert.equal(page.items[1]?.subtitle, "Hiatus · 1 book");

    const lastPage = parseSeriesPage(
      { ...FIXTURE_SERIES_PAGE, number: 1, last: true },
      TEST_SERVER_URL,
      1,
    );
    assert.equal(lastPage.nextPage, undefined);
  });

  it("parses On Deck books with reading progress and book thumbnails", () => {
    const onDeck = parseOnDeckPage(FIXTURE_ON_DECK_PAGE, TEST_SERVER_URL, 0);
    assert.equal(onDeck.nextPage, undefined);
    assert.equal(onDeck.items.length, 1);
    assert.equal(onDeck.items[0]?.mangaId, "0SER000000001");
    assert.equal(onDeck.items[0]?.chapterId, "0BOOK00000002");
    assert.equal(onDeck.items[0]?.title, "Witch Hat Atelier");
    assert.equal(onDeck.items[0]?.subtitle, "Volume 2.5 - Bonus Side Story · Page 12/28");
    assert.equal(
      onDeck.items[0]?.imageUrl,
      `${TEST_SERVER_URL}/api/v1/books/0BOOK00000002/thumbnail`,
    );
    assert.equal(onDeck.items[0]?.publishDate?.toISOString(), "2026-03-14T19:45:00.000Z");
  });

  it("parses full Komga series metadata into SourceManga", () => {
    const manga = parseSeriesDetails(FIXTURE_SERIES, TEST_SERVER_URL, "Manga");
    assert.equal(manga.mangaId, "0SER000000001");
    assert.equal(manga.mangaInfo.primaryTitle, "Witch Hat Atelier");
    assert.deepEqual(manga.mangaInfo.secondaryTitles, [
      "Tongari Boushi no Atelier",
      "witch-hat-atelier",
    ]);
    assert.equal(manga.mangaInfo.status, "Ongoing");
    assert.equal(manga.mangaInfo.author, "Kamome Shirahama");
    assert.equal(manga.mangaInfo.artist, "Kamome Shirahama");
    assert.equal(
      manga.mangaInfo.thumbnailUrl,
      `${TEST_SERVER_URL}/api/v1/series/0SER000000001/thumbnail`,
    );
    assert.equal(manga.mangaInfo.shareUrl, `${TEST_SERVER_URL}/series/0SER000000001`);
    assert.deepEqual(
      manga.mangaInfo.tagGroups?.map((group) => ({
        id: group.id,
        tags: group.tags.map((tag) => tag.title),
      })),
      [
        { id: "genres", tags: ["Fantasy", "Adventure"] },
        { id: "tags", tags: ["Magic", "Seinen", "Award Winner"] },
      ],
    );
    assert.deepEqual(manga.mangaInfo.additionalInfo, {
      Library: "Manga",
      Publisher: "Kodansha",
      "Reading direction": "Right to left",
      Language: "en",
      Books: "12",
    });
  });

  it("parses books into chapters sorted by numberSort descending, skipping broken media", () => {
    const manga = parseSeriesDetails(FIXTURE_SERIES, TEST_SERVER_URL, "Manga");
    const chapters = parseSeriesBooks(FIXTURE_BOOKS_PAGE, manga);
    assert.equal(chapters.length, 2);

    assert.equal(chapters[0]?.chapterId, "0BOOK00000002");
    assert.equal(chapters[0]?.chapNum, 2.5);
    assert.equal(chapters[0]?.volume, 2.5);
    assert.equal(chapters[0]?.version, "PDF · 28 pages");
    assert.equal(chapters[0]?.sortingIndex, 2);
    assert.equal(chapters[0]?.additionalInfo?.["Progress"], "Page 12/28");
    assert.equal(chapters[0]?.publishDate?.toISOString(), "2020-01-15T00:00:00.000Z");

    assert.equal(chapters[1]?.chapterId, "0BOOK00000001");
    assert.equal(chapters[1]?.chapNum, 1);
    assert.equal(chapters[1]?.volume, 1);
    assert.equal(chapters[1]?.version, "CBZ · 192 pages");
    assert.equal(chapters[1]?.sortingIndex, 1);
    assert.equal(chapters[1]?.additionalInfo?.["Progress"], "Completed");
  });

  it("orders pages ascending and adds ?convert=png for non-JPEG/PNG/WEBP media types", () => {
    const manga = parseSeriesDetails(FIXTURE_SERIES, TEST_SERVER_URL, "Manga");
    const chapter = parseSeriesBooks(FIXTURE_BOOKS_PAGE, manga)[0]!;
    const details = parseBookPages(FIXTURE_PAGES, TEST_SERVER_URL, chapter);

    assert.equal(details.type, "images");
    assert.equal(details.id, "0BOOK00000002");
    assert.equal(details.mangaId, "0SER000000001");
    assert.deepEqual(details.pages, [
      `${TEST_SERVER_URL}/api/v1/books/0BOOK00000002/pages/1`,
      `${TEST_SERVER_URL}/api/v1/books/0BOOK00000002/pages/2`,
      `${TEST_SERVER_URL}/api/v1/books/0BOOK00000002/pages/3?convert=png`,
      `${TEST_SERVER_URL}/api/v1/books/0BOOK00000002/pages/4`,
      `${TEST_SERVER_URL}/api/v1/books/0BOOK00000002/pages/5?convert=png`,
    ]);

    assert.throws(() => parseBookPages([], TEST_SERVER_URL, chapter), /no readable pages/i);
  });

  it("extracts volume numbers, media formats, statuses, conversion flags, and pasted series URLs", () => {
    assert.equal(extractVolumeNumber("Vol. 04 - Chapter 18"), 4);
    assert.equal(extractVolumeNumber("Series v12.5"), 12.5);
    assert.equal(extractVolumeNumber("Chapter 10"), undefined);

    assert.equal(formatMediaType("application/vnd.comicbook+zip"), "CBZ");
    assert.equal(formatMediaType("application/x-rar-compressed"), "CBR");
    assert.equal(formatMediaType("application/pdf"), "PDF");

    assert.equal(mapKomgaStatus("ENDED"), "Completed");
    assert.equal(mapKomgaStatus("ABANDONED"), "Dropped");
    assert.equal(mapKomgaStatus("UNKNOWN"), undefined);

    assert.equal(needsPngConversion("image/jpeg"), false);
    assert.equal(needsPngConversion("image/png; charset=binary"), false);
    assert.equal(needsPngConversion("image/webp"), false);
    assert.equal(needsPngConversion("image/jxl"), true);
    assert.equal(needsPngConversion("image/avif"), true);
    assert.equal(needsPngConversion(undefined), true);

    assert.equal(
      extractPastedSeriesId(`${TEST_SERVER_URL}/series/0SER000000001?tab=books`, TEST_SERVER_URL),
      "0SER000000001",
    );
    assert.equal(
      extractPastedSeriesId(`${TEST_SERVER_URL}/oneshot/0SER000000002/`, TEST_SERVER_URL),
      "0SER000000002",
    );
    assert.equal(
      extractPastedSeriesId("https://other.example/series/0SER000000001", TEST_SERVER_URL),
      undefined,
    );
  });
});
