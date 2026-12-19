import assert from "node:assert/strict";
import { after, describe, it } from "node:test";

import type { Request, Response } from "@paperback/types";
import { load } from "cheerio";

import { fetchAccountStatus } from "./auth.js";
import {
  fetchChapterContent,
  fetchChapterList,
  fetchGenres,
  fetchPostDetails,
  fetchSearchPage,
} from "./client.js";
import { DOMAIN } from "./network.js";
import {
  parseChapterDetails,
  parseChapterList,
  parseMangaDetails,
  parseMangaList,
} from "./parsers.js";
import { fetchVortexLive } from "./test-fixtures.js";

const live = process.env.VORTEX_LIVE_TESTS === "1";
const originalApplication = globalThis.Application;

const headersFrom = (headers: Headers): Record<string, string> =>
  Object.fromEntries(headers.entries());

if (live) {
  Object.assign(globalThis, {
    Application: {
      getDefaultUserAgent: async () => "PaperbackExtensionLive/1.0",
      arrayBufferToUTF8String: (buffer: ArrayBuffer) => new TextDecoder().decode(buffer),
      scheduleRequest: async (request: Request): Promise<[Response, ArrayBuffer]> => {
        const response = await fetchVortexLive(request);
        return [
          {
            url: response.url,
            status: response.status,
            headers: headersFrom(response.headers),
            cookies: [],
          },
          await response.arrayBuffer(),
        ];
      },
    },
  });
}

after(() => {
  if (live) Object.assign(globalThis, { Application: originalApplication });
});

describe("Vortex live public API", { skip: !live }, () => {
  it("searches the live catalog and loads genres", async () => {
    const [genres, response, novels, hiatus] = await Promise.all([
      fetchGenres(),
      fetchSearchPage(
        { title: "the dungeon painter", metadata: { direction: ["desc"] } },
        { id: "lastChapterAddedAt", label: "Recently updated" },
        1,
      ),
      fetchSearchPage({ title: "", metadata: { type: ["NOVEL"] } }, undefined, 1),
      fetchSearchPage({ title: "", metadata: { status: ["HIATUS"] } }, undefined, 1),
    ]);
    const results = parseMangaList(response);

    assert.ok(genres.some((genre) => genre.title === "Action"));
    assert.ok(results.some((item) => item.mangaId.startsWith("the-dungeon-painter@")));
    assert.ok((novels.posts?.length ?? 0) > 0);
    assert.ok(novels.posts?.every((post) => post.seriesType === "NOVEL"));
    assert.ok((hiatus.posts?.length ?? 0) > 0);
    assert.ok(hiatus.posts?.every((post) => post.seriesStatus === "HIATUS"));
  });

  it("exposes the OAuth providers and reports an anonymous API session", async () => {
    const [signInResponse, account] = await Promise.all([
      fetchVortexLive({ url: `${DOMAIN}/auth/signin`, method: "GET" }),
      fetchAccountStatus(),
    ]);
    const $ = load(await signInResponse.text());
    const buttonText = $("button")
      .toArray()
      .map((element) => $(element).text().replace(/\s+/g, " ").trim());

    assert.equal(signInResponse.status, 200);
    assert.ok(buttonText.some((text) => /continue with google/i.test(text)));
    assert.ok(buttonText.some((text) => /continue with discord/i.test(text)));
    assert.deepEqual(account, { authenticated: false });
  });

  it("lists every Dungeon Painter chapter and reads a free comic", async (t) => {
    const mangaResponse = await fetchPostDetails("the-dungeon-painter");
    const manga = parseMangaDetails(mangaResponse.post ?? mangaResponse);
    const chapterResponse = await fetchChapterList(manga);
    const chapters = parseChapterList(chapterResponse, manga, { showLocked: true });

    assert.ok(chapters.length > 0, "Expected the live series to contain chapters");
    assert.equal(chapters.length, chapterResponse.totalChapterCount);
    const free = chapters.find(
      (chapter) =>
        chapter.additionalInfo?.isAccessible === "true" && Boolean(chapter.additionalInfo.slug),
    );
    assert.ok(free, "Expected a currently accessible chapter fixture");
    const readable = parseChapterDetails(await fetchChapterContent(free), free);
    assert.ok("pages" in readable && readable.pages.length > 0);
    t.diagnostic(`${manga.mangaId} chapter ${free.chapterId}: ${readable.pages.length} pages`);
  });

  it("rejects a currently locked chapter from the catalog", async (t) => {
    const catalog = await fetchSearchPage(
      { title: "", metadata: { type: ["NOVEL"] } },
      undefined,
      1,
    );
    const post = catalog.posts?.find((item) =>
      item.chapters?.some((chapter) => chapter.isAccessible === false && chapter.slug),
    );
    assert.ok(post, "Expected a catalog entry with a locked chapter");
    const manga = parseMangaDetails(post);
    const locked = parseChapterList(post, manga, { showLocked: true }).find(
      (chapter) => chapter.additionalInfo?.isAccessible === "false" && chapter.additionalInfo.slug,
    );
    assert.ok(locked, "Expected a currently locked chapter fixture");
    t.diagnostic(`${manga.mangaId} locked chapter ${locked.chapterId}`);

    await assert.rejects(
      async () => parseChapterDetails(await fetchChapterContent(locked), locked),
      /locked.*unlock.*Vortex/i,
    );
  });
});
