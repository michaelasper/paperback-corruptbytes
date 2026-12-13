import {
  PaperbackInterceptor,
  URL as PaperbackURL,
  type Request,
  type Response,
} from "@paperback/types";

import { DEFAULT_IMAGE_ACCEPT, setHeaderIfMissing } from "../shared/http.js";
import {
  buildAuthHeaders,
  isKomgaServerUrl,
  normalizeKomgaServerUrl,
  readKomgaConfig,
  type KomgaServerConfig,
} from "./config.js";

export const KOMGA_INTERCEPTOR_ID = "komgaInterceptor";

const SENSITIVE_HEADERS = new Set(["authorization", "cookie", "origin", "referer", "x-api-key"]);
const KOMGA_IMAGE_PATH = /\/api\/v1\/(?:series|books)\/[^/]+\/(?:thumbnail|pages\/\d+)\/?$/i;

type RedirectApplication = {
  Selector?: (base: object, key: string) => unknown;
  setRedirectHandler?: (selector: unknown) => void;
};

const cloneHeaders = (value: unknown): Record<string, string> => {
  try {
    return Object.fromEntries(
      Object.entries(value ?? {}).filter(
        ([name, headerVal]) =>
          name.length > 0 && name.length <= 256 && typeof headerVal === "string",
      ),
    );
  } catch {
    return {};
  }
};

const deleteHeaderCaseInsensitive = (headers: Record<string, string>, target: string): void => {
  const lower = target.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === lower) delete headers[key];
  }
};

const stripSensitiveHeaders = (headers: Record<string, string>): void => {
  for (const key of Object.keys(headers)) {
    if (SENSITIVE_HEADERS.has(key.toLowerCase())) delete headers[key];
  }
};

const isKomgaImageRequest = (url: string): boolean => {
  try {
    return KOMGA_IMAGE_PATH.test(new PaperbackURL(url).path);
  } catch {
    return KOMGA_IMAGE_PATH.test(url);
  }
};

/**
 * Origin-pinned request interceptor for Komga.
 *
 * Automatically attaches `X-API-Key` or `Authorization: Basic ...` headers to
 * API calls, cover thumbnails, and comic page images targeting the configured
 * Komga server origin, while stripping auth headers from any unrelated host.
 */
export class KomgaInterceptor extends PaperbackInterceptor {
  constructor(
    id: string = KOMGA_INTERCEPTOR_ID,
    private readonly getConfig: () => KomgaServerConfig = readKomgaConfig,
  ) {
    super(id);
  }

  override registerInterceptor(): void {
    super.registerInterceptor();
    if (typeof globalThis.Application === "undefined") return;
    const application = globalThis.Application as unknown as RedirectApplication;
    if (application.Selector && application.setRedirectHandler) {
      application.setRedirectHandler(application.Selector(this, "interceptRedirect"));
    }
  }

  async interceptRedirect(
    proposedRequest: Request,
    redirectedResponse: Response,
  ): Promise<Request | undefined> {
    try {
      const serverUrl = normalizeKomgaServerUrl(this.getConfig().serverUrl);
      if (!serverUrl) return undefined;
      if (!isKomgaServerUrl(redirectedResponse.url, serverUrl)) return undefined;
      return isKomgaServerUrl(proposedRequest.url, serverUrl) ? proposedRequest : undefined;
    } catch {
      return undefined;
    }
  }

  override async interceptRequest(request: Request): Promise<Request> {
    const headers = cloneHeaders(request.headers);
    const config = this.getConfig();
    const serverUrl = normalizeKomgaServerUrl(config.serverUrl);

    if (serverUrl && isKomgaServerUrl(request.url, serverUrl)) {
      const authHeaders = buildAuthHeaders(config);
      deleteHeaderCaseInsensitive(headers, "x-api-key");
      deleteHeaderCaseInsensitive(headers, "authorization");
      if (authHeaders) {
        Object.assign(headers, authHeaders);
      }
      setHeaderIfMissing(
        headers,
        "Accept",
        isKomgaImageRequest(request.url) ? DEFAULT_IMAGE_ACCEPT : "application/json",
      );
    } else {
      stripSensitiveHeaders(headers);
    }

    if (
      typeof globalThis.Application !== "undefined" &&
      typeof Application.getDefaultUserAgent === "function"
    ) {
      setHeaderIfMissing(headers, "User-Agent", await Application.getDefaultUserAgent());
    }

    return { ...request, headers };
  }

  override async interceptResponse(
    _request: Request,
    _response: Response,
    data: ArrayBuffer,
  ): Promise<ArrayBuffer> {
    return data;
  }
}
