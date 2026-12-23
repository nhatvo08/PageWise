import { imageSize } from "image-size";
import { attachment } from "./attachment";
import type { DocumentAdapter } from "./types";
export const imageAdapter: DocumentAdapter = {
  supportedTypes: ["image"],
  async parse(buffer, name) {
    let dimensions;
    try {
      dimensions = imageSize(buffer);
    } catch {
      throw new Error("Invalid image");
    }
    return {
      ...attachment("image", name, buffer, [{ heading: name, content: "" }], { width: dimensions.width, height: dimensions.height }),
      ocrStatus: "needed",
    };
  },
};
