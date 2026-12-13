import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ContentRating, SourceIntents } from "@paperback/types";

import config from "./pbconfig.js";

describe("Komga extension metadata", () => {
  it("declares valid Paperback metadata and required capabilities", () => {
    assert.equal(config.name, "Komga");
    assert.match(config.version, /^\d+\.\d+\.\d+$/);
    assert.equal(config.icon, "icon.png");
    assert.equal(config.language, "en");
    assert.equal(config.contentRating, ContentRating.EVERYONE);

    const capabilities = new Set<SourceIntents>(config.capabilities);
    assert.ok(capabilities.has(SourceIntents.CHAPTER_PROVIDING));
    assert.ok(capabilities.has(SourceIntents.DISCOVER_SECTION_PROVIDING));
    assert.ok(capabilities.has(SourceIntents.SEARCH_RESULT_PROVIDING));
    assert.ok(capabilities.has(SourceIntents.SETTINGS_FORM_PROVIDING));
    assert.equal(capabilities.has(SourceIntents.CLOUDFLARE_BYPASS_PROVIDING), false);
  });
});
