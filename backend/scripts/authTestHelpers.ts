export interface CookieJar {
  cookies: Record<string, string>;
  rawSetCookies: string[];
}

export function createCookieJar(): CookieJar {
  return { cookies: {}, rawSetCookies: [] };
}

export function updateCookieJar(jar: CookieJar, response: Response): void {
  const headersObj = response.headers as unknown as {
    getSetCookie?: () => string[];
  };
  const setCookies =
    typeof headersObj.getSetCookie === "function"
      ? headersObj.getSetCookie()
      : response.headers.get("set-cookie")
        ? [response.headers.get("set-cookie")!]
        : [];

  if (setCookies.length === 0) return;
  jar.rawSetCookies.push(...setCookies);

  for (const raw of setCookies) {
    const firstPart = raw.split(";")[0]?.trim() || "";
    const eqIndex = firstPart.indexOf("=");
    if (eqIndex <= 0) continue;
    const name = firstPart.slice(0, eqIndex).trim();
    const val = firstPart.slice(eqIndex + 1).trim();
    const lower = raw.toLowerCase();
    if (
      val === "" ||
      lower.includes("max-age=0") ||
      lower.includes("expires=thu, 01 jan 1970")
    ) {
      delete jar.cookies[name];
    } else {
      jar.cookies[name] = decodeURIComponent(val);
    }
  }
}

export function buildCookieHeader(jar: CookieJar): string {
  return Object.entries(jar.cookies)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("; ");
}

export interface RawApiResult<T = Record<string, unknown>> {
  status: number;
  body: T;
  headers: Headers;
  setCookies: string[];
}

export async function rawApiRequest<T = Record<string, unknown>>(
  baseUrl: string,
  method: string,
  path: string,
  options: {
    body?: unknown;
    jar?: CookieJar;
    token?: string;
    csrfToken?: string | null;
    autoCsrf?: boolean;
    headers?: Record<string, string>;
  } = {}
): Promise<RawApiResult<T>> {
  const headers: Record<string, string> = {
    ...(options.headers ?? {}),
  };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  if (options.jar) {
    const cookieHeader = buildCookieHeader(options.jar);
    if (cookieHeader) {
      headers.Cookie = cookieHeader;
    }
    if (options.autoCsrf !== false && options.csrfToken === undefined) {
      const csrf = options.jar.cookies.travel_ai_csrf;
      if (csrf && !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase())) {
        headers["X-CSRF-Token"] = csrf;
      }
    }
  }

  if (typeof options.csrfToken === "string") {
    headers["X-CSRF-Token"] = options.csrfToken;
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const headersObj = response.headers as unknown as {
    getSetCookie?: () => string[];
  };
  const setCookies =
    typeof headersObj.getSetCookie === "function"
      ? headersObj.getSetCookie()
      : response.headers.get("set-cookie")
        ? [response.headers.get("set-cookie")!]
        : [];

  if (options.jar) {
    updateCookieJar(options.jar, response);
  }

  const text = await response.text();
  let parsed: unknown = {};
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text };
    }
  }

  return {
    status: response.status,
    body: parsed as T,
    headers: response.headers,
    setCookies,
  };
}

