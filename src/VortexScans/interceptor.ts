import type { Request, Response } from "@paperback/types";

import { SourceRequestInterceptor } from "../shared/http.js";
import { isHttpsUrlForHosts } from "../shared/url.js";
import { VortexCookieInterceptor } from "./cookies.js";
import { DOMAIN } from "./network.js";

export { CloudflareError } from "../shared/http.js";

export const VORTEX_INTERCEPTOR_ID = "vortexScansInterceptor";
export const VORTEX_REFERER = `${DOMAIN}/`;
export const VORTEX_ORIGIN = DOMAIN;
export const VORTEX_ACCEPT_LANGUAGE = "en-US,en;q=0.9";
export const VORTEX_JSON_ACCEPT = "application/json, text/plain, */*";
export const VORTEX_IMAGE_ACCEPT =
  "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8";
const VISITOR_COOKIE = "_1__vShield_v";
const FIRST_PARTY_HOSTS = new Set([
  "vortexscans.org",
  "www.vortexscans.org",
  "api.vortexscans.org",
  "dashboard.vortexscans.org",
]);

/** Source-specific configuration for the repository's shared transport policy. */
export class VortexInterceptor extends SourceRequestInterceptor {
  constructor(private readonly cookieStore = new VortexCookieInterceptor()) {
    super(VORTEX_INTERCEPTOR_ID, {
      sourceName: "Vortex Scans",
      resolutionUrl: VORTEX_REFERER,
      referer: VORTEX_REFERER,
      origin: VORTEX_ORIGIN,
      acceptLanguage: VORTEX_ACCEPT_LANGUAGE,
      documentAccept: VORTEX_JSON_ACCEPT,
      imageAccept: VORTEX_IMAGE_ACCEPT,
      isFirstPartyUrl: (value) => isHttpsUrlForHosts(value, FIRST_PARTY_HOSTS),
    });
  }

  override async interceptRedirect(
    request: Request,
    response: Response,
  ): Promise<Request | undefined> {
    const next = await super.interceptRedirect(request, response);
    if (
      !next ||
      response.status !== 307 ||
      next.url !== response.url ||
      !isHttpsUrlForHosts(next.url, FIRST_PARTY_HOSTS)
    ) {
      return next;
    }

    if (next.method !== "GET" || !Array.isArray(response.cookies)) return undefined;
    const visitor = response.cookies.find((cookie) => cookie?.name === VISITOR_COOKIE);
    if (!visitor || !/^\.?vortexscans\.org$/i.test(visitor.domain) || visitor.path !== "/") {
      return undefined;
    }
    this.cookieStore.setCookie(visitor);
    const stored = this.cookieStore
      .cookiesForUrl(next.url)
      .find((cookie) => cookie.name === VISITOR_COOKIE);
    if (
      !stored?.value ||
      stored.value !== visitor.value ||
      stored.value === next.cookies?.[VISITOR_COOKIE]
    ) {
      return undefined;
    }
    return { ...next, cookies: { ...next.cookies, [VISITOR_COOKIE]: stored.value } };
  }
}

export { VortexInterceptor as VortexScansInterceptor };
