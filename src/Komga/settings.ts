import {
  ButtonRow,
  Form,
  InputRow,
  LabelRow,
  Section,
  SelectRow,
  type Tag,
} from "@paperback/types";

import {
  ALL_LIBRARIES_ID,
  KOMGA_SERVER_URL_EXAMPLE,
  clearSavedCredentials,
  getApiKey,
  getAuthMode,
  getBasicEmail,
  getBasicPassword,
  getDefaultLibraryId,
  getRawServerUrl,
  normalizeKomgaServerUrl,
  resetKomgaSettings,
  setApiKey,
  setAuthMode,
  setBasicEmail,
  setBasicPassword,
  setDefaultLibraryId,
  setServerUrl,
} from "./config.js";
import type { KomgaAuthMode, KomgaConnectionResult, KomgaLibrary } from "./models.js";

export const AUTH_MODE_OPTIONS: Tag[] = [
  { id: "api_key", title: "API Key (Recommended)" },
  { id: "basic", title: "Email & Password (Basic Auth)" },
];

export interface KomgaSettingsHooks {
  testConnection(): Promise<KomgaConnectionResult>;
  onSettingsChanged(): void;
}

export class KomgaSettingsForm extends Form {
  public libraries: KomgaLibrary[];
  public statusMessage: string;
  public statusStyle: "success" | "warning" | "error" | "tinted";

  constructor(
    private readonly hooks: KomgaSettingsHooks,
    initialLibraries: KomgaLibrary[] = [],
  ) {
    super();
    this.libraries = [...initialLibraries];
    this.statusMessage = this.initialStatusMessage();
    this.statusStyle = this.initialStatusStyle();
  }

  private initialStatusMessage(): string {
    const rawUrl = getRawServerUrl().trim();
    if (!rawUrl) return "Not configured";
    if (!normalizeKomgaServerUrl(rawUrl)) return "Invalid server URL";
    const mode = getAuthMode();
    const hasCreds =
      mode === "api_key"
        ? Boolean(getApiKey().trim())
        : Boolean(getBasicEmail().trim() && getBasicPassword().length > 0);
    if (!hasCreds) return "Credentials required";
    if (this.libraries.length > 0) {
      const available = this.libraries.filter((lib) => !lib.unavailable).length;
      return `Configured (${available} ${available === 1 ? "library" : "libraries"})`;
    }
    return "Ready — tap Test connection";
  }

  private initialStatusStyle(): "success" | "warning" | "error" | "tinted" {
    const rawUrl = getRawServerUrl().trim();
    if (!rawUrl) return "warning";
    if (!normalizeKomgaServerUrl(rawUrl)) return "error";
    const mode = getAuthMode();
    const hasCreds =
      mode === "api_key"
        ? Boolean(getApiKey().trim())
        : Boolean(getBasicEmail().trim() && getBasicPassword().length > 0);
    return hasCreds ? "tinted" : "warning";
  }

  private notifyChanged(): void {
    this.hooks.onSettingsChanged();
    try {
      if (typeof Application.invalidateDiscoverSections === "function") {
        Application.invalidateDiscoverSections();
      }
    } catch {
      // Optional in test hosts.
    }
  }

  async handleServerUrlChange(value: string): Promise<void> {
    setServerUrl(value);
    const trimmed = value.trim();
    if (!trimmed) {
      this.statusMessage = "Not configured";
      this.statusStyle = "warning";
    } else if (!normalizeKomgaServerUrl(trimmed)) {
      this.statusMessage = "Invalid server URL";
      this.statusStyle = "error";
    } else {
      this.statusMessage = "Server URL updated — tap Test connection";
      this.statusStyle = "tinted";
    }
    this.notifyChanged();
    this.reloadForm();
  }

  async handleAuthModeChange(value: string[]): Promise<void> {
    const selected: KomgaAuthMode = value[0] === "basic" ? "basic" : "api_key";
    setAuthMode(selected);
    this.statusMessage = this.initialStatusMessage();
    this.statusStyle = this.initialStatusStyle();
    this.notifyChanged();
    this.reloadForm();
  }

  async handleApiKeyChange(value: string): Promise<void> {
    setApiKey(value);
    this.statusMessage = value.trim()
      ? "API key saved — tap Test connection"
      : "Credentials required";
    this.statusStyle = value.trim() ? "tinted" : "warning";
    this.notifyChanged();
    this.reloadForm();
  }

  async handleEmailChange(value: string): Promise<void> {
    setBasicEmail(value);
    this.statusMessage = this.initialStatusMessage();
    this.statusStyle = this.initialStatusStyle();
    this.notifyChanged();
    this.reloadForm();
  }

  async handlePasswordChange(value: string): Promise<void> {
    setBasicPassword(value);
    this.statusMessage = this.initialStatusMessage();
    this.statusStyle = this.initialStatusStyle();
    this.notifyChanged();
    this.reloadForm();
  }

  async handleDefaultLibraryChange(value: string[]): Promise<void> {
    const selected = value[0];
    setDefaultLibraryId(selected === ALL_LIBRARIES_ID ? undefined : selected);
    this.notifyChanged();
    this.reloadForm();
  }

