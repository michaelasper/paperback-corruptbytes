import type { Request } from "@paperback/types";
import { parseSetCookie, stringifyCookie } from "cookie";

import { VortexCookieInterceptor } from "./cookies.js";
import { VortexInterceptor } from "./interceptor.js";

const cookies = new VortexCookieInterceptor();
const interceptor = new VortexInterceptor(cookies);

const send = async (request: Request): Promise<Response> => {
  const headers = new Headers(request.headers);
  if (request.cookies && Object.keys(request.cookies).length) {
    headers.set("cookie", stringifyCookie(request.cookies, { encode: String }));
  }
  return fetch(request.url, {
    method: request.method,
    headers,
    redirect: "manual",
    signal: AbortSignal.timeout(30_000),
  });
};

export const fetchVortexLive = async (request: Request): Promise<Response> => {
  const initial = await interceptor.interceptRequest(await cookies.interceptRequest(request));
  const response = await send(initial);
  if (response.status !== 307) return response;

  const location = response.headers.get("location");
  if (!location || new URL(location, response.url).href !== response.url) return response;
  await response.body?.cancel();
  const next = await interceptor.interceptRedirect(initial, {
    url: response.url,
    status: response.status,
    headers: Object.fromEntries(response.headers),
    cookies: response.headers.getSetCookie().flatMap((header) => {
      const { name, value, domain, path, expires, maxAge } = parseSetCookie(header, {
        decode: String,
      });
      if (value === undefined || !domain) return [];
      return [
        {
          name,
          value,
          domain,
          path,
          expires: maxAge === undefined ? expires : new Date(Date.now() + maxAge * 1000),
        },
      ];
    }),
  });
  if (!next) throw new Error("Vortex rejected the visitor cookie redirect.");
  return send(next);
};
