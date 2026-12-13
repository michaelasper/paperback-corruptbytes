import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import { KomgaInterceptor } from "./interceptor.js";
import { TEST_SERVER_URL } from "./test-fixtures.js";

const originalApplication = globalThis.Application;

beforeEach(() => {
  Object.assign(globalThis, {
    Application: {
      getDefaultUserAgent: async () => "PaperbackTest/1.0",
      registerInterceptor: () => undefined,
      Selector: () => "selector",
      setRedirectHandler: () => undefined,
    },
  });
});

afterEach(() => {
  Object.assign(globalThis, { Application: originalApplication });
});

describe("Komga request interceptor", () => {
  it("attaches X-API-Key to matching Komga API, thumbnail, and page requests", async () => {
    const interceptor = new KomgaInterceptor("testInterceptor", () => ({
      serverUrl: TEST_SERVER_URL,
      authMode: "api_key",
      apiKey: "demo-api-key",
    }));

    const apiReq = await interceptor.interceptRequest({
      url: `${TEST_SERVER_URL}/api/v1/series`,
      method: "GET",
    });
    assert.equal(apiReq.headers?.["X-API-Key"], "demo-api-key");
    assert.equal(apiReq.headers?.["Accept"], "application/json");
    assert.equal(apiReq.headers?.["User-Agent"], "PaperbackTest/1.0");

    const thumbReq = await interceptor.interceptRequest({
      url: `${TEST_SERVER_URL}/api/v1/series/0SER1/thumbnail`,
      method: "GET",
    });
    assert.equal(thumbReq.headers?.["X-API-Key"], "demo-api-key");
    assert.match(thumbReq.headers?.["Accept"] ?? "", /^image\//);

    const pageReq = await interceptor.interceptRequest({
      url: `${TEST_SERVER_URL}/api/v1/books/0BOOK1/pages/3?convert=png`,
      method: "GET",
    });
    assert.equal(pageReq.headers?.["X-API-Key"], "demo-api-key");
    assert.match(pageReq.headers?.["Accept"] ?? "", /^image\//);
  });

  it("attaches HTTP Basic Auth headers when configured for basic mode", async () => {
    const interceptor = new KomgaInterceptor("testInterceptor", () => ({
      serverUrl: TEST_SERVER_URL,
      authMode: "basic",
      email: "reader@example.invalid",
      password: "secret-value",
    }));

    const req = await interceptor.interceptRequest({
      url: `${TEST_SERVER_URL}/api/v1/books/0BOOK1/pages/1`,
      method: "GET",
      headers: { "X-API-Key": "stale-key" },
    });
    assert.equal(req.headers?.["X-API-Key"], undefined);
    assert.equal(
      req.headers?.["Authorization"],
      `Basic ${Buffer.from("reader@example.invalid:secret-value", "utf8").toString("base64")}`,
    );
  });

  it("strips auth headers from requests targeting unrelated origins", async () => {
    const interceptor = new KomgaInterceptor("testInterceptor", () => ({
      serverUrl: TEST_SERVER_URL,
      authMode: "api_key",
      apiKey: "demo-api-key",
    }));

    const thirdParty = await interceptor.interceptRequest({
      url: "https://cdn.unrelated.example/cover.jpg",
      method: "GET",
      headers: {
        "X-API-Key": "leaked-key",
        Authorization: "Basic leaked",
        Cookie: "session=leaked",
        Accept: "image/png",
      },
    });
    assert.equal(thirdParty.headers?.["X-API-Key"], undefined);
    assert.equal(thirdParty.headers?.["Authorization"], undefined);
    assert.equal(thirdParty.headers?.["Cookie"], undefined);
    assert.equal(thirdParty.headers?.["Accept"], "image/png");
  });

  it("blocks redirects leaving the configured Komga origin", async () => {
    const interceptor = new KomgaInterceptor("testInterceptor", () => ({
      serverUrl: TEST_SERVER_URL,
      authMode: "api_key",
      apiKey: "demo-api-key",
    }));

    const sameOrigin = await interceptor.interceptRedirect(
      { url: `${TEST_SERVER_URL}/api/v1/series/0SER1/thumbnail`, method: "GET" },
      { url: `${TEST_SERVER_URL}/api/v1/series/0SER1`, status: 302, headers: {}, cookies: [] },
    );
    assert.equal(sameOrigin?.url, `${TEST_SERVER_URL}/api/v1/series/0SER1/thumbnail`);

    const crossOrigin = await interceptor.interceptRedirect(
      { url: "https://evil.example/steal", method: "GET" },
      { url: `${TEST_SERVER_URL}/api/v1/series/0SER1`, status: 302, headers: {}, cookies: [] },
    );
    assert.equal(crossOrigin, undefined);
  });
});
