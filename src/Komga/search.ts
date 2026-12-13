import {
  AdvancedSearchForm,
  Section,
  SelectRow,
  type SearchQuery,
  type SortingOption,
  type Tag,
} from "@paperback/types";

import { encodePaperbackIdComponent, decodePaperbackIdComponent } from "../shared/ids.js";
import type { KomgaFilterOptions, KomgaSearchMetadata, KomgaSeriesStatus } from "./models.js";

export const KOMGA_SORTING_OPTIONS: SortingOption[] = [
  { id: "title_asc", label: "Title (A–Z)" },
  { id: "title_desc", label: "Title (Z–A)" },
  { id: "last_modified", label: "Recently updated" },
  { id: "created_date", label: "Recently added" },
  { id: "release_date", label: "Release date" },
];

export const KOMGA_SORT_API_VALUES: Record<string, string> = {
  title_asc: "metadata.titleSort,asc",
  title_desc: "metadata.titleSort,desc",
  last_modified: "lastModified,desc",
  created_date: "createdDate,desc",
  release_date: "booksMetadata.releaseDate,desc",
};

export const KOMGA_STATUS_OPTIONS: Tag[] = [
  { id: "ONGOING", title: "Ongoing" },
  { id: "ENDED", title: "Completed" },
  { id: "HIATUS", title: "Hiatus" },
  { id: "ABANDONED", title: "Dropped" },
];

const VALID_STATUSES = new Set<string>(KOMGA_STATUS_OPTIONS.map((option) => option.id));

export const resolveSortParameter = (sortingOption?: SortingOption): string =>
  (sortingOption?.id ? KOMGA_SORT_API_VALUES[sortingOption.id] : undefined) ??
  "metadata.titleSort,asc";

export class KomgaAdvancedSearchForm extends AdvancedSearchForm {
  private libraries: string[];
  private statuses: string[];
  private genres: string[];
  private tags: string[];

  private readonly libraryItems: Tag[];
  private readonly genreItems: Tag[];
  private readonly tagItems: Tag[];

  constructor(query: SearchQuery<KomgaSearchMetadata>, options: KomgaFilterOptions) {
    super();
    const metadata = query.metadata ?? {};
    this.libraryItems = options.libraries
      .filter((library) => !library.unavailable)
      .map((library) => ({ id: library.id, title: library.name }));
    this.genreItems = options.genres.map((genre) => ({
      id: encodePaperbackIdComponent(genre),
      title: genre,
    }));
    this.tagItems = options.tags.map((tag) => ({
      id: encodePaperbackIdComponent(tag),
      title: tag,
    }));

    const allowedLibraries = new Set(this.libraryItems.map((item) => item.id));
    this.libraries = (metadata.libraries ?? []).filter((id) => allowedLibraries.has(id));
    this.statuses = (metadata.statuses ?? []).filter((status) => VALID_STATUSES.has(status));

    const allowedGenres = new Set(this.genreItems.map((item) => item.id));
    this.genres = (metadata.genres ?? [])
      .map((genre) => encodePaperbackIdComponent(genre))
      .filter((id) => allowedGenres.has(id));

    const allowedTags = new Set(this.tagItems.map((item) => item.id));
    this.tags = (metadata.tags ?? [])
      .map((tag) => encodePaperbackIdComponent(tag))
      .filter((id) => allowedTags.has(id));
  }

  async handleLibrariesChange(value: string[]): Promise<void> {
    this.libraries = [...value];
    this.reloadForm();
  }

  async handleStatusesChange(value: string[]): Promise<void> {
    this.statuses = value.filter((status) => VALID_STATUSES.has(status));
    this.reloadForm();
  }

  async handleGenresChange(value: string[]): Promise<void> {
    this.genres = [...value];
    this.reloadForm();
  }

  async handleTagsChange(value: string[]): Promise<void> {
    this.tags = [...value];
    this.reloadForm();
  }

  override getSections() {
    const sections = [
      Section("filters", [
        ...(this.libraryItems.length > 0
          ? [
              SelectRow("libraries", {
                title: "Libraries",
                layout: "list",
                value: this.libraries,
                items: this.libraryItems,
                minItemCount: 0,
                maxItemCount: this.libraryItems.length,
                onValueChange: Application.Selector(
                  this as KomgaAdvancedSearchForm,
                  "handleLibrariesChange",
                ),
              }),
            ]
          : []),
        SelectRow("statuses", {
          title: "Status",
          layout: "flow",
          value: this.statuses,
          items: KOMGA_STATUS_OPTIONS,
          minItemCount: 0,
          maxItemCount: KOMGA_STATUS_OPTIONS.length,
          onValueChange: Application.Selector(
            this as KomgaAdvancedSearchForm,
            "handleStatusesChange",
          ),
        }),
        ...(this.genreItems.length > 0
          ? [
              SelectRow("genres", {
                title: "Genres",
                layout: "flow",
                value: this.genres,
                items: this.genreItems,
                minItemCount: 0,
                maxItemCount: this.genreItems.length,
                onValueChange: Application.Selector(
                  this as KomgaAdvancedSearchForm,
                  "handleGenresChange",
                ),
              }),
            ]
          : []),
        ...(this.tagItems.length > 0
          ? [
              SelectRow("tags", {
                title: "Tags",
                layout: "flow",
                value: this.tags,
                items: this.tagItems,
                minItemCount: 0,
                maxItemCount: this.tagItems.length,
                onValueChange: Application.Selector(
                  this as KomgaAdvancedSearchForm,
                  "handleTagsChange",
                ),
              }),
            ]
          : []),
      ]),
    ];
    return sections;
  }

  override getSearchQueryMetadata(): KomgaSearchMetadata {
    const statuses = this.statuses.filter((status): status is KomgaSeriesStatus =>
      VALID_STATUSES.has(status),
    );
    const genres = this.genres.map(decodePaperbackIdComponent);
    const tags = this.tags.map(decodePaperbackIdComponent);
    return {
      ...(this.libraries.length > 0 && { libraries: [...this.libraries] }),
      ...(statuses.length > 0 && { statuses }),
      ...(genres.length > 0 && { genres }),
      ...(tags.length > 0 && { tags }),
    };
  }
}
