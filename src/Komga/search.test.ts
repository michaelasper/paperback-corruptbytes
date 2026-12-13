import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import { encodePaperbackIdComponent } from "../shared/ids.js";
import { KomgaAdvancedSearchForm, KOMGA_SORTING_OPTIONS, resolveSortParameter } from "./search.js";

const originalApplication = globalThis.Application;

beforeEach(() => {
  Object.assign(globalThis, {
    Application: {
      Selector: () => "selector",
      formDidChange: () => undefined,
    },
  });
});

afterEach(() => {
  Object.assign(globalThis, { Application: originalApplication });
});

describe("Komga search form & sorting", () => {
  it("maps sorting options to Komga REST v1 sort parameters", () => {
    assert.equal(resolveSortParameter(undefined), "metadata.titleSort,asc");
    assert.equal(resolveSortParameter(KOMGA_SORTING_OPTIONS[1]), "metadata.titleSort,desc");
    assert.equal(resolveSortParameter(KOMGA_SORTING_OPTIONS[2]), "lastModified,desc");
    assert.equal(resolveSortParameter(KOMGA_SORTING_OPTIONS[3]), "createdDate,desc");
    assert.equal(resolveSortParameter(KOMGA_SORTING_OPTIONS[4]), "booksMetadata.releaseDate,desc");
  });

  it("builds filter rows and round-trips selected libraries, statuses, genres, and tags", async () => {
    const form = new KomgaAdvancedSearchForm(
      {
        title: "",
        metadata: {
          libraries: ["0LIBMANGA0001", "0LIBOFFLINE03"],
          statuses: ["ONGOING"],
          genres: ["Sci-Fi & Fantasy"],
          tags: ["Award Winner"],
        },
      },
      {
        libraries: [
          { id: "0LIBMANGA0001", name: "Manga", unavailable: false },
          { id: "0LIBCOMICS002", name: "Comics", unavailable: false },
          { id: "0LIBOFFLINE03", name: "Offline", unavailable: true },
        ],
        genres: ["Sci-Fi & Fantasy", "Action"],
        tags: ["Award Winner", "Seinen"],
      },
    );

    const sections = form.getSections();
    const rowIds = sections.flatMap((section) => section.items.map((row) => row.id));
    assert.deepEqual(rowIds, ["libraries", "statuses", "genres", "tags"]);

    // Offline library should be filtered out automatically.
    assert.deepEqual(form.getSearchQueryMetadata(), {
      libraries: ["0LIBMANGA0001"],
      statuses: ["ONGOING"],
      genres: ["Sci-Fi & Fantasy"],
      tags: ["Award Winner"],
    });

    await form.handleLibrariesChange(["0LIBCOMICS002"]);
    await form.handleStatusesChange(["ENDED", "HIATUS"]);
    await form.handleGenresChange([encodePaperbackIdComponent("Action")]);
    await form.handleTagsChange([encodePaperbackIdComponent("Seinen")]);

    assert.deepEqual(form.getSearchQueryMetadata(), {
      libraries: ["0LIBCOMICS002"],
      statuses: ["ENDED", "HIATUS"],
      genres: ["Action"],
      tags: ["Seinen"],
    });
  });
});
