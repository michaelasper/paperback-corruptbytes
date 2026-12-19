import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import type { Request, Response } from "@paperback/types";

import { VortexCookieInterceptor } from "./cookies.js";
import { CloudflareError, VortexInterceptor } from "./interceptor.js";

const originalApplication = globalThis.Application;
const originalURL = globalThis.URL;

const encode = (value: string): ArrayBuffer => new TextEncoder().encode(value).buffer;

beforeEach(() => {
  Object.assign(globalThis, {
    Application: {
      getDefaultUserAgent: async () => "Paperback Test/0.9",
      arrayBufferToUTF8String: (buffer: ArrayBuffer) => new TextDecoder().decode(buffer),
      getSecureState: () => undefined,
      setSecureState: () => undefined,
    },
  });
});

afterEach(() => {
  Object.assign(globalThis, { Application: originalApplication, URL: originalURL });
});

const response = (status: number, headers: Record<string, string> = {}): Response => ({
  url: "https://api.vortexscans.org/api/me",
  status,
  headers,
  cookies: [],
});

describe("VortexInterceptor request headers", () => {
  it("keeps caller headers and cookies while adding first-party API defaults", async () => {
    const interceptor = new VortexInterceptor();
    const request: Request = {
      url: "https://api.vortexscans.org/api/query",
      method: "GET",
      headers: { "x-request-id": "retain-me" },
      cookies: { "better-auth.session_token": "session-cookie" },
    };

    const intercepted = await interceptor.interceptRequest(request);

    assert.notEqual(intercepted, request);
    assert.equal(intercepted.headers?.["x-request-id"], "retain-me");
    assert.deepEqual(intercepted.cookies, request.cookies);
    assert.equal(intercepted.headers?.referer, "https://vortexscans.org/");
    assert.equal(intercepted.headers?.origin, "https://vortexscans.org");
    assert.equal(intercepted.headers?.["user-agent"], "Paperback Test/0.9");
    assert.equal(intercepted.headers?.["accept-language"], "en-US,en;q=0.9");
    assert.match(intercepted.headers?.accept ?? "", /application\/json/i);
  });

  it("requests an image representation for common image extensions", async () => {
    const interceptor = new VortexInterceptor();
    const intercepted = await interceptor.interceptRequest({
      url: "https://vortexscans.org/uploads/page-01.webp?width=1200",
      method: "GET",
    });

    assert.match(intercepted.headers?.accept ?? "", /image\//i);
    assert.doesNotMatch(intercepted.headers?.accept ?? "", /application\/json/i);
  });

  it("keeps the storage image host neutral and strips caller credentials", async () => {
    const interceptor = new VortexInterceptor();
    const cookieStore = new VortexCookieInterceptor();
    const request: Request = {
      url: "https://storage.vortexscans.org/page.webp",
      method: "GET",
      headers: {
        Cookie: "session=private",
        Authorization: "Bearer private",
        Origin: "https://vortexscans.org",
        Referer: "https://vortexscans.org/secret",
      },
      cookies: { "better-auth.session_token": "must-not-leak" },
    };
    await cookieStore.interceptRequest(request);
    const intercepted = await interceptor.interceptRequest(request);

    const headerNames = Object.keys(intercepted.headers ?? {}).map((name) => name.toLowerCase());
    for (const sensitive of ["cookie", "authorization", "origin", "referer"]) {
      assert.equal(headerNames.includes(sensitive), false, `unexpected ${sensitive} header`);
    }
    assert.equal(intercepted.headers?.accept, undefined);
    assert.equal(intercepted.headers?.["user-agent"], "Paperback Test/0.9");
    assert.equal("cookies" in intercepted, false);
  });

  it("recognizes first-party requests when Paperback provides no browser URL global", async () => {
    Object.assign(globalThis, { URL: undefined });
    const interceptor = new VortexInterceptor();

    const intercepted = await interceptor.interceptRequest({
      url: "https://api.vortexscans.org/api/me",
      method: "GET",
    });

    assert.equal(intercepted.headers?.origin, "https://vortexscans.org");
    assert.match(intercepted.headers?.accept ?? "", /application\/json/i);
    await assert.rejects(
      interceptor.interceptResponse(
        { url: "https://api.vortexscans.org/api/me", method: "GET" },
        response(403, { "cf-mitigated": "challenge" }),
        encode("<html><title>Just a moment...</title></html>"),
      ),
      (error: unknown) => error instanceof CloudflareError,
    );
  });

  it("does not invent authorization headers", async () => {
    const interceptor = new VortexInterceptor();
    const intercepted = await interceptor.interceptRequest({
      url: "https://api.vortexscans.org/api/me",
      method: "GET",
    });

    assert.ok(intercepted.headers);
    assert.equal(
      Object.keys(intercepted.headers).some((key) => key.toLowerCase() === "authorization"),
      false,
    );
    assert.equal(intercepted.cookies, undefined);
  });

  it("honors caller-provided header values instead of dropping them", async () => {
    const interceptor = new VortexInterceptor();
    const intercepted = await interceptor.interceptRequest({
      url: "https://api.vortexscans.org/api/me",
      method: "GET",
      headers: {
        Accept: "application/problem+json",
        "User-Agent": "Caller UA",
      },
    });

    assert.equal(intercepted.headers?.Accept, "application/problem+json");
    assert.equal(intercepted.headers?.["User-Agent"], "Caller UA");
    assert.equal(intercepted.headers?.accept, undefined);
    assert.equal(intercepted.headers?.["user-agent"], undefined);
  });
});

describe("Vortex first-party redirects", () => {
  const url = "https://api.vortexscans.org/api/genres";
  const visitor = { name: "_1__vShield_v", value: "fresh", domain: ".vortexscans.org", path: "/" };
  const redirect = { url, status: 307, headers: { location: url }, cookies: [visitor] };

  it("returns the visitor cookie on the same URL without replacing the signed-in session", async () => {
    const store = new VortexCookieInterceptor();
    const interceptor = new VortexInterceptor(store);
    const request = { url, method: "GET", cookies: { "better-auth.session_token": "current" } };
    const next = await interceptor.interceptRedirect(request, {
      ...redirect,
      cookies: [visitor, { ...visitor, name: "better-auth.session_token", value: "stale" }],
    });

    assert.deepEqual(next?.cookies, { ...request.cookies, _1__vShield_v: "fresh" });
    assert.ok(next);
    assert.equal(await interceptor.interceptRedirect(next, redirect), undefined);
    const api = await store.interceptRequest({
      url: "https://api.vortexscans.org/api/me",
      method: "GET",
    });
    assert.deepEqual(api.cookies, { _1__vShield_v: "fresh" });
    assert.equal(await interceptor.interceptRedirect({ url, method: "POST" }, redirect), undefined);
  });

  it("refuses an unusable visitor cookie instead of looping", async () => {
    const interceptor = new VortexInterceptor();
    for (const cookies of [
      [],
      [{ ...visitor, domain: "dashboard.vortexscans.org" }],
      [{ ...visitor, path: "/account" }],
      [{ ...visitor, value: "bad; injected=1" }],
      [{ ...visitor, expires: new Date(0) }],
    ]) {
      assert.equal(
        await interceptor.interceptRedirect({ url, method: "GET" }, { ...redirect, cookies }),
        undefined,
      );
    }
  });

  it("does not copy redirect cookies to another URL or accept them from image hosts", async () => {
    const interceptor = new VortexInterceptor();
    const image = "https://storage.vortexscans.org/page.webp";
    const other = { url: "https://vortexscans.org/", method: "GET" };
    assert.deepEqual(await interceptor.interceptRedirect(other, redirect), other);
    const request = { url: image, method: "GET" };
    assert.equal(await interceptor.interceptRedirect(request, redirect), undefined);
    const neutral = await interceptor.interceptRedirect(request, { ...redirect, url: image });
    assert.equal(neutral?.cookies, undefined);
  });
});

describe("VortexInterceptor Cloudflare detection", () => {
  it("raises CloudflareError for a case-insensitive cf-mitigated challenge", async () => {
    const interceptor = new VortexInterceptor();
    const request: Request = {
      url: "https://api.vortexscans.org/api/query",
      method: "GET",
    };

    await assert.rejects(
      interceptor.interceptResponse(
        request,
        response(403, { "CF-MITIGATED": "Challenge" }),
        encode('{"error":"challenge"}'),
      ),
      (error: unknown) => {
        assert.ok(error instanceof CloudflareError);
        assert.equal(error.resolutionRequest.url, "https://vortexscans.org/");
        assert.equal(error.resolutionRequest.method, "GET");
        return true;
      },
    );
  });

  it("raises CloudflareError for recognizable 403 and 503 HTML challenges", async () => {
    const interceptor = new VortexInterceptor();
    const request: Request = { url: "https://vortexscans.org/series/demo", method: "GET" };
    const challenge =
      "<!doctype html><html><head><title>Just a moment...</title></head>" +
      '<body><div id="challenge-platform">Checking your browser</div></body></html>';

    for (const status of [403, 503]) {
      await assert.rejects(
        interceptor.interceptResponse(
          request,
          response(status, { "Content-Type": "text/html; charset=UTF-8" }),
          encode(challenge),
        ),
        (error: unknown) => error instanceof CloudflareError,
      );
    }
  });

  it("passes through ordinary API authentication and locked errors", async () => {
    const interceptor = new VortexInterceptor();
    const request: Request = { url: "https://api.vortexscans.org/api/me", method: "GET" };

    for (const [status, body] of [
      [401, '{"message":"Unauthorized"}'],
      [403, '{"message":"Chapter is locked"}'],
      [403, "<html><body>Access denied</body></html>"],
    ] as const) {
      const data = encode(body);
      const returned = await interceptor.interceptResponse(
        request,
        response(status, { "content-type": "application/json" }),
        data,
      );
      assert.equal(returned, data);
    }
  });

  it("ignores Cloudflare challenges from unrelated image hosts", async () => {
    const interceptor = new VortexInterceptor();
    const request: Request = { url: "https://cdn.example/page.webp", method: "GET" };
    const data = encode("<!doctype html><html><head><title>Just a moment...</title></head></html>");

    const returned = await interceptor.interceptResponse(
      request,
      {
        url: request.url,
        status: 503,
        headers: { "cf-mitigated": "challenge", "content-type": "text/html" },
        cookies: [],
      },
      data,
    );

    assert.equal(returned, data);
  });
});
