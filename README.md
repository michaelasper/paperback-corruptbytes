<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/logo-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset=".github/logo-light.svg">
    <img alt="corruptbytes" src=".github/logo-light.svg" width="440">
  </picture>
  <p>High-care Paperback sources for readers who want reliable catalogs, search, and legitimately accessible chapters.</p>
</div>

<div align="center">

[![Paperback 0.9.x][paperback-shield]][paperback-url]
[![CI and Pages][ci-shield]][ci-url]
[![Node.js 24+][node-shield]][node-url]
[![License: All rights reserved][license-shield]][license-url]

</div>

<div align="center">
  <a href="#quick-start">Quick Start</a> &middot;
  <a href="#available-extensions">Extensions</a> &middot;
  <a href="#development">Development</a> &middot;
  <a href="https://github.com/michaelasper/paperback-corruptbytes/issues/new?labels=bug">Report Bug</a>
</div>

---

## Why this repository?

If you use Paperback daily and care more about correctness than the number of sources installed, this repository is for you. Each extension receives site-specific parsing, stable identifiers, account-aware access handling, deterministic regression tests, and live protocol checks instead of inheriting a fragile generic scraper.

It is not a paywall bypass. Extensions never purchase, unlock, or fabricate access to chapters that the source does not make available to your account.

## Highlights

- **Read the formats each site actually publishes.** Comic image readers and novel HTML readers preserve source order and reject unsafe content.
- **Keep existing library progress.** Each adapter preserves the IDs already present in Paperback exports, including Atsumaru’s opaque scanlation IDs, Mgeko slugs, MadaraDex post IDs, and fractional chapter IDs.
- **Use chapters you legitimately purchased.** First-party sessions expose only content the signed-in site reports as accessible; unavailable chapters remain visibly locked.
- **Browse complete catalogs.** Discovery feeds, pagination, genres, sorting, advanced filters, title search, and pasted series URLs follow each site’s real protocol.
- **Use the right authentication model for each site.** Account sign-in stays on the source’s own page; Komga keeps API keys or Basic Auth credentials in Paperback secure storage pinned strictly to your configured server origin; MadaraDex reader authorization refreshes automatically; Mgeko needs no account.
- **Fail clearly under site changes.** Cloudflare challenges, rate limits, malformed responses, and locked pages produce targeted errors instead of empty readers or invalid URLs.
- **Ship changes with evidence.** Shared engine components and source adapters are covered by deterministic tests plus scheduled live public-contract checks.

## Available extensions

| Extension                                                                        | Status | Best for                                                                                         |
| -------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------ |
| <img src="src/Atsumaru/static/icon.png" alt="" width="28"> **Atsumaru**          | 1.1.1  | Comics, novels, anonymous discovery, taxonomy search, and exported-library chapter compatibility |
| <img src="src/DivaScans/static/icon.png" alt="" width="28"> **Diva Scans**       | 1.0.2  | Comics, novels, paginated histories, search filters, and account-aware chapter access            |
| <img src="src/Komga/static/icon.png" alt="" width="28"> **Komga**                | 1.0.0  | Self-hosted Komga REST API v1 servers, API key/Basic Auth, On Deck, and per-library rails        |
| <img src="src/MadaraDex/static/icon.png" alt="" width="28"> **MadaraDex**        | 1.0.2  | Madara discovery/search, numeric-ID compatibility, and authorized image readers                  |
| <img src="src/Mgeko/static/icon.png" alt="" width="28"> **Mgeko**                | 1.0.2  | Safe-mode catalog, range/rating/availability filters, and stable comic reader slugs              |
| <img src="src/PenguinSquad/static/icon.png" alt="" width="28"> **Penguin Squad** | 1.0.1  | Translated novels, complete public catalogs, histories, and public-only readers                  |
| <img src="src/QiManga/static/icon.png" alt="" width="28"> **Qi Manga**           | 1.0.2  | Comics, novels, discovery, filters, lock visibility, and purchased-chapter access                |
| <img src="src/RinkoComics/static/icon.png" alt="" width="28"> **Rinko Comics**   | 1.0.2  | Public comics, genre/sort search, nonce-paginated histories, and credential-neutral readers      |
| <img src="src/Rokari/static/icon.png" alt="" width="28"> **Rokari**              | 1.0.2  | Anonymous catalogs, genre and keyword search, chapter histories, and comic readers               |
| <img src="src/Thunderscans/static/icon.png" alt="" width="28"> **Thunder Scans** | 1.0.2  | Comics, novels, discovery/search, lock visibility, and purchased-chapter access                  |
| <img src="src/ValirScans/static/icon.png" alt="" width="28"> **Valir Scans**     | 1.0.2  | Comics, novels, multi-page histories, route-safe readers, and first-party sessions               |
| <img src="src/VortexScans/static/icon.png" alt="" width="28"> **Vortex Scans**   | 1.0.2  | Comics, novels, filters, paid-state metadata, and purchased-chapter access                       |

