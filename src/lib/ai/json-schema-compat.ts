import { z } from "zod";

/**
 * OpenAI's JSON Schema validator does not support `propertyNames`, which Zod v4
 * emits for every `z.record(...)` (even plain `z.record(z.string(), ...)`).
 * `z.object({}).catchall(valueSchema)` compiles to `{ type: "object",
 * properties: {}, additionalProperties: <valueSchema> }` with no `propertyNames`,
 * while preserving the `Record<string, T>` runtime/TypeScript contract.
 */
export function openAiSafeRecord<T extends z.ZodType>(
  valueSchema: T,
  keyPattern?: RegExp,
  invalidKeyMessage = "Invalid object key"
) {
  const base = z.object({}).catchall(valueSchema);
  if (!keyPattern) return base;
  return base.superRefine((record, ctx) => {
    for (const key of Object.keys(record)) {
      if (!keyPattern.test(key)) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: invalidKeyMessage,
        });
      }
    }
  });
}

/**
 * Replacement for `z.json()` in AI tool input schemas.
 * Zod v4's `z.json()` emits `propertyNames` on its object branch and a
 * self-referential `$ref: "#"` that OpenAI Responses API warns on or rejects.
 */
export const openAiSafeJsonValue = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
  z.array(z.unknown()),
  z.looseObject({}),
]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringPropertyNamesSchema(value: unknown): boolean {
  if (!isPlainRecord(value)) return false;
  return value.type === undefined || value.type === "string";
}

function sanitizeJsonSchemaNode(
  node: unknown,
  seen: WeakSet<object>
): unknown {
  if (!isPlainRecord(node)) return node;
  if (seen.has(node)) return node;
  seen.add(node);

  const out: Record<string, unknown> = { ...node };
  if ("propertyNames" in out && isStringPropertyNamesSchema(out.propertyNames)) {
    delete out.propertyNames;
  }

  for (const mapKey of [
    "properties",
    "patternProperties",
    "definitions",
    "$defs",
    "dependencies",
  ] as const) {
    const mapVal = out[mapKey];
    if (isPlainRecord(mapVal)) {
      const nextMap: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(mapVal)) {
        nextMap[k] = Array.isArray(v) ? v : sanitizeJsonSchemaNode(v, seen);
      }
      out[mapKey] = nextMap;
    }
  }

  for (const childKey of [
    "additionalProperties",
    "additionalItems",
    "contains",
    "not",
    "if",
    "then",
    "else",
  ] as const) {
    if (isPlainRecord(out[childKey])) {
      out[childKey] = sanitizeJsonSchemaNode(out[childKey], seen);
    }
  }

  if (out.items !== undefined) {
    out.items = Array.isArray(out.items)
      ? out.items.map((item) => sanitizeJsonSchemaNode(item, seen))
      : sanitizeJsonSchemaNode(out.items, seen);
  }

  for (const listKey of ["allOf", "anyOf", "oneOf"] as const) {
    if (Array.isArray(out[listKey])) {
      out[listKey] = (out[listKey] as unknown[]).map((item) =>
        sanitizeJsonSchemaNode(item, seen)
      );
    }
  }

  return out;
}

/**
 * Strips string-typed `propertyNames` constraints from external JSON Schemas
 * (e.g., third-party MCP tool definitions) before registering them with the AI
 * SDK so OpenAI Responses API does not emit compatibility warnings.
 */
export function sanitizeExternalJsonSchema(
  schema: Record<string, unknown>
): Record<string, unknown> {
  return sanitizeJsonSchemaNode(schema, new WeakSet()) as Record<
    string,
    unknown
  >;
}
