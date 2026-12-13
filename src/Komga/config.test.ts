import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import {
  ALL_LIBRARIES_ID,
  KOMGA_API_KEY_SECRET_KEY,
  KOMGA_BASIC_EMAIL_SECRET_KEY,
  KOMGA_BASIC_PASSWORD_SECRET_KEY,
  KOMGA_SERVER_URL_EXAMPLE,
  buildAuthHeaders,
  clearSavedCredentials,
  encodeUtf8Base64,
  getApiKey,
  getAuthMode,
  getBasicEmail,
  getBasicPassword,
  getDefaultLibraryId,
  getRawServerUrl,
  hasConfiguredKomgaServer,
  isKomgaServerUrl,
  normalizeKomgaServerUrl,
  readKomgaConfig,
  requireKomgaConfig,
  resetKomgaSettings,
  setApiKey,
  setAuthMode,
  setBasicEmail,
  setBasicPassword,
  setDefaultLibraryId,
  setServerUrl,
} from "./config.js";

const originalApplication = globalThis.Application;

let state = new Map<string, unknown>();
let secureState = new Map<string, unknown>();

beforeEach(() => {
  state = new Map();
  secureState = new Map();
  Object.assign(globalThis, {
    Application: {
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

describe("Komga config & URL validation", () => {
  it("normalizes HTTPS and LAN/Tailnet HTTP server URLs and strips trailing slashes", () => {
    assert.equal(
      normalizeKomgaServerUrl(`  ${KOMGA_SERVER_URL_EXAMPLE}///  `),
      KOMGA_SERVER_URL_EXAMPLE,
    );
    assert.equal(
      normalizeKomgaServerUrl("http://192.168.1.42:25600/"),
      "http://192.168.1.42:25600",
    );
    assert.equal(
      normalizeKomgaServerUrl("HTTPS://KOMGA.LOCAL:443/komga/"),
      "https://komga.local/komga",
    );
    assert.equal(normalizeKomgaServerUrl("http://komga.lan:80/"), "http://komga.lan");
  });

  it("rejects invalid schemes, embedded credentials, query strings, fragments, and bad ports", () => {
    assert.equal(normalizeKomgaServerUrl(""), undefined);
    assert.equal(normalizeKomgaServerUrl("ftp://komga.local:25600"), undefined);
    assert.equal(normalizeKomgaServerUrl("javascript:alert(1)"), undefined);
    assert.equal(normalizeKomgaServerUrl("https://user:pass@komga.local:25600"), undefined);
    assert.equal(normalizeKomgaServerUrl("https://komga.local:25600?foo=bar"), undefined);
    assert.equal(normalizeKomgaServerUrl("https://komga.local:25600#section"), undefined);
    assert.equal(normalizeKomgaServerUrl("https://komga.local:70000"), undefined);
    assert.equal(normalizeKomgaServerUrl("https://komga.local:25600/../admin"), undefined);
    assert.equal(normalizeKomgaServerUrl("komga.local:25600"), undefined);
  });

  it("matches origin, port, scheme, and base path boundaries strictly", () => {
    const server = "https://komga.tailnet.example:25600/sub";
    assert.equal(
      isKomgaServerUrl("https://komga.tailnet.example:25600/sub/api/v1/series", server),
      true,
    );
    assert.equal(isKomgaServerUrl("https://komga.tailnet.example:25600/sub", server), true);
    assert.equal(
      isKomgaServerUrl("https://komga.tailnet.example:25600/sub2/api/v1/series", server),
      false,
    );
    assert.equal(
      isKomgaServerUrl("http://komga.tailnet.example:25600/sub/api/v1/series", server),
      false,
    );
    assert.equal(
      isKomgaServerUrl("https://komga.tailnet.example:8080/sub/api/v1/series", server),
      false,
    );
    assert.equal(isKomgaServerUrl("https://evil.example/sub/api/v1/series", server), false);
    assert.equal(
      isKomgaServerUrl("https://user@komga.tailnet.example:25600/sub/api/v1/series", server),
      false,
    );
  });

  it("encodes UTF-8 Basic Auth and X-API-Key headers cleanly", () => {
    assert.equal(
      encodeUtf8Base64("reader@example.com:s3cret!"),
      "cmVhZGVyQGV4YW1wbGUuY29tOnMzY3JldCE=",
    );
    assert.equal(
      encodeUtf8Base64("ユーザー:パス"),
      Buffer.from("ユーザー:パス", "utf8").toString("base64"),
    );

    assert.deepEqual(buildAuthHeaders({ authMode: "api_key", apiKey: "  test-api-key-123  " }), {
      "X-API-Key": "test-api-key-123",
    });
    assert.deepEqual(
      buildAuthHeaders({
        authMode: "basic",
        email: "reader@example.com",
        password: "test-password",
      }),
      {
        Authorization: `Basic ${Buffer.from("reader@example.com:test-password", "utf8").toString("base64")}`,
      },
    );
    assert.equal(buildAuthHeaders({ authMode: "api_key", apiKey: "" }), undefined);
    assert.equal(buildAuthHeaders({ authMode: "api_key", apiKey: "bad\r\nheader" }), undefined);
    assert.equal(
      buildAuthHeaders({ authMode: "basic", email: "reader@example.com", password: "" }),
      undefined,
    );
  });

  it("stores credentials exclusively in Paperback secure state and supports clearing/resetting", () => {
    setServerUrl(`${KOMGA_SERVER_URL_EXAMPLE}/`);
    setAuthMode("api_key");
    setApiKey("sample-key-value");
    setBasicEmail("user@example.invalid");
    setBasicPassword("sample-pass");
    setDefaultLibraryId("0LIBMANGA0001");

    assert.equal(getRawServerUrl(), KOMGA_SERVER_URL_EXAMPLE);
    assert.equal(getAuthMode(), "api_key");
    assert.equal(getApiKey(), "sample-key-value");
    assert.equal(getBasicEmail(), "user@example.invalid");
    assert.equal(getBasicPassword(), "sample-pass");
    assert.equal(getDefaultLibraryId(), "0LIBMANGA0001");
    assert.equal(hasConfiguredKomgaServer(), true);

    // Secrets must live in secureState, never plain state.
    assert.equal(secureState.get(KOMGA_API_KEY_SECRET_KEY), "sample-key-value");
    assert.equal(secureState.get(KOMGA_BASIC_EMAIL_SECRET_KEY), "user@example.invalid");
    assert.equal(secureState.get(KOMGA_BASIC_PASSWORD_SECRET_KEY), "sample-pass");
    assert.equal(state.has(KOMGA_API_KEY_SECRET_KEY), false);
    assert.equal(state.has(KOMGA_BASIC_PASSWORD_SECRET_KEY), false);

    clearSavedCredentials();
    assert.equal(getApiKey(), "");
    assert.equal(getBasicEmail(), "");
    assert.equal(getBasicPassword(), "");
    assert.equal(getRawServerUrl(), KOMGA_SERVER_URL_EXAMPLE);
    assert.equal(hasConfiguredKomgaServer(), false);

    setDefaultLibraryId(ALL_LIBRARIES_ID);
    assert.equal(getDefaultLibraryId(), undefined);

    resetKomgaSettings();
    assert.equal(getRawServerUrl(), "");
    assert.equal(getAuthMode(), "api_key");
  });

  it("throws actionable errors when URL or credentials are missing or malformed", () => {
    assert.throws(() => requireKomgaConfig(readKomgaConfig()), /server URL is not configured/i);

    setServerUrl("not-a-url");
    assert.throws(() => requireKomgaConfig(readKomgaConfig()), /server URL is invalid/i);

    setServerUrl(KOMGA_SERVER_URL_EXAMPLE);
    assert.throws(() => requireKomgaConfig(readKomgaConfig()), /API key is not configured/i);

    setAuthMode("basic");
    assert.throws(
      () => requireKomgaConfig(readKomgaConfig()),
      /email and password are not configured/i,
    );
  });
});
