export type HttpClientOptions = {
  baseUrl?: string;
};

export type ApiErrorBody = {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
};

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(args: {
    status: number;
    message: string;
    code?: string;
    details?: unknown;
  }) {
    super(args.message);
    this.name = "ApiError";
    this.status = args.status;
    this.code = args.code;
    this.details = args.details;
  }
}

function buildQuery(query?: Record<string, unknown>) {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null) continue;
    params.set(k, String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : "";
}

export class HttpClient {
  private baseUrl: string;

  constructor(options: HttpClientOptions = {}) {
    this.baseUrl =
      options.baseUrl ?? import.meta.env.VITE_API_BASE_URL ?? "/api";
  }

  async request<T>(args: {
    method: "GET" | "POST" | "PATCH" | "DELETE";
    path: string;
    query?: Record<string, unknown>;
    body?: unknown;
    expectNoContent?: boolean;
    headers?: Record<string, string>;
  }): Promise<T> {
    const url = `${this.baseUrl}${args.path}${buildQuery(args.query)}`;

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(args.headers ?? {}),
    };

    const res = await fetch(url, {
      method: args.method,
      headers,
      body:
        args.body === undefined ||
        args.method === "GET" ||
        args.method === "DELETE"
          ? undefined
          : JSON.stringify(args.body),
    });

    if (args.expectNoContent && res.status === 204) {
      return undefined as T;
    }

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      try {
        const parsed = JSON.parse(text) as ApiErrorBody;
        throw new ApiError({
          status: res.status,
          code: parsed?.error?.code,
          details: parsed?.error?.details,
          message: parsed?.error?.message ?? res.statusText,
        });
      } catch {
        throw new ApiError({
          status: res.status,
          message: text || res.statusText,
        });
      }
    }

    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  get<T>(path: string, query?: Record<string, unknown>) {
    return this.request<T>({ method: "GET", path, query });
  }

  post<T>(
    path: string,
    body?: unknown,
    opts?: { headers?: Record<string, string> }
  ) {
    return this.request<T>({
      method: "POST",
      path,
      body,
      headers: opts?.headers,
    });
  }

  patch<T>(
    path: string,
    body?: unknown,
    opts?: { headers?: Record<string, string> }
  ) {
    return this.request<T>({
      method: "PATCH",
      path,
      body,
      headers: opts?.headers,
    });
  }

  delete<T>(
    path: string,
    opts?: { expectNoContent?: boolean; headers?: Record<string, string> }
  ) {
    return this.request<T>({
      method: "DELETE",
      path,
      expectNoContent: opts?.expectNoContent ?? true,
      headers: opts?.headers,
    });
  }
}

export const http = new HttpClient();
