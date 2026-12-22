import { z } from "zod";
import type { SettingDefinition } from "@/core";
import { featureDefinitions, type FeatureValues } from "./feature-catalog";

function validator(field: SettingDefinition) {
  switch (field.valueType) {
    case "boolean": return z.union([z.boolean(), z.enum(["true", "false"])]).transform(v => v === true || v === "true");
    case "number": return z.union([z.number(), z.string().trim().min(1)]).pipe(
      z.coerce.number<string | number>().int().min(field.min!).max(field.max!)
    );
    case "enum": return z.string().refine(v => field.enumOptions?.some(o => o.value === v));
    case "string": return z.string().max(field.max!);
    default: throw new Error("Unsupported field " + field.id);
  }
}

export const featureSchemas = Object.fromEntries(featureDefinitions.map(field =>
  [field.id, validator(field)]
));

export function parseFeatureValues(raw: Record<string, string>): FeatureValues {
  return Object.fromEntries(featureDefinitions.map(field => {
    const result = featureSchemas[field.id].safeParse(raw[field.id]);
    return [field.id, result.success ? result.data : field.defaultValue];
  })) as FeatureValues;
}
