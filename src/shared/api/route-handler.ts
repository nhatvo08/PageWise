import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getAiFailure } from "@/lib/ai/provider-error";

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function formatErrorResponse(err: unknown, locale: "vi" | "en" = "en"): NextResponse {
  if (err instanceof ApiError) {
    return NextResponse.json(
      err.code ? { error: err.message, code: err.code } : { error: err.message },
      { status: err.status }
    );
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    const message = firstIssue
      ? `${firstIssue.path.join(".") || "input"}: ${firstIssue.message}`
      : "Invalid request payload";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (err instanceof SyntaxError) {
    console.warn("[PageWise API] SyntaxError:", err.message);
    return NextResponse.json(
      { error: "Invalid JSON request body" },
      { status: 400 }
    );
  }

  const ai = getAiFailure(err, locale);
  if (ai) {
    return NextResponse.json({ error: ai.message }, { status: ai.status });
  }

  // Never leak filesystem paths, SQLite errors, or upstream provider details to
  // clients. Log the real error server-side and return a generic message.
  console.error("[PageWise API] Unhandled error:", err);
  return NextResponse.json(
    { error: "Internal server error" },
    { status: 500 }
  );
}

export function withApiHandler<TArgs extends unknown[]>(
  handler: (...args: TArgs) => Promise<Response> | Response
) {
  return async (...args: TArgs): Promise<Response> => {
    try {
      const response = await handler(...args);
      response.headers.set("Cache-Control", "private, no-store, no-transform");
      return response;
    } catch (err) {
      const language = args[0] instanceof Request ? args[0].headers.get("accept-language") : null;
      const response = formatErrorResponse(err, /^vi\b/i.test(language ?? "") ? "vi" : "en");
      response.headers.set("Cache-Control", "private, no-store, no-transform");
      return response;
    }
  };
}
