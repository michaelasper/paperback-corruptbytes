import { URL as PaperbackURL } from "@paperback/types";

import { validateOpaqueId } from "../shared/ids.js";
import type { KomgaAuthMode } from "./models.js";

export const KOMGA_SERVER_URL_EXAMPLE = "https://hackmini.bittern-duckbill.ts.net:25600";

export const KOMGA_SERVER_URL_KEY = "komga.server_url";
export const KOMGA_AUTH_MODE_KEY = "komga.auth_mode";
export const KOMGA_DEFAULT_LIBRARY_KEY = "komga.default_library_id";
export const KOMGA_API_KEY_SECRET_KEY = "komga.api_key";
export const KOMGA_BASIC_EMAIL_SECRET_KEY = "komga.basic_email";
export const KOMGA_BASIC_PASSWORD_SECRET_KEY = "komga.basic_password";

export const ALL_LIBRARIES_ID = "all";

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

const hasControlCharacter = (value: string): boolean => {
  for (const character of value) {
    const codePoint = character.codePointAt(0);
    if (codePoint === undefined || codePoint < 0x20 || (codePoint >= 0x7f && codePoint <= 0x9f)) {
      return true;
    }
  }
  return false;
};

export interface KomgaServerConfig {
  serverUrl: string;
  authMode: KomgaAuthMode;
  apiKey?: string;
  email?: string;
  password?: string;
  defaultLibraryId?: string;
}

export interface KomgaValidatedConfig {
  serverUrl: string;
  authMode: KomgaAuthMode;
  authHeaders: Record<string, string>;
  defaultLibraryId?: string;
}

const readState = (key: string): unknown => {
  try {
    return typeof Application.getState === "function" ? Application.getState(key) : undefined;
  } catch {
    return undefined;
  }
};

const writeState = (value: unknown, key: string): void => {
  try {
    if (typeof Application.setState === "function") Application.setState(value, key);
  } catch {
    // Ignore storage unavailability during teardown or test hosts.
  }
};

const readSecureState = (key: string): unknown => {
  try {
    return typeof Application.getSecureState === "function"
      ? Application.getSecureState(key)
      : undefined;
  } catch {
    return undefined;
  }
};

const writeSecureState = (value: unknown, key: string): void => {
  try {
    if (typeof Application.setSecureState === "function") Application.setSecureState(value, key);
  } catch {
    // Ignore secure storage unavailability during teardown or test hosts.
  }
};

const nonEmptyString = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;

const parseProtocol = (parsed: PaperbackURL): string =>
  parsed.protocol.toLowerCase().replace(/:$/, "");

const effectivePort = (parsed: PaperbackURL): string => {
  if (parsed.port) return parsed.port;
  return parseProtocol(parsed) === "https" ? "443" : "80";
};

const isValidPort = (port: string | undefined): boolean => {
  if (!port) return true;
  if (!/^\d{1,5}$/.test(port)) return false;
  const numeric = Number(port);
  return Number.isSafeInteger(numeric) && numeric >= 1 && numeric <= 65_535;
};

const hasQueryItems = (parsed: PaperbackURL): boolean =>
  Boolean(parsed.queryItems && Object.keys(parsed.queryItems).length > 0);

const normalizeBasePath = (path: string): string => {
  if (!path || path === "/") return "";
  const segments: string[] = [];
  for (const segment of path.split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") return "";
    segments.push(segment);
  }
  return segments.length > 0 ? `/${segments.join("/")}` : "";
};

/**
 * Validate and normalize a user-supplied Komga server URL.
 *
 * Accepts `https://` or Tailnet/LAN `http://`, strips trailing slashes, and
 * rejects embedded credentials, query parameters, fragments, and invalid ports.
 */
