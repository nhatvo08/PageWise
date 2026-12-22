import type { SettingsCategoryId, SettingDefinition } from "@/core";

type Labels = { labelVi: string; labelEn: string; descVi: string; descEn: string };
export type Field = Labels & { tier?: SettingDefinition["tier"]; keywords?: string } & (
  | { valueType: "boolean"; defaultValue: boolean }
  | { valueType: "number"; defaultValue: number; min: number; max: number }
  | { valueType: "string"; defaultValue: string; max: number }
  | { valueType: "enum"; defaultValue: string; enumOptions: NonNullable<SettingDefinition["enumOptions"]> }
);

export function labels(labelVi: string, labelEn: string, descVi: string, descEn: string) {
  return { labelVi, labelEn, descVi, descEn };
}

export function choices<const T extends string>(...options: [T, string, string][]) {
  return options.map(([value, labelVi, labelEn]) => ({ value, labelVi, labelEn }));
}

export function section<const T extends Record<string, Field>>(
  id: string, category: SettingsCategoryId, order: number, text: Labels, fields: T,
) {
  return { id, category, order, ...text, fields };
}

export function featureShortcut(name: string) {
  return {
    ...labels("Ghim " + name, "Pin " + name,
      "Hiển thị mục này trong Truy cập nhanh của Cài đặt.",
      "Show this section in Settings quick access."),
    valueType: "boolean", defaultValue: false,
  } as const;
}
