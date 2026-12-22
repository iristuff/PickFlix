import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { z } from "zod";
import type { ApiErrorBody, ApiErrorCode } from "@pickflix/shared";

const STATUS: Record<ApiErrorCode, ContentfulStatusCode> = {
  bad_request: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  gone: 410,
  rate_limited: 429,
  upstream: 502,
  internal: 500,
};

export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
  get status() {
    return STATUS[this.code];
  }
}

export const badRequest = (msg: string, fields?: Record<string, string>) => new ApiError("bad_request", msg, fields);
export const forbidden = (msg: string) => new ApiError("forbidden", msg);
export const notFound = (msg: string) => new ApiError("not_found", msg);
export const conflict = (msg: string) => new ApiError("conflict", msg);
export const gone = (msg: string) => new ApiError("gone", msg);

export function errorResponse(c: Context, err: unknown) {
  if (err instanceof ApiError) {
    const body: ApiErrorBody = { error: { code: err.code, message: err.message, ...(err.fields && { fields: err.fields }) } };
    return c.json(body, err.status);
  }
  console.error(err);
  const body: ApiErrorBody = { error: { code: "internal", message: "Something went wrong on our end. Try again." } };
  return c.json(body, 500);
}

function zodToApiError(error: z.ZodError): ApiError {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    fields[key] ??= issue.message;
  }
  const first = error.issues[0];
  return badRequest(first?.message ?? "Invalid request", fields);
}

export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw zodToApiError(result.error);
  return result.data;
}

export async function body<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  let json: unknown = {};
  const text = await c.req.text();
  // Only JSON bodies: blocks "simple" cross-site form posts outright.
  if (text && !(c.req.header("content-type") ?? "").includes("application/json")) {
    throw badRequest("Send JSON with Content-Type: application/json");
  }
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      throw badRequest("Request body must be JSON");
    }
  }
  return parse(schema, json);
}

export function query<T extends z.ZodType>(c: Context, schema: T): z.infer<T> {
  return parse(schema, c.req.query());
}