export const normalizeKomgaServerUrl = (value: unknown): string | undefined => {
  const raw = nonEmptyString(value);
  if (!raw || hasControlCharacter(raw) || /\s/.test(raw)) return undefined;
  if (!/^https?:\/\//i.test(raw)) return undefined;
  if (raw.includes("?") || raw.includes("#")) return undefined;

  let parsed: PaperbackURL;
  try {
    parsed = new PaperbackURL(raw);
  } catch {
    return undefined;
  }

  const scheme = parseProtocol(parsed);
  if (scheme !== "https" && scheme !== "http") return undefined;
  const hostname = parsed.hostname.trim().toLowerCase();
  if (!hostname || parsed.username || parsed.password) return undefined;
  if (!isValidPort(parsed.port)) return undefined;
  if (hasQueryItems(parsed) || parsed.fragment) return undefined;
  if (parsed.path.includes("..")) return undefined;

  const isDefaultPort =
    !parsed.port ||
    (scheme === "https" && parsed.port === "443") ||
    (scheme === "http" && parsed.port === "80");
  const authority = isDefaultPort ? hostname : `${hostname}:${parsed.port}`;
  const basePath = normalizeBasePath(parsed.path);
  return `${scheme}://${authority}${basePath}`;
};

/** True only when `candidateUrl` shares the exact protocol, host, port, and base path of the configured Komga server. */
export const isKomgaServerUrl = (candidateUrl: string, configuredServerUrl: string): boolean => {
  const normalizedBase = normalizeKomgaServerUrl(configuredServerUrl);
  if (!normalizedBase) return false;

  let base: PaperbackURL;
  let candidate: PaperbackURL;
  try {
    base = new PaperbackURL(normalizedBase);
    candidate = new PaperbackURL(candidateUrl);
  } catch {
    return false;
  }

  if (candidate.username || candidate.password) return false;
  if (parseProtocol(base) !== parseProtocol(candidate)) return false;
  if (base.hostname.toLowerCase() !== candidate.hostname.toLowerCase()) return false;
  if (effectivePort(base) !== effectivePort(candidate)) return false;

  const basePath = normalizeBasePath(base.path);
  if (!basePath) return true;
  const candidatePath = candidate.path || "/";
  return candidatePath === basePath || candidatePath.startsWith(`${basePath}/`);
};

const utf8Bytes = (value: string): Uint8Array => {
  if (typeof TextEncoder === "function") return new TextEncoder().encode(value);
  const bytes: number[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const codeUnit = value.charCodeAt(index);
    if (codeUnit < 0x80) {
      bytes.push(codeUnit);
    } else if (codeUnit < 0x800) {
      bytes.push(0xc0 | (codeUnit >> 6), 0x80 | (codeUnit & 0x3f));
    } else if (codeUnit >= 0xd800 && codeUnit <= 0xdbff && index + 1 < value.length) {
      const next = value.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        const codePoint = 0x10000 + ((codeUnit - 0xd800) << 10) + (next - 0xdc00);
        bytes.push(
          0xf0 | (codePoint >> 18),
          0x80 | ((codePoint >> 12) & 0x3f),
          0x80 | ((codePoint >> 6) & 0x3f),
          0x80 | (codePoint & 0x3f),
        );
        index += 1;
      } else {
        bytes.push(0xef, 0xbf, 0xbd);
      }
    } else {
      bytes.push(
        0xe0 | (codeUnit >> 12),
        0x80 | ((codeUnit >> 6) & 0x3f),
        0x80 | (codeUnit & 0x3f),
      );
    }
  }
  return Uint8Array.from(bytes);
};

/** Pure UTF-8 Base64 encoder compatible with both Paperback's JSC runtime and Node.js. */
export const encodeUtf8Base64 = (value: string): string => {
  const bytes = utf8Bytes(value);
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1] ?? 0;
    const third = bytes[index + 2] ?? 0;
    const triplet = (first << 16) | (second << 8) | third;
    output += BASE64_ALPHABET[(triplet >> 18) & 0x3f];
    output += BASE64_ALPHABET[(triplet >> 12) & 0x3f];
    output += index + 1 < bytes.length ? BASE64_ALPHABET[(triplet >> 6) & 0x3f] : "=";
    output += index + 2 < bytes.length ? BASE64_ALPHABET[triplet & 0x3f] : "=";
  }
  return output;
};

export const buildAuthHeaders = (
  config: Pick<KomgaServerConfig, "authMode" | "apiKey" | "email" | "password">,
): Record<string, string> | undefined => {
  if (config.authMode === "api_key") {
    const apiKey = nonEmptyString(config.apiKey);
    if (!apiKey || hasControlCharacter(apiKey)) return undefined;
    return { "X-API-Key": apiKey };
  }

  const email = nonEmptyString(config.email);
  const password =
    typeof config.password === "string" && config.password.length > 0 ? config.password : undefined;
  if (!email || !password) return undefined;
  if (hasControlCharacter(email) || hasControlCharacter(password)) return undefined;
  return { Authorization: `Basic ${encodeUtf8Base64(`${email}:${password}`)}` };
};

export const getRawServerUrl = (): string => {
  const stored = readState(KOMGA_SERVER_URL_KEY);
  return typeof stored === "string" ? stored : "";
};

export const setServerUrl = (value: string): void => {
  const trimmed = value.trim();
  const normalized = normalizeKomgaServerUrl(trimmed);
  writeState(normalized ?? trimmed, KOMGA_SERVER_URL_KEY);
};

