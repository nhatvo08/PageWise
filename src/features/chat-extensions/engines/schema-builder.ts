import { z } from "zod";
import { openAiSafeJsonValue } from "@/lib/ai/json-schema-compat";
import { field, type InputSchema } from "../schemas";

function validator(f: z.infer<typeof field>, depth: number): z.ZodType {
  if (depth > 10) throw new Error("Schema too deep");
  let schema: z.ZodType;
  switch (f.type) {
    case "array": schema = z.array(f.items ? validator(field.parse(f.items), depth + 1) : openAiSafeJsonValue); break;
    case "boolean": schema = z.boolean(); break;
    case "null": schema = z.null(); break;
    case "object": schema = objectSchema(f, depth + 1); break;
    case "integer":
    case "number": {
      let n: z.ZodNumber = f.type === "integer" ? z.number().int() : z.number();
      if (f.minimum !== undefined) n = n.min(f.minimum);
      if (f.maximum !== undefined) n = n.max(f.maximum);
      schema = n;
      break;
    }
    default: schema = z.string().min(f.minLength ?? 0).max(f.maxLength ?? 64000);
  }
  if (f.enum) {
    const choices = f.enum.map(value => schema.parse(value));
    if (choices.every((v): v is string => typeof v === "string")) schema = z.enum(choices);
    else schema = schema.refine(value => choices.some(v => JSON.stringify(v) === JSON.stringify(value)), "Invalid choice");
  }
  if (f.description) schema = schema.describe(f.description);
  return schema;
}

function objectSchema(s: Pick<z.infer<typeof field>, "properties" | "required" | "additionalProperties">, depth: number) {
  if (s.required?.some(key => !Object.hasOwn(s.properties ?? {},key))) throw new Error("Unknown required field");
  const shape: Record<string, z.ZodType> = {};
  for (const [key, data] of Object.entries(s.properties ?? {})) {
    const f = field.parse(data);
    let item = validator(f, depth);
    if (f.default !== undefined) item = item.default(item.parse(f.default));
    else if (!s.required?.includes(key)) item = item.optional();
    shape[key] = item;
  }
  return s.additionalProperties ? z.looseObject(shape) : z.strictObject(shape);
}

export function buildInputSchema(schema: InputSchema) {
  return objectSchema(schema, 0);
}
