import type { SettingDefinition, SettingsSectionDescriptor } from "@/core";
import { section, labels, choices, type Field } from "./feature-fields";
import * as modules from "./modules";

const workspace = section("workspace", "appearance", 59,
  labels("Trang chủ & điều hướng", "Home & navigation", "Biểu đồ học tập và lối tắt khi làm việc.", "Study activity and workspace shortcuts."), {
  activityPeriod: {
    ...labels("Lịch sử học tập", "Study activity", "Khoảng thời gian khi mở trang chủ.", "Initial time range on the dashboard."),
    valueType: "enum", defaultValue: "7d",
    enumOptions: choices(["7d", "7 ngày", "7 days"], ["14d", "14 ngày", "14 days"], ["heatmap", "Bản đồ nhiệt", "Heatmap"]),
  },
  showQuickChat: {
    ...labels("Nút chat nổi", "Floating chat button", "Vẫn có thể mở chat nhanh bằng phím tắt khi ẩn nút.", "The quick chat shortcut works even when the button is hidden."),
    valueType: "boolean", defaultValue: true,
  },
  quickChatSide: {
    ...labels("Vị trí nút chat", "Chat button position", "Chọn góc dưới màn hình để tránh che nội dung.", "Choose a bottom corner to keep content visible."),
    valueType: "enum", defaultValue: "right", tier: "advanced",
    enumOptions: choices(["left", "Trái", "Left"], ["right", "Phải", "Right"]),
  },
});

const library = section("library", "knowledge", 45,
  labels("Thư viện & nhập tài liệu", "Library & imports", "Sắp xếp tài liệu và chọn cách xử lý sau khi nhập.", "Organize documents and choose what happens after import."), {
  librarySort: {
    ...labels("Sắp xếp thư viện", "Library sort order", "Áp dụng cả khi lọc và tìm kiếm.", "Also applies to filtered and searched documents."),
    valueType: "enum", defaultValue: "recent",
    enumOptions: choices(["recent", "Mở gần đây", "Recently opened"], ["new", "Mới thêm", "Newest"], ["title", "Tên A–Z", "Title A–Z"], ["progress", "Tiến độ cao nhất", "Most progress"]),
  },
  libraryOpenAfterImport: {
    ...labels("Mở tài liệu sau khi nhập", "Open after import", "Áp dụng khi thêm một tệp, liên kết hoặc video.", "For a single file, link or video."),
    valueType: "boolean", defaultValue: true,
  },
  libraryFolder: {
    ...labels("Thư mục nhập mặc định", "Default import folder", "Để trống nếu không muốn phân thư mục. Có thể đổi ở mỗi lần nhập.", "Leave empty for no folder. Override it on each import."),
    valueType: "string", defaultValue: "", max: 60, tier: "advanced",
  },
});

const notes = section("notes", "knowledge", 47,
  labels("Không gian ghi chú", "Notes workspace", "Bố cục khi mở kho ghi chú.", "Initial layout of the notes vault."), {
  vaultSidebar: {
    ...labels("Thanh bên ghi chú", "Notes sidebar", "Chọn nội dung hiển thị đầu tiên.", "Choose which panel opens first."),
    valueType: "enum", defaultValue: "files",
    enumOptions: choices(["files", "Tệp", "Files"], ["tags", "Thẻ", "Tags"], ["search", "Tìm kiếm", "Search"], ["highlights", "Đánh dấu", "Highlights"]),
  },
  vaultInspector: {
    ...labels("Mở bảng thông tin", "Open inspector", "Hiện thông tin và liên kết của ghi chú ngay khi vào kho.", "Show details and links when entering the vault."),
    valueType: "boolean", defaultValue: true,
  },
});

const practice = section("practice", "learning", 43,
  labels("Tạo bài luyện tập", "Practice generation", "Giá trị ban đầu khi tạo thẻ, câu hỏi và đề thi.", "Defaults for flashcards, quizzes and course exams."), {
  flashcardCount: {
    ...labels("Số thẻ mỗi lần tạo", "Flashcards per batch", "Số thẻ đề xuất trong bản nháp AI.", "Number of AI flashcards to draft."),
    valueType: "number", min: 1, max: 12, defaultValue: 5,
  },
  flashcardStyle: {
    ...labels("Kiểu thẻ AI", "AI flashcard style", "Kết hợp hỏi đáp và điền khuyết hoặc tập trung một kiểu.", "Mix question and cloze cards or focus on one style."),
    valueType: "enum", defaultValue: "mixed",
    enumOptions: choices(["mixed", "Kết hợp", "Mixed"], ["qa", "Hỏi đáp", "Q&A"], ["cloze", "Điền khuyết", "Cloze"]),
  },
  questionType: {
    ...labels("Dạng câu hỏi", "Question type", "Áp dụng cho quiz trong tài liệu và đề thi khóa học.", "For document quizzes and course exams."),
    valueType: "enum", defaultValue: "mixed",
    enumOptions: choices(["mixed", "Kết hợp", "Mixed"], ["mcq", "Trắc nghiệm", "Multiple choice"], ["open", "Tự luận", "Open ended"]),
  },
  examWeakSpots: {
    ...labels("Ưu tiên điểm yếu", "Focus on weak spots", "Tập trung vào phần cần cải thiện khi tạo đề thi khóa học.", "Target areas for improvement in course exams."),
    valueType: "boolean", defaultValue: true, tier: "advanced",
  },
});

const extensions = Object.values(modules) as (typeof modules)[keyof typeof modules][];
export const featureSections = [workspace, library, notes, practice, ...extensions] as const;


type ValuesFor<F> = {
  -readonly [K in keyof F]: F[K] extends { valueType: "boolean" } ? boolean
    : F[K] extends { valueType: "number" } ? number
    : F[K] extends { enumOptions: readonly { value: infer V }[] } ? V : string;
};
type Intersect<T> = (T extends unknown ? (x: T) => void : never) extends (x: infer R) => void ? R : never;
type Fields = Intersect<typeof featureSections[number]["fields"]>;
export type FeatureValues = ValuesFor<Fields>;

export const featureDefinitions: SettingDefinition[] = featureSections.flatMap(section =>
  Object.entries<Field>(section.fields).map(([id, field]): SettingDefinition => ({
    id, category: section.category, section: section.id, scopes: ["global"], tier: "basic", ...field,
  }))
);

export const featureDescriptors: SettingsSectionDescriptor[] = featureSections.map(
  ({ id, category, order, labelVi, labelEn, descVi, descEn }) =>
    ({ id, category, order, labelVi, labelEn, descVi, descEn })
);
