import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { getCourseAudioDir, resetDbForTests } from "@/db";
import {
  createCourse,
  deleteCourseStudioItem,
  insertCourseStudioItem,
  resolveCourseAudioFile,
  synthesizeHybridTts,
} from "@/features/courses/server";

describe("Course Notebook Phase 3: Hybrid Audio Overview TTS & Safe File Lifecycle", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-nb-p3-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("falls back cleanly to browser_tts when no Gemini/OpenAI TTS provider is configured", async () => {
    const tts = await synthesizeHybridTts({
      activeProvider: null,
      hosts: { a: "Minh", b: "Linh" },
      turns: [
        { speaker: "A", style: "warm", text: "Chào bạn đến với tập ôn bài hôm nay!" },
        { speaker: "B", style: "curious", text: "Hôm nay chúng ta phân tích chủ đề gì?" },
      ],
    });

    expect(tts.audioEngine).toBe("browser_tts");
    expect(tts.audioFilePath).toBeNull();
    expect(tts.ttsFallbackReason).toBeTruthy();
  });

  it("resolves valid local audio files safely, rejects path traversal, and cleans up file on delete", () => {
    const course = createCourse({
      title: "Audio Test Course",
      description: "",
      color: "#7c3aed",
      documentIds: [],
    });

    const audioDir = getCourseAudioDir();
    const validFile = "aud_test123.wav";
    const fullPath = path.join(audioDir, validFile);
    fs.writeFileSync(fullPath, Buffer.from("RIFF0000WAVE", "ascii"));

    const validItem = insertCourseStudioItem({
      courseId: course.id,
      kind: "audio",
      title: "Episode 1",
      contentMarkdown: "**Minh**: Hello",
      audioFilePath: validFile,
      audioMimeType: "audio/wav",
    });

    const resolved = resolveCourseAudioFile(course.id, validItem.id);
    expect(resolved.fileName).toBe(validFile);
    expect(resolved.mimeType).toBe("audio/wav");
    expect(resolved.size).toBeGreaterThan(0);

    // Path traversal attempt must be rejected
    const badItem = insertCourseStudioItem({
      courseId: course.id,
      kind: "audio",
      title: "Traversal Attempt",
      contentMarkdown: "",
      audioFilePath: "../pagewise.db",
      audioMimeType: "audio/wav",
    });
    expect(() => resolveCourseAudioFile(course.id, badItem.id)).toThrow();

    // Deleting the studio item cleans up its audio file on disk
    deleteCourseStudioItem(course.id, validItem.id);
    expect(fs.existsSync(fullPath)).toBe(false);
  });
});
