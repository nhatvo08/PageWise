import { describe, expect, it } from "vitest";
import { libraryType } from "@/features/library";

describe("Library video filter", () => {
  it("separates YouTube lessons from ordinary Markdown", () => {
    for (const sourceUrl of ["https://youtu.be/abc12345678", "https://www.youtube.com/watch?v=abc12345678"]) {
      expect(libraryType({ fileType: "md", sourceUrl, tags: ["youtube", "transcript"] })).toBe("video");
    }
    for (const sourceUrl of [null, "https://example.com", "https://youtube.com/playlist?list=abc"]) {
      expect(libraryType({ fileType: "md", sourceUrl, tags: ["youtube"] })).toBe("md");
    }
    expect(libraryType({ fileType: "md", sourceUrl: "https://youtu.be/abc12345678", tags: [] })).toBe("md");
    expect(libraryType({ fileType: "pdf", sourceUrl: null, tags: [] })).toBe("pdf");
  });
});
