// Client for the AL-IHSAN API (/api/v1). Every response is { ok, payLoad } or
// { ok: false, message }; `payLoad` is unwrapped here and failures become ApiError.

export const API_URL = String(import.meta.env.VITE_API_URL ?? "http://localhost:4000/api/v1").replace(/\/+$/, "");

const TOKEN_KEY = "alihsan_console_token";
export const UNAUTHORIZED_EVENT = "alihsan:unauthorized";

export const tokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token: string) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* ignore storage errors (e.g. private browsing) */
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore storage errors */
    }
  },
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  form?: FormData;
}

async function send(path: string, { method = "GET", body, form }: RequestOptions = {}): Promise<Response> {
  const token = tokenStore.get();
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (body !== undefined) headers.set("Content-Type", "application/json");

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }

  // A rejected token on a signed-in session means it expired or was revoked.
  // (Not if the token has been replaced since this request was sent.)
  if (res.status === 401 && token && tokenStore.get() === token) {
    tokenStore.clear();
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  return res;
}

async function request<T>(path: string, options?: RequestOptions): Promise<T> {
  const res = await send(path, options);
  let json: { ok?: boolean; payLoad?: T; message?: string } | null = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON error body */
  }
  if (!res.ok || !json || json.ok === false) {
    throw new ApiError(res.status, json?.message ?? `Request failed (${res.status})`);
  }
  return json.payLoad as T;
}

export const http = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body: body ?? {} }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: "PUT", body: body ?? {} }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body: body ?? {} }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
  upload: <T>(path: string, form: FormData) => request<T>(path, { method: "POST", form }),

  // An authenticated file as a Blob, for showing private pictures on screen.
  async blob(path: string): Promise<Blob> {
    const res = await send(path);
    if (!res.ok) throw new ApiError(res.status, `Request failed (${res.status})`);
    return res.blob();
  },

  // Authenticated file download (documents are private, so a plain link wouldn't carry the token).
  // The file is saved under the name the server gives it, or `filename` if it gives none.
  // With a `body` the request is a POST (e.g. an export of a long list of ids).
  async download(path: string, filename: string, body?: unknown) {
    const res = await send(path, body === undefined ? undefined : { method: "POST", body });
    if (!res.ok) {
      let message = `Download failed (${res.status})`;
      try {
        message = (await res.json()).message ?? message;
      } catch {
        /* keep default */
      }
      throw new ApiError(res.status, message);
    }
    const disposition = res.headers.get("Content-Disposition") ?? "";
    const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
    const quoted = /filename="([^"]+)"/i.exec(disposition)?.[1];
    try {
      filename = encoded ? decodeURIComponent(encoded) : (quoted ?? filename);
    } catch {
      /* keep the fallback name */
    }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};

export const errorMessage = (err: unknown): string =>
  err instanceof Error ? err.message : "Something went wrong. Please try again.";