### Atsumaru

Atsumaru 1.1.1 preserves the app-provided manga association on every returned chapter, including restored records. Canonical reader routing stays separate from library IDs. This release advances every pre-existing source by a patch version, Atsumaru to 1.1.1 and the other nine to 1.0.2, and adds Penguin Squad at 1.0.0. It also includes the shared NovelDash reader fixes for kind-prefixed comic and novel responses and text-record boundaries.

Refresh the saved repository and update Atsumaru to 1.1.1, Penguin Squad to 1.0.1, and the other installed extensions to 1.0.2, then refresh the chapter lists. Keep your existing library. No migration, reset, or backup restore is required. Native Paperback chapter persistence and display after this change have not been verified. The separate Vortex native display discrepancy remains unresolved.

- All 13 anonymous manga discovery rails, live genres, exact Typesense sorting, pasted series URLs, and comic or novel search.
- Include/exclude filters for 21 genres and 6,134 detailed tags, organized into 19 on-demand groups so the initial form stays fast.
- Exact case-sensitive manga, chapter, and scanlation IDs—including alternate translations—preserve the exported library’s reading progress.
- Direct CDN comic pages, escaped XHTML novel chapters, standard-by-default catalog controls with explicit rating filters, and no account requirement.

### Diva Scans

- Recently updated, trending, popular, most viewed, highest rated, longest, and newly added catalogs with live pagination.
- Include/exclude genres, format, status, origin, on-sale, and chapter-range filters for title search.
- Complete chapter histories are collected across every 100-chapter server page instead of stopping after the first response.
- Comic images and sanitized novel HTML, explicit lock enforcement, and first-party sign-in for chapters the account already owns.

### Komga

- Self-hosted Komga REST API v1 client supporting `https://` and Tailnet/LAN `http://` server URLs with configurable default library scope and connection testing in Settings.
- Stores API keys (`X-API-Key`, recommended for Komga v1.x) or Email & Password (HTTP Basic Auth) in Paperback secure state and attaches auth headers only to the configured server origin—including cover thumbnails and comic page streams.
- On Deck, Recently Updated, Recently Added, and dynamic per-library discovery rails, plus title search, pasted series URL resolution, and library, status, genre, tag, and sort filters.
- Full series metadata, stable Komga book IDs with media format and page-count visibility, deterministic page ordering, and automatic `?convert=png` conversion for non-JPEG/PNG/WEBP pages.

### MadaraDex

- New series, recent chapter updates, trending titles, most viewed, top rated, genres, and all seven live sort modes.
- Complete genre, matching mode, author, artist, release year, adult-content, and status filters.
- Numeric WordPress post IDs and exact chapter IDs remain compatible with existing Paperback libraries and reading progress.
- Anonymous reader authorization, authenticated CDN delivery, retry-once recovery, inline and AJAX chapter lists, and encrypted chapter-protector support.

### Mgeko

- Popular all time, top rated, latest updates, recently added, popular today, genres, and all nine live sort modes.
- Include/exclude genres, status, format, tags, chapter range, minimum rating, completion, translation, and break-status filters.
- Safe mode is enabled by default and is sent to Mgeko’s catalog API for every discovery and title-search request.
- Exact archived series and reader slugs, fractional chapter numbers, deterministic dates, and clean image-page ordering.

### Penguin Squad

Penguin Squad 1.0.1 fixes backward chapter navigation and keeps chapter sorting indices stable between full and incremental refreshes. Refresh the chapter list after updating.

- One verified `All novels` catalog rail built from real `/novels?page=N` server pages, keyword search from `/search?q=`, and pasted series or chapter URLs.
- Chapter identity and access come from the series page's structured chapter records, corroborated by the same page's chapter links and declared totals.
- Complete chapter histories stay visible, including premium chapters, which are labelled and refused instead of served as previews.
- Public chapters use the site's sanitized novel HTML with its translation attribution retained; unapproved image hosts are dropped and no account, purchase, or unlock flow exists.

### Qi Manga

