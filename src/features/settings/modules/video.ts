import { section, labels, choices } from "../feature-fields";

export const video = section("video", "knowledge", 46,
  labels("Học qua video", "Video study", "Đặt cách phát và theo dõi lời thoại cho mỗi bài mới.", "Playback and transcript defaults for each new lesson."), {
  videoMode: {
    ...labels("Khi hết một đoạn", "At the end of a segment", "Tạm dừng để ghi chép hoặc lặp đoạn để luyện nghe.", "Pause for notes or repeat for listening practice."),
    valueType: "enum", defaultValue: "continuous",
    enumOptions: choices(["continuous", "Phát liên tục", "Continue"], ["pause", "Tạm dừng", "Pause"], ["repeat", "Lặp lại", "Repeat"]),
  },
  videoFollow: {
    ...labels("Cuộn theo lời thoại", "Follow transcript", "Tự chuyển đến đoạn đang phát.", "Scroll to the current segment during playback."),
    valueType: "boolean", defaultValue: true,
  },
});
