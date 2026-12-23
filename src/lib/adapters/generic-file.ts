import JSZip from "jszip";
import { attachment } from "./attachment";
import type { DocumentAdapter } from "./types";
export const genericFileAdapter: DocumentAdapter = {
  supportedTypes: ["file"],
  async parse(buffer, name) {
    let content = "";
    if (/\.zip$/i.test(name)) {
      const zip = await JSZip.loadAsync(buffer);
      const entries = Object.keys(zip.files);
      if (entries.length > 6000) throw new Error("Too many ZIP entries");
      content = entries.join("\n");
    } else if (!buffer.includes(0)) {
      try {
        content = new TextDecoder("utf8", { fatal: true }).decode(buffer);
      } catch {
        /* Binary attachment */
      }
    }
    return attachment("file", name, buffer, [{ heading: name, content }]);
  },
};