- Featured, popular, pinned, latest, editor-selected, newly added, and complete genre discovery from Qi Manga's structured API.
- Live genre, format, sorting, and frontend-supported status filters (Ongoing, Completed, Hiatus, and Dropped), plus dedicated title search and pasted series URL resolution. Qi Manga's upstream title-search endpoint does not combine those browse filters.
- Punctuation-safe series and chapter IDs, verified complete chapter pagination, ordered comic pages, and sanitized novel HTML.
- First-party Qi Manga sign-in for chapters the account already owns; unavailable chapters retain explicit lock and coin-price labels.

### Rinko Comics

- Newest-series and all non-empty genre discovery, REST title search, pasted series URLs, and all four public catalog sort modes.
- Punctuation-safe series and chapter identifiers combine the canonical route slug with the stable WordPress post ID.
- Complete chapter histories use each series page's fresh first-party nonce and validate the terminal AJAX page before exposing results.
- Only chapters marked with Rinko's exact anonymous-public state are listed; readers use ordered images from the dedicated Rinko CDN without accounts, cookies, coins, purchases, or challenge bypasses.

### Rokari

- Anonymous recently updated and popular catalogs, keyword search, and genre discovery.
- Stable series and chapter slugs, complete page-listed histories, and ordered comic images.
- No account required.

### Thunder Scans

- Popular today, editor’s picks, latest comics, latest novels, recently added titles, and the full genre catalog.
- Status, format, genre, and directory sorting filters, with accurate filtered title search through Thunder’s structured endpoint.
- Stable chapter IDs, exact chapter URL reuse, lock and coin-price labels, and a preference to hide unavailable chapters.
- First-party profile validation and purchased-chapter access without any automated purchase or unlock action.

### Valir Scans

- Recently updated, trending, popular, most viewed, highest rated, longest, and newly added catalogs with the full live genre taxonomy.
- Include/exclude genres, format, status, origin, on-sale, and chapter-range filters for title search.
- Multi-page histories are verified beyond 200 chapters, with distinct public and internal slugs preserved so valid chapters never resolve to blank pages.
- Comic images and sanitized novel HTML, explicit lock enforcement, and first-party sign-in for chapters the account already owns.

### Vortex Scans

- Latest updates, popular titles, recently added series, genres, pagination, and sorting.
- Title and pasted-URL search with status, type, direction, and include/exclude genre filters.
- Google or Discord sign-in, paid-state metadata, and access to chapters Vortex reports as purchased.
- Comic images and sanitized novel HTML with deterministic page order.

## Quick start

1. Open the [repository installation page][install-page] on the device running Paperback.
2. Add **paperback-corruptbytes** as a repository.
3. Install any combination of Atsumaru, Diva Scans, Komga, MadaraDex, Mgeko, Penguin Squad, Qi Manga, Rinko Comics, Rokari, Thunder Scans, Valir Scans, and Vortex Scans.

Paperback applies profile visibility before listing repository sources. Rinko Comics and Valir Scans are marked **Mature**; Diva Scans, Penguin Squad, and Qi Manga are marked **Adult** because their catalogs include mature or explicit titles. Sign in to Paperback and enable the corresponding content level if either source is absent from the extension list. If the repository was added while a release was still deploying, refresh it after the public repository page shows the new source.

### Updating from alpha

Refresh the saved repository and install each extension's latest stable version, then reopen Paperback. Atsumaru is **1.1.1**, Penguin Squad is **1.0.1**, and the other nine extensions are **1.0.2**. These versions include the shared NovelDash reader-envelope and text-record boundary fixes. The stable releases include a fix for a parser dependency's cold-start crash in the app's JavaScript runtime. Library and chapter IDs are unchanged; do not delete your library to update. If an extension still shows **UNLOADED**, report its version, Paperback version, and extension error/log output. An unloaded label alone does not identify its cause.

## Paperback themes