  async handleTestConnection(): Promise<void> {
    const result = await this.hooks.testConnection();
    this.statusMessage = result.message;
    this.statusStyle = result.connected ? "success" : "error";
    if (result.connected) {
      this.libraries = result.libraries;
      const currentDefault = getDefaultLibraryId();
      if (
        currentDefault &&
        !this.libraries.some((library) => library.id === currentDefault && !library.unavailable)
      ) {
        setDefaultLibraryId(undefined);
      }
      this.notifyChanged();
    }
    this.reloadForm();
  }

  async handleClearCredentials(): Promise<void> {
    clearSavedCredentials();
    this.statusMessage = "Saved credentials cleared";
    this.statusStyle = "warning";
    this.notifyChanged();
    this.reloadForm();
  }

  async handleResetSettings(): Promise<void> {
    resetKomgaSettings();
    this.libraries = [];
    this.statusMessage = "All Komga settings cleared";
    this.statusStyle = "warning";
    this.notifyChanged();
    this.reloadForm();
  }

  override getSections() {
    const serverUrl = getRawServerUrl();
    const authMode = getAuthMode();
    const apiKey = getApiKey();
    const email = getBasicEmail();
    const password = getBasicPassword();
    const defaultLibraryId = getDefaultLibraryId();

    const libraryItems: Tag[] = [
      { id: ALL_LIBRARIES_ID, title: "All libraries" },
      ...this.libraries
        .filter((library) => !library.unavailable)
        .map((library) => ({ id: library.id, title: library.name })),
    ];
    if (defaultLibraryId && !libraryItems.some((item) => item.id === defaultLibraryId)) {
      libraryItems.push({ id: defaultLibraryId, title: `Library (${defaultLibraryId})` });
    }

    const hasCredentials = Boolean(apiKey || email || password);

    return [
      Section(
        {
          id: "server",
          header: "Komga Server",
          footer: `Example: ${KOMGA_SERVER_URL_EXAMPLE} — Supports https:// and Tailnet/LAN http://. Trailing slashes are stripped automatically.`,
        },
        [
          InputRow("server_url", {
            title: "Server URL",
            value: serverUrl,
            onValueChange: Application.Selector(this as KomgaSettingsForm, "handleServerUrlChange"),
          }),
          LabelRow("connection_status", {
            title: "Status",
            value: { text: this.statusMessage, style: this.statusStyle },
          }),
          ButtonRow("test_connection", {
            title: "Test connection & refresh libraries",
            onSelect: Application.Selector(this as KomgaSettingsForm, "handleTestConnection"),
          }),
        ],
      ),
      Section(
        {
          id: "authentication",
          header: "Authentication",
          footer:
            authMode === "api_key"
              ? "Recommended for Komga v1.x. Generate a key in Komga under Account Settings → API Keys. Stored in Paperback secure storage and sent only to your configured Komga server."
              : "Uses HTTP Basic Auth (Authorization header). Stored in Paperback secure storage and sent only to your configured Komga server.",
        },
        [
          SelectRow("auth_mode", {
            title: "Authentication method",
            layout: "list",
            value: [authMode],
            items: AUTH_MODE_OPTIONS,
            minItemCount: 1,
            maxItemCount: 1,
            onValueChange: Application.Selector(this as KomgaSettingsForm, "handleAuthModeChange"),
          }),
          InputRow("api_key", {
            title: "API Key",
            value: apiKey,
            isSecureEntry: true,
            isHidden: authMode !== "api_key",
            onValueChange: Application.Selector(this as KomgaSettingsForm, "handleApiKeyChange"),
          }),
          InputRow("email", {
            title: "Email",
            value: email,
            isHidden: authMode !== "basic",
            onValueChange: Application.Selector(this as KomgaSettingsForm, "handleEmailChange"),
          }),
          InputRow("password", {
            title: "Password",
            value: password,
            isSecureEntry: true,
            isHidden: authMode !== "basic",
            onValueChange: Application.Selector(this as KomgaSettingsForm, "handlePasswordChange"),
          }),
          ButtonRow("clear_credentials", {
            title: "Clear saved credentials",
            isHidden: !hasCredentials,
            onSelect: Application.Selector(this as KomgaSettingsForm, "handleClearCredentials"),
          }),
        ],
      ),
      Section(
        {
          id: "library_filter",
          header: "Library Scope",
          footer:
            "Optional default library filter for Recently Updated, Recently Added, On Deck, and Search. Tap Test connection above to load your libraries.",
        },
        [
          SelectRow("default_library", {
            title: "Default library",
            layout: "list",
            value: [defaultLibraryId ?? ALL_LIBRARIES_ID],
            items: libraryItems,
            minItemCount: 1,
            maxItemCount: 1,
            onValueChange: Application.Selector(
              this as KomgaSettingsForm,
              "handleDefaultLibraryChange",
            ),
          }),
        ],
      ),
      Section(
        {
          id: "maintenance",
          footer: "Removes the saved server URL, library preference, and secure credentials.",
        },
        [
          ButtonRow("reset_settings", {
            title: "Reset all Komga settings",
            isHidden: !serverUrl && !hasCredentials && !defaultLibraryId,
            onSelect: Application.Selector(this as KomgaSettingsForm, "handleResetSettings"),
          }),
        ],
      ),
    ];
  }
}
