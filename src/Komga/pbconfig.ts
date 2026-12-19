import { ContentRating, SourceIntents, type ExtensionInfo } from "@paperback/types";

export default {
  name: "Komga",
  description:
    "Self-hosted Komga REST API v1 client with API key or Basic Auth, per-library discovery, On Deck, rich filters, and direct comic page streaming.",
  version: "1.0.1",
  icon: "icon.png",
  language: "en",
  contentRating: ContentRating.EVERYONE,
  capabilities: [
    SourceIntents.CHAPTER_PROVIDING,
    SourceIntents.DISCOVER_SECTION_PROVIDING,
    SourceIntents.SEARCH_RESULT_PROVIDING,
    SourceIntents.SETTINGS_FORM_PROVIDING,
  ],
  badges: [
    { label: "Self-hosted", textColor: "#FFFFFF", backgroundColor: "#0F766E" },
    { label: "API v1", textColor: "#FFFFFF", backgroundColor: "#334155" },
  ],
  developers: [
    {
      name: "corruptbytes",
      website: "https://github.com/michaelasper/paperback-corruptbytes",
      github: "https://github.com/michaelasper",
    },
  ],
} satisfies ExtensionInfo;
