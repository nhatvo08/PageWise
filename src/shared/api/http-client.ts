export class ApiClientError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

export interface ApiFetchOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
}

export async function apiFetch<T>(
  url: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const { body, headers, ...rest } = options;
  const initHeaders = new Headers(headers);
  let serializedBody: BodyInit | undefined;

  if (body instanceof FormData || typeof body === "string") {
    serializedBody = body;
  } else if (body !== undefined) {
    if (body && typeof body === "object" && "locale" in body &&
        (body.locale === "vi" || body.locale === "en") && !initHeaders.has("Accept-Language")) {
      initHeaders.set("Accept-Language", body.locale);
    }
    if (!initHeaders.has("Content-Type")) {
      initHeaders.set("Content-Type", "application/json");
    }
    serializedBody = JSON.stringify(body);
  } else if (
    rest.method &&
    ["POST", "PUT", "PATCH"].includes(rest.method.toUpperCase()) &&
    !initHeaders.has("Content-Type")
  ) {
    initHeaders.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    ...rest,
    headers: initHeaders,
    body: serializedBody,
  });

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const errObj =
      data && typeof data === "object"
        ? (data as { error?: string; code?: string })
        : {};
    throw new ApiClientError(
      res.status,
      errObj.error || `Request failed (${res.status})`,
      errObj.code
    );
  }

  return data as T;
}