[Download shiba.pbcolors](https://michaelasper.github.io/paperback-corruptbytes/shiba.pbcolors) for warm white reading areas, orange controls, and a separate dark palette. Shiba is unchanged.

[Download dr-pepper.pbcolors](https://michaelasper.github.io/paperback-corruptbytes/dr-pepper.pbcolors) for pink controls on wine-gray dark backgrounds and a cream light palette with burgundy controls. The published link becomes available after the release containing this theme deploys. Before that, use `themes/dr-pepper.pbcolors` from this checkout.

To preview or edit either file, open the [Paperback theme editor](https://theme.pirate.vodka), select **Import**, and choose the `.pbcolors` file. Select **Show preview** and inspect **Light** and **Dark**. Before editing one mode, turn off **Modes linked**. Import enables linking again. Select **Export** and keep the name `shiba` or `dr-pepper` to download the matching file.

The editor preview is not a native Paperback test. It dims completed chapters and leaves five role mappings unresolved. Native materials can also differ. Do not infer blanket accessibility compliance from the preview or the numeric contrast checks.

### Dr Pepper palette

The palette comes from [michaelasper/theme at dac3df1](https://github.com/michaelasper/theme/tree/dac3df18db588f704a13d9fea94eeec472a1d201), specifically its Pi and Herdr Dr Pepper themes. The source provides only a dark appearance. The light mode below is a Paperback adaptation. Herdr's `foreground` means terminal text; Paperback's `foreground` is a fill.

[Celarye/Paperback-themes at 6283ee0](https://github.com/Celarye/Paperback-themes/tree/6283ee041318cadad07f7c520e7a16ab2f30b589) is the paired-mode RGBA format reference. RGB channels are hex bytes divided by 255. Its older role names and optional metadata are not this repository's closed 20-role schema.

| Paperback role         | Light hex            | Dark hex             |
| ---------------------- | -------------------- | -------------------- |
| background             | `#faf3ea`            | `#352f32`            |
| foreground             | `#fff8f0`            | `#3c3539`            |
| tertiary               | `#eee3e1`            | `#40353c`            |
| text                   | `#352f32`            | `#faf3ea`            |
| textSecondary          | `#59434b`            | `#c3b7bd`            |
| textTertiary           | `#674e58`            | `#ae9da5`            |
| accent, primary, alert | `#704555`            | `#efabbc`            |
| primaryText, alertText | `#faf3ea`            | `#352f32`            |
| secondary              | `#ead8dc`            | `#514047`            |
| secondaryText          | `#704555`            | `#faf3ea`            |
| tertiaryText           | `#59434b`            | `#faf3ea`            |
| border                 | `#89727c`            | `#a08791`            |
| separator              | `#d3bfc6`            | `#84737b`            |
| success                | `#d9e9df`            | `#315348`            |
| error                  | `#f3d7dc`            | `#704555`            |
| warning                | `#e8c99c`            | `#e8c99c`            |
| overlay                | `#352f32`, alpha 0.3 | `#2d272a`, alpha 0.5 |

All other roles are opaque. Dark backgrounds, text tiers, pink controls, border, separator, secondary fill, warning, and overlay hue retain source hex values. The source uses `#a4d2c2` and `#ff98a3` as terminal success/error text. Paperback uses status fills, so dark success becomes `#315348` and dark error reuses the source selection `#704555` for readable cream text. Light mode reuses the source cream, dark text, selection burgundy, and warning. It adapts the text tiers, tertiary and secondary fills, border, separator, and status fills shown above. Overlay opacity is a Paperback adaptation.

### Maintain the theme files

Edit `themes/shiba.pbcolors` or `themes/dr-pepper.pbcolors` directly. `npm run bundle` validates both files before writing either theme, checks supported contrast pairs, copies their bytes, and verifies both packaged files. Themes do not change extension IDs or versions. After deployment, run the batch published-byte check against the release checkout:

```bash
PUBLISHED_REPOSITORY_URL=https://michaelasper.github.io/paperback-corruptbytes/ \
PUBLISHED_RELEASE_KEY="$(git rev-parse HEAD)" \
  node scripts/themes.mjs verify-published
```

## Account-backed chapters

Thunder Scans, Qi Manga, Valir Scans, Diva Scans, and Vortex Scans can expose chapters the signed-in site reports as purchased. Open the extension’s settings, choose its sign-in action, complete authentication on the source’s first-party page, return to the account or profile page, then tap **Done** so Paperback can import only the resulting source cookies.

Paperback’s embedded browser does not currently provide a secure external-browser or passkey handoff. If your normal sign-in depends on a passkey, use another first-party method the source offers inside the embedded view.

MadaraDex does not require a user account. Its short-lived anonymous reader token refreshes automatically; the settings screen also offers a manual refresh and first-party verification view. Atsumaru, Mgeko, Rinko Comics, and Rokari do not require authentication.

## Install from source

```bash
git clone https://github.com/michaelasper/paperback-corruptbytes.git
cd paperback-corruptbytes
npm ci
npm run serve
```

Open the LAN URL printed by the development server on your Paperback device. Builds from `main` deploy to GitHub Pages automatically.

## Prerequisites

| Requirement    | Version or purpose                                                           |
| -------------- | ---------------------------------------------------------------------------- |
| Paperback      | 0.9.x                                                                        |
| Node.js        | 24 or newer for local development                                            |
| Source account | Optional; used only by account-backed extensions for content you already own |

## Privacy and access boundaries

Every cookie jar accepts only explicitly trusted source domains. Account sessions never travel to unrelated image hosts, stale responses cannot resurrect a cleared session, and logout preserves only non-account Cloudflare clearance. MadaraDex’s anonymous fingerprint and reader token are shared only with its first-party CDN because the CDN requires both the token and source referer. Response bodies are bounded before decoding, and novel content is reduced to safe XHTML before it reaches Paperback’s reader.

No extension in this repository collects credentials, initiates purchases, defeats time or coin locks, or claims access that the source has not granted.

## Development

```bash
npm ci
npm test
npm run conformance
npm run bundle
npm run test:monte-carlo
npm run test:live
npm run test:live:random
```

`npm test` covers deterministic fixtures, authentication boundaries, the shared engine, and seeded Monte Carlo invariants. `npm run test:monte-carlo` runs 2,200 generated reader scenarios across all eleven sources (five seeds, 40 scenarios per source), 200 cold starts with varied persisted state, 1,000 binary-decoder samples, and the deeper Qi Manga/Rinko Comics ID, timeline, and hostile-markup suites. Failures report replay seeds and iteration numbers. Builds also cold-start the actual release bundles without Node/browser globals. These checks are not native Paperback UI verification. `npm run test:live` checks all eleven public protocols, including Atsumaru’s full anonymous rails and exported-library IDs, Rinko's nonce-paginated public history, Penguin Squad's catalog traversal and public-only reader, complete multi-page chapter histories, discovery, filters, anonymous CDN authorization, readable comics and novels, and real locked states; it never attempts a purchase.

Scheduled CI gates ten public protocols. MadaraDex runs as a separate non-gating probe because GitHub-hosted requests can receive HTTP 403. Inspect the probe's logs; a green workflow does not mean MadaraDex passed.

`npm run test:live:random` samples catalogs, series, complete chapter lists, and readable chapters for all eleven sources through production parsers, including Rokari and Penguin Squad. It prints the random seed for replay; set `LIVE_RANDOM_SEED` to that unsigned 32-bit value and `LIVE_RANDOM_SAMPLES` from 1 through 8 to reproduce or widen a run. Independent source jobs use stable per-source random streams and a bounded worker pool; set `LIVE_RANDOM_CONCURRENCY` from 1 through 8 to tune the pool without changing what a seed selects (the default is 3).

Dependencies use the newest published compatible versions. The upstream Paperback SDK/toolchain still publish their newest builds under the `alpha` npm tag; their package labels do not make these extension releases prereleases.

Use [the project verification skill](.pi/skills/verify-paperback/SKILL.md) and its feature map for launch, doctor, live drives, retained evidence, and cleanup. Invoke it in Pi with `/skill:verify-paperback` after reloading skills.

Add each extension under `src/<ExtensionName>/` with its own config, implementation, tests, and static assets. Cross-source URL, HTML, cache, request, and cookie behavior belongs in `src/shared/` with regression coverage for every existing consumer.

## Contributing

Focused issues and pull requests are welcome. Include a regression test for behavior changes and run `npm test`, `npm run conformance`, and `npm run bundle` before opening a pull request.

## License

Copyright is reserved. No permission to copy, modify, or redistribute the software is granted without prior written permission; see [LICENSE](LICENSE).

## Acknowledgments

- [nyzzik/extensions](https://github.com/nyzzik/extensions) for the Asura Scans extension used as an early structural reference.
- [Inkdex general extensions](https://github.com/inkdex/general-extensions) for current Paperback 0.9.x project conventions.
- [Keiyoushi extensions-source](https://github.com/keiyoushi/extensions-source) for independent Vortex, Mgeko, and MadaraDex protocol references.
- [Inkdex Madara extensions](https://github.com/inkdex/madara-extensions) and [Nicartjay PaperbackExt](https://github.com/Nicartjay/PaperbackExt) for additional Madara protocol cross-checks.

---

Crafted with [Readme Craft](https://github.com/motiful/readme-craft)

[ci-shield]: https://github.com/michaelasper/paperback-corruptbytes/actions/workflows/ci.yml/badge.svg
[ci-url]: https://github.com/michaelasper/paperback-corruptbytes/actions/workflows/ci.yml
[install-page]: https://michaelasper.github.io/paperback-corruptbytes/
[license-shield]: https://img.shields.io/badge/license-all%20rights%20reserved-5c6370
[license-url]: LICENSE
[node-shield]: https://img.shields.io/badge/Node.js-24%2B-339933
[node-url]: https://nodejs.org/
[paperback-shield]: https://img.shields.io/badge/Paperback-0.9.x-6f42c1
[paperback-url]: https://github.com/Paperback-iOS/app