export const getAuthMode = (): KomgaAuthMode =>
  readState(KOMGA_AUTH_MODE_KEY) === "basic" ? "basic" : "api_key";

export const setAuthMode = (mode: KomgaAuthMode): void => {
  writeState(mode, KOMGA_AUTH_MODE_KEY);
};

export const getDefaultLibraryId = (): string | undefined => {
  const stored = nonEmptyString(readState(KOMGA_DEFAULT_LIBRARY_KEY));
  if (!stored || stored === ALL_LIBRARIES_ID) return undefined;
  return validateOpaqueId(stored);
};

export const setDefaultLibraryId = (libraryId: string | undefined): void => {
  const normalized = nonEmptyString(libraryId);
  if (!normalized || normalized === ALL_LIBRARIES_ID) {
    writeState(undefined, KOMGA_DEFAULT_LIBRARY_KEY);
    return;
  }
  const safeId = validateOpaqueId(normalized);
  writeState(safeId, KOMGA_DEFAULT_LIBRARY_KEY);
};

export const getApiKey = (): string => {
  const stored = readSecureState(KOMGA_API_KEY_SECRET_KEY);
  return typeof stored === "string" ? stored : "";
};

export const setApiKey = (value: string): void => {
  const trimmed = value.trim();
  writeSecureState(trimmed || undefined, KOMGA_API_KEY_SECRET_KEY);
};

export const getBasicEmail = (): string => {
  const stored = readSecureState(KOMGA_BASIC_EMAIL_SECRET_KEY);
  return typeof stored === "string" ? stored : "";
};

export const setBasicEmail = (value: string): void => {
  const trimmed = value.trim();
  writeSecureState(trimmed || undefined, KOMGA_BASIC_EMAIL_SECRET_KEY);
};

export const getBasicPassword = (): string => {
  const stored = readSecureState(KOMGA_BASIC_PASSWORD_SECRET_KEY);
  return typeof stored === "string" ? stored : "";
};

export const setBasicPassword = (value: string): void => {
  writeSecureState(value.length > 0 ? value : undefined, KOMGA_BASIC_PASSWORD_SECRET_KEY);
};

export const clearSavedCredentials = (): void => {
  writeSecureState(undefined, KOMGA_API_KEY_SECRET_KEY);
  writeSecureState(undefined, KOMGA_BASIC_EMAIL_SECRET_KEY);
  writeSecureState(undefined, KOMGA_BASIC_PASSWORD_SECRET_KEY);
};

export const resetKomgaSettings = (): void => {
  writeState(undefined, KOMGA_SERVER_URL_KEY);
  writeState("api_key", KOMGA_AUTH_MODE_KEY);
  writeState(undefined, KOMGA_DEFAULT_LIBRARY_KEY);
  clearSavedCredentials();
};

export const readKomgaConfig = (): KomgaServerConfig => {
  const apiKey = getApiKey();
  const email = getBasicEmail();
  const password = getBasicPassword();
  const defaultLibraryId = getDefaultLibraryId();
  return {
    serverUrl: getRawServerUrl(),
    authMode: getAuthMode(),
    ...(apiKey && { apiKey }),
    ...(email && { email }),
    ...(password && { password }),
    ...(defaultLibraryId && { defaultLibraryId }),
  };
};

export const requireKomgaConfig = (
  config: KomgaServerConfig = readKomgaConfig(),
): KomgaValidatedConfig => {
  if (!config.serverUrl.trim()) {
    throw new Error(
      `Komga server URL is not configured. Open the Komga extension settings and enter your server URL (for example, ${KOMGA_SERVER_URL_EXAMPLE}).`,
    );
  }

  const serverUrl = normalizeKomgaServerUrl(config.serverUrl);
  if (!serverUrl) {
    throw new Error(
      `Komga server URL is invalid. Enter a valid http:// or https:// URL without credentials or query parameters (for example, ${KOMGA_SERVER_URL_EXAMPLE}).`,
    );
  }

  const authHeaders = buildAuthHeaders(config);
  if (!authHeaders) {
    throw new Error(
      config.authMode === "api_key"
        ? "Komga API key is not configured. Open the Komga extension settings to add an API key or switch to Email & Password."
        : "Komga email and password are not configured. Open the Komga extension settings to enter both credentials or switch to API Key.",
    );
  }

  return {
    serverUrl,
    authMode: config.authMode,
    authHeaders,
    ...(config.defaultLibraryId && { defaultLibraryId: config.defaultLibraryId }),
  };
};

export const hasConfiguredKomgaServer = (
  config: KomgaServerConfig = readKomgaConfig(),
): boolean => {
  try {
    requireKomgaConfig(config);
    return true;
  } catch {
    return false;
  }
};
