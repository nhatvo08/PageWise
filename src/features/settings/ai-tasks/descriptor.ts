import type { AiTaskParamDescriptor } from "@/core";

export const strict: AiTaskParamDescriptor = {
  key: "strictSchemaMode",
  labelVi: "Bắt buộc đầu ra theo schema",
  labelEn: "Require native schema",
  descVi: "Bắt buộc đầu ra theo schema",
  descEn: "Require native schema",
  type: "boolean",
  tier: "expert",
  defaultValue: false,
};
