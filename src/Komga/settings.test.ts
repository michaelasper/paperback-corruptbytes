import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import type { FormItemElement, FormSectionElement } from "@paperback/types";

import {
  ALL_LIBRARIES_ID,
  KOMGA_SERVER_URL_EXAMPLE,
  getApiKey,
  getAuthMode,
  getBasicEmail,
  getBasicPassword,
  getDefaultLibraryId,
  getRawServerUrl,
} from "./config.js";
import { KomgaSettingsForm } from "./settings.js";

const originalApplication = globalThis.Application;

let state = new Map<string, unknown>();
let secureState = new Map<string, unknown>();
let discoverInvalidations = 0;

const item = <T>(sections: FormSectionElement<unknown>[], id: string): T => {
  const found = sections
    .flatMap((section) => section.items)
    .find((candidate) => candidate.id === id);
  assert.ok(found, `Missing form item ${id}`);
  return found as FormItemElement<unknown> as T;
};

beforeEach(() => {
  state = new Map();
  secureState = new Map();
  discoverInvalidations = 0;
  Object.assign(globalThis, {
    Application: {
      Selector: () => "selector",
      formDidChange: () => undefined,
      invalidateDiscoverSections: () => {
        discoverInvalidations += 1;
      },
      getState: (key: string) => state.get(key),
      setState: (value: unknown, key: string) => {
        if (value === undefined) state.delete(key);
        else state.set(key, value);
      },
      getSecureState: (key: string) => secureState.get(key),
      setSecureState: (value: unknown, key: string) => {
        if (value === undefined) secureState.delete(key);
        else secureState.set(key, value);
      },
    },
  });
});

afterEach(() => {
  Object.assign(globalThis, { Application: originalApplication });
});

describe("Komga settings form", () => {
  it("shows example server URL, toggles API key vs Basic Auth inputs, and stores secrets securely", async () => {
    let settingsChanges = 0;
    const form = new KomgaSettingsForm({
      testConnection: async () => ({
        connected: true,
        message: "Connected (2 libraries)",
        libraries: [
          { id: "0LIBMANGA0001", name: "Manga", unavailable: false },
          { id: "0LIBCOMICS002", name: "Comics", unavailable: false },
        ],
      }),
      onSettingsChanged: () => {
        settingsChanges += 1;
      },
    });

    let sections = form.getSections();
    assert.match(sections[0]?.footer ?? "", new RegExp(KOMGA_SERVER_URL_EXAMPLE));
    assert.equal(item<{ isHidden: boolean }>(sections, "api_key").isHidden, false);
    assert.equal(item<{ isHidden: boolean }>(sections, "email").isHidden, true);
    assert.equal(item<{ isHidden: boolean }>(sections, "password").isHidden, true);

    await form.handleServerUrlChange(`${KOMGA_SERVER_URL_EXAMPLE}/`);
    assert.equal(getRawServerUrl(), KOMGA_SERVER_URL_EXAMPLE);

    await form.handleApiKeyChange("demo-key-value");
    assert.equal(getApiKey(), "demo-key-value");
    assert.equal(
      item<{ isSecureEntry?: boolean }>(form.getSections(), "api_key").isSecureEntry,
      true,
    );

    await form.handleAuthModeChange(["basic"]);
    assert.equal(getAuthMode(), "basic");
    sections = form.getSections();
    assert.equal(item<{ isHidden: boolean }>(sections, "api_key").isHidden, true);
    assert.equal(item<{ isHidden: boolean }>(sections, "email").isHidden, false);
    assert.equal(item<{ isHidden: boolean }>(sections, "password").isHidden, false);

    await form.handleEmailChange("reader@example.invalid");
    await form.handlePasswordChange("demo-pass");
    assert.equal(getBasicEmail(), "reader@example.invalid");
    assert.equal(getBasicPassword(), "demo-pass");
    assert.ok(settingsChanges >= 5);
    assert.ok(discoverInvalidations >= 5);
  });

  it("tests connection, populates library selector, clears credentials, and resets settings", async () => {
    const form = new KomgaSettingsForm({
      testConnection: async () => ({
        connected: true,
        message: "Connected as reader@example.invalid (2 libraries)",
        libraries: [
          { id: "0LIBMANGA0001", name: "Manga", unavailable: false },
          { id: "0LIBCOMICS002", name: "Comics", unavailable: false },
        ],
      }),
      onSettingsChanged: () => undefined,
    });

    await form.handleServerUrlChange(KOMGA_SERVER_URL_EXAMPLE);
    await form.handleApiKeyChange("demo-key");
    await form.handleTestConnection();

    assert.equal(form.statusStyle, "success");
    assert.match(form.statusMessage, /2 libraries/);
    const libRow = item<{ form: { params: { items: Array<{ id: string; title: string }> } } }>(
      form.getSections(),
      "default_library",
    );
    assert.deepEqual(
      libRow.form.params.items.map((option) => option.id),
      [ALL_LIBRARIES_ID, "0LIBMANGA0001", "0LIBCOMICS002"],
    );

    await form.handleDefaultLibraryChange(["0LIBMANGA0001"]);
    assert.equal(getDefaultLibraryId(), "0LIBMANGA0001");

    await form.handleClearCredentials();
    assert.equal(getApiKey(), "");
    assert.equal(getRawServerUrl(), KOMGA_SERVER_URL_EXAMPLE);

    await form.handleResetSettings();
    assert.equal(getRawServerUrl(), "");
    assert.equal(getDefaultLibraryId(), undefined);
    assert.equal(form.libraries.length, 0);
  });
});
