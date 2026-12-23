import { attachment } from "./attachment";
import type { DocumentAdapter } from "./types";
export const localMediaAdapter: DocumentAdapter = {
  supportedTypes: ["audio", "video"],
  async parse(buffer, name) {
    const type = /\.(mp4|webm|mov|mkv)$/i.test(name) ? "video" : "audio";
    return {
      ...attachment(type, name, buffer, [{ heading: name, content: "" }], { transcriptStatus: "needed" }),
      ocrStatus: "needed",
    };
  },
};
