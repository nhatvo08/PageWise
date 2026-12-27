# PageWise · Kế hoạch Phát triển Toàn diện theo Triết lý Học tập Có chủ đích (Learning-First Master Roadmap)

> **Trạng thái:** Đã triển khai & kiểm định hoàn tất toàn bộ **Phase 0 – Phase 6** (v1.0)  
> **Ngày hoàn tất:** 26/12/2026  
> **Tài liệu nền liên quan:** [Rà soát trải nghiệm học tập](pagewise-learning-ux-review.vi.md) · [Kiến trúc hệ thống](ARCHITECTURE.md) · [Hệ thống Eval](EVAL_SYSTEM.md) · [Quy ước AGENTS.md](../AGENTS.md)

---

## 1. Tóm tắt điều hành & 6 Quyết định kiến trúc đã chốt

PageWise hiện đã sở hữu một hệ sinh thái kỹ thuật rất dày (Reader đa định dạng, Vault ghi chú + Canvas/Draw.io, Course NotebookLM Studio + Audio/Slides, Office Artifacts, Standalone Chat, Quiz, Flashcards FSRS, Feynman, Coach). Tuy nhiên, sản phẩm đang mắc hội chứng **"rổ tính năng"**: tối ưu cho *tốc độ tiêu thụ nội dung* (hàng hóa có chi phí biên → 0 sau kỷ nguyên LLM) thay vì *tính nhân quả học tập* (**causal efficacy**):

$$V_{\text{core}} \;=\; \frac{\Delta C_{\text{retrievable, transferable}}}{t \cdot L_{\text{cog}}} \;\times\; \kappa$$

Để chuyển hóa PageWise từ công cụ đọc/tra cứu đa năng thành **cỗ máy hình thành năng lực có bằng chứng**, 6 quyết định nền tảng sau đã được thống nhất và làm xương sống cho toàn bộ lộ trình:

| # | Trục quyết định | Phương án đã chốt | Hệ quả kiến trúc trực tiếp |
| --- | --- | --- | --- |
| **D1** | **Định vị & Chân trời học** | **Hai chế độ ngang hàng ngay từ onboarding**: `Học sâu dài hạn` (Định vị C) và `Ôn thi cấp tốc` (Định vị A+B), cấu hình theo từng Môn học / Tài liệu | Mỗi Course/Document mang `learningMode` riêng, điều phối chính sách FSRS, ngưỡng chứng thực, tỷ lệ bài chuyển giao và mục tiêu Dashboard tách biệt (không làm nhiễu chỉ số 30/90 ngày). |
| **D2** | **Quy hoạch bề mặt sản phẩm** | **Hai không gian làm việc chuyển đổi được**: `Chế độ Học tập có chủ đích` (mặc định, tối giản, khép kín) và `Chế độ Workspace/Tài liệu` (đầy đủ Vault, Canvas, Studio, Chat đa năng) | Triệt tiêu ma sát vận hành ($L_{\text{cog}}$) ở chế độ mặc định mà **không xóa hay làm gãy** bất kỳ URL, khóa `localStorage`, hay hợp đồng API hiện có nào. |
| **D3** | **Mô hình người học (Learner Model)** | **Lazy Concept Graph**: `Concept` là nguyên tử tri thức (DSR, $\kappa$, misconception, tiền đề/dễ nhầm lẫn), trích xuất lũy tiến theo chương/mục đang học (kèm fallback TOC/thủ công khi offline), liên kết xuyên tài liệu trong Môn học | Giải quyết tận gốc N3 (chẩn đoán ngộ nhận & thiếu nền), tách mastery khỏi số trang (`unitIndex`), kiểm soát chặt chi phí token AI khi import tài liệu lớn. |
| **D4** | **Ma sát mong muốn & Giàn giáo AI** | **Retrieval-First with Escape Hatch** + **Fading Scaffold (L4 → L1)**: Mặc định mời dự đoán/diễn giải ngắn trước khi AI giảng; mức hỗ trợ giảm dần theo độ ổn định của Concept; luôn có nút thoát *"Tôi chưa biết — giải thích thẳng"* (ghi nhận là lượt có hỗ trợ, không tính mastery) | Bảo vệ *generation effect* (N1) nhưng không gây ức chế bỏ cuộc (N5); loại bỏ phản giá trị *cognitive offloading*. |
| **D5** | **Hiệu chuẩn ($\kappa$) & Chứng thực** | **Hiệu chuẩn 1 chạm (<1 giây)** trước khi chấm Quiz / Feynman / Transfer + lấy mẫu ~25% thẻ FSRS ôn cũ; **Chứng thực 2 tầng** (truy xuất không gợi ý sau độ trễ + câu hỏi chuyển giao mới); **Dashboard Bắc Đẩu** (hạ cấp streak thành tùy chọn) | Biến $\kappa$ thành hào cạnh tranh thật sự; loại bỏ ảo giác thông thạo (*illusion of fluency*). |
| **D6** | **Phiên học & Chống nợ ôn tập** | **Màn hình Phiên học hợp nhất (`/study`)** theo ngân sách thời gian (10/20/30 phút) với bộ **Triage chống nợ ôn tập**, chuyển thẻ leech sang chẩn đoán sửa ngộ nhận, **interleaving** và hoạt động mượt khi offline/chưa cấu hình AI | Đóng kín vòng lặp học trên 1 màn hình duy nhất; loại bỏ lo âu *review debt* (N2). |

---

## 2. Chẩn đoán khoảng cách hiện tại (Current vs. Core Value)

Đối chiếu mã nguồn hiện tại với 4 điều kiện bắt buộc (**N1–N4**), điều kiện biên (**N5**) và 4 phản giá trị:

| Trụ cột | Hiện trạng trong mã nguồn PageWise | Lỗ hổng cốt lõi cần đóng |
| --- | --- | --- |
| **N1 · Tính sinh tạo (Generativity)** | `src/features/chat/prompts.ts` mặc định `mode: "standard"` (trả lời thẳng). `StudioPane.tsx` và `CourseStudioPane.tsx` ưu tiên tóm tắt, audio, slide, highlight thụ động. | Chưa có cơ chế *giám khảo trước, người giảng sau* mặc định; chưa có trạng thái giàn giáo rút lui (Fading Scaffold) theo năng lực từng khái niệm. |
| **N2 · Tính bảo toàn (Durability)** | `src/features/flashcards/fsrs-policy.ts` đã có FSRS + `dailyNewLimit: 20` / `dailyReviewLimit: 150` + cờ `isLeech`. | Thiếu bộ **Triage theo ngân sách thời gian** khi người học nghỉ nhiều ngày (dễ dồn 150+ thẻ gây bỏ cuộc); thẻ `leech` chỉ được đánh dấu chứ chưa bị chuyển sang luồng sửa ngộ nhận; FSRS chưa đồng bộ với Quiz/Feynman/Transfer ở cấp Concept. |
| **N3 · Tính chẩn đoán (Diagnosticity)** | `src/lib/learning/mastery.ts` tính điểm theo `(documentId, unitIndex)` và chỉ giữ `missedTopics` dạng chuỗi text tối đa 4 mục. | Không mô hình hóa được **Concept**, **Prerequisite (thiếu nền)**, **Confusable pair (dễ nhầm lẫn)** hay **Misconception (lỗi hệ thống lặp lại)** xuyên tài liệu. |
| **N4 · Tính hiệu chuẩn (Calibration $\kappa$)** | `src/db/schema/study.ts` không có trường lưu mức tự tin (JOL). `DashboardKpiGrid.tsx` nhấn mạnh phút học, streak (`Flame`), số thẻ đến hạn. | Không đo được độ lệch giữa *cảm giác biết* và *truy xuất thực*; điểm mastery hiện tại có thể xanh khi người học vừa đọc xong hoặc vừa dùng gợi ý. |
| **N5 · Chi phí nhận thức ($L_{\text{cog}}$)** | `nav-config.ts` đặt 5 mục ngang hàng (`Thư viện`, `Môn học`, `Ghi chú`, `Thẻ nhớ`, `Chat`); `tab-registry.tsx` có 6 tab trong Reader; `DailySessionCard` chỉ trỏ link sang 4 trang rời rạc. | Ma sát vận hành quá cao: người học tự phải quyết định mở tab nào, tạo thẻ từ đâu, sang trang nào để ôn; các công cụ Workspace nặng tranh giành chú ý với vòng lặp học. |

---

## 3. Kiến trúc sản phẩm đích

### 3.1. Bản đồ Vòng lặp Học tập Khép kín (Closed Causal Loop)

```mermaid
flowchart LR
    subgraph Entry["1. Đầu vào có chủ đích"]
        M["Chọn chế độ học:<br/>Học sâu (C) hoặc Ôn thi (A+B)"]
        E["Đọc / Mã hóa tích cực<br/>(Lazy Concept Extraction)"]
    end

    subgraph Loop["2. Vòng lặp Phiên học hợp nhất (/study)"]
        T["Triage chống nợ ôn tập<br/>(Ngân sách 10/20/30p + Vùng quên vàng)"]
        R["Truy xuất không gợi ý<br/>+ 1 chạm Hiệu chuẩn κ"]
        D["Chẩn đoán Misconception<br/>& Lỗ hổng tiền đề (N3)"]
        S["Giàn giáo AI rút lui L4→L1<br/>(Có nút thoát ghi nhận hỗ trợ)"]
        X["Bài tập Chuyển giao mới<br/>(Transfer / Feynman / Edge-case)"]
    end

    subgraph Proof["3. Mô hình người học & Bằng chứng"]
        LM["Lazy Concept Graph<br/>(DSR + κ + Misconceptions)"]
        NS["Dashboard Bắc Đẩu<br/>(Khái niệm bền/giờ · Giữ 30d · κ)"]
    end

    M --> E --> LM
    LM --> T --> R
    R -->|"Đúng không gợi ý"| X
    R -->|"Sai / Lệch κ / Leech"| D --> S --> R
    X -->|"Đạt sau độ trễ"| LM
    X -->|"Chưa chuyển giao được"| D
    LM --> NS
```

### 3.2. Kiến trúc 2 Không gian làm việc (Switchable Workspace Modes)

Lưu trạng thái trong `AppProvider` (`src/components/providers/AppProvider.tsx`) với khóa mới `pw_workspace_mode` (`"study" | "workspace"`, mặc định `"study"`) và đồng bộ `app_settings` (giữ nguyên toàn bộ khóa cũ `pw_theme`, `pw_locale`, `pw_typography`, `pw_split_layout_v1`).

| Khía cạnh | Chế độ Học tập có chủ đích (`study` — Mặc định) | Chế độ Workspace / Tài liệu (`workspace`) |
| --- | --- | --- |
| **Thanh điều hướng chính (`TopNav`)** | Tối đa 4 đích gọn nhẹ: **Hôm nay (`/`)**, **Phiên học (`/study`)**, **Môn học & Tài liệu (`/courses`, `/library`)**, **Bản đồ Năng lực (`/mastery`)** + nút chuyển nhanh sang Workspace | Toàn bộ điều hướng mở rộng: Thư viện, Môn học, Ghi chú Vault + Canvas, Thẻ nhớ quản trị, Chat đa năng, Cài đặt |
| **Reader (`StudioPane`)** | Tối đa 3 tab hành động học: **Gia sư (Retrieval-First)**, **Kiểm tra & Feynman**, **Khái niệm & Lỗ hổng** (ẩn Mindmap/Summary thụ động vào menu phụ; Highlight luôn kèm nút *"Biến thành câu truy xuất"* thay vì chỉ tô màu) | Đầy đủ 6 tab cũ (`Chat`, `Notes`, `Flashcards`, `Quiz`, `Mindmap`, `Coach`) + tóm tắt, export |
| **Course Workspace** | Tập trung vào **Bản đồ Khái niệm Môn học**, **Phiên học theo Môn**, **Đề thi chẩn đoán / Chuyển giao**, **Lộ trình theo ngày thi** | Đầy đủ NotebookLM Studio (Audio Overview, Narrated Slides, Office/Graphic Artifacts, Source Guide) |
| **Tương thích URL** | Mọi đường dẫn sâu (`/notes`, `/chat`, `/flashcards/review`, `/courses/[id]`, `/reader/[id]`) **đều giữ nguyên hoạt động**; nếu mở trực tiếp một route thuần Workspace khi đang ở `study`, hiển thị banner nhỏ cho phép quay lại Phiên học 1 chạm. | Giữ nguyên 100% hành vi cũ. |

### 3.3. Ma trận 2 Chế độ học tập ngang hàng (`learningMode`)

Người dùng chọn chế độ mặc định ngay tại **Onboarding** (màn hình chọn 1 bước cho người dùng mới) và có thể chỉnh riêng trên từng **Course** hoặc **Document**:

| Tham số vận hành | `deep_mastery` (Học sâu dài hạn — Định vị C) | `exam_cram` (Ôn thi cấp tốc — Định vị A+B) |
| --- | --- | --- |
| **Mục tiêu lõi** | Độ bền truy xuất 30–90 ngày + năng lực chuyển giao sang tình huống mới | Phủ lỗ hổng nhanh trước `examDate`, tối đa hóa điểm bài thi thực chiến |
| **FSRS Target Retention ($R^*$)** | `0.88 – 0.90` (tối ưu số khái niệm bền trên mỗi giờ đầu tư) | `0.93 – 0.95` (dày hơn khi sát ngày thi, nén lịch trước `examDate`) |
| **Điều kiện đạt Chứng thực** | **Verified Durable Mastery**: Truy xuất không gợi ý sau độ trễ **$\ge 7$ ngày** + vượt qua **$\ge 1$ câu chuyển giao mới** + không còn active misconception | **Exam Ready (`cram_ready`)**: Truy xuất không gợi ý sau độ trễ **24–72 giờ** + vượt qua câu vận dụng dạng đề thi. *(Tách bạch hoàn toàn với chỉ số Durable Mastery 30/90d)* |
| **Tỷ trọng Phiên học (`/study`)** | 35% Truy xuất đến hạn · 30% Sửa misconception / Feynman · 25% Câu chuyển giao mới · 10% Mã hóa khái niệm mới | 40% Vá lỗ hổng & câu sai trọng tâm · 35% Truy xuất tốc độ / trộn đề · 25% Bài tập tổng hợp áp lực thời gian |
| **Xử lý khi qua ngày thi** | Không áp dụng | Hỏi 1 chạm sau `examDate`: *"Chuyển các khái niệm cốt lõi sang Học sâu dài hạn hay Lưu trữ môn học?"* |

---

## 4. Thiết kế Mô hình Người học — Lazy Concept Graph (Schema & API)

### 4.1. Nguyên tắc an toàn Database

Tuân thủ tuyệt đối `AGENTS.md`:
- Không sửa tay `CREATE TABLE` trong `src/db/index.ts`.
- Khai báo bảng mới trong `src/db/schema/concepts.ts` và export tại `src/db/schema/index.ts`.
- Sinh migration bằng `npm run db:generate` để mọi cột mới đều có `DEFAULT` an toàn cho database hiện có (`data/pagewise.db`).

### 4.2. Thiết kế Schema mới (`src/db/schema/concepts.ts`)

```ts
// 1. concepts — Nguyên tử tri thức trong Learner Model
concepts {
  id: text PK,
  documentId: text FK -> documents.id (cascade),
  courseId: text nullable FK -> courses.id (set null),
  canonicalConceptId: text nullable, // Liên kết cùng khái niệm xuyên nhiều tài liệu trong 1 Môn học
  slug: text notNull,
  title: text notNull,
  shortDefinition: text default "" notNull,
  unitIndex: integer notNull,        // Mục nguồn chính trong tài liệu
  unitLabel: text default "" notNull,
  sourceQuote: text default "" notNull, // Trích đoạn xác minh nguồn gốc
  extractionSource: text default "lazy_ai" notNull, // lazy_ai | toc_fallback | manual | highlight
  importanceWeight: real default 1.0 notNull,       // Trọng số (tăng nếu gắn với đề thi/mục lõi)

  // Trạng thái DSR cấp Khái niệm (tổng hợp từ Flashcards + Quiz + Feynman + Transfer)
  stabilityDays: real default 0 notNull,
  difficulty: real default 5.0 notNull,
  retrievabilityCache: real default 0 notNull,
  nextReviewAt: integer nullable,
  lastUnassistedAt: integer nullable,

  // Trạng thái Năng lực & Giàn giáo
  masteryTier: text default "unseen" notNull, // unseen | fragile | practicing | cram_ready | verified
  scaffoldLevel: integer default 4 notNull,   // 4 (Giải thích) -> 3 (Gợi ý) -> 2 (Socratic) -> 1 (Tự truy xuất)
  unassistedStreak: integer default 0 notNull,
  transferPassedCount: integer default 0 notNull,
  verifiedAt: integer nullable,

  // Trạng thái Hiệu chuẩn (Calibration κ)
  calibrationSamples: integer default 0 notNull,
  brierScoreEma: real nullable,       // EMA của (confidence - outcome)^2
  overconfidenceBias: real default 0 notNull, // Dương = ảo giác thông thạo, Âm = thiếu tự tin

  createdAt: integer notNull,
  updatedAt: integer notNull,
}

// 2. concept_edges — Đồ thị tiền đề & cặp khái niệm dễ nhầm lẫn
concept_edges {
  id: text PK,
  sourceConceptId: text FK -> concepts.id (cascade),
  targetConceptId: text FK -> concepts.id (cascade),
  relationType: text notNull, // prerequisite | confusable | part_of | transfers_to
  weight: real default 1.0 notNull,
  rationale: text default "" notNull,
  createdAt: integer notNull,
}

// 3. misconceptions — Nhật ký ngộ nhận hệ thống (N3)
misconceptions {
  id: text PK,
  conceptId: text FK -> concepts.id (cascade),
  documentId: text FK -> documents.id (cascade),
  patternSummary: text notNull,       // Mô tả ngắn lỗi tư duy (vd: "Nhầm LIFO với FIFO khi undo")
  learnerBelief: text default "" notNull,
  correctModel: text default "" notNull,
  sourceType: text notNull,           // quiz | feynman | chat | leech_card | transfer
  sourceRefId: text nullable,
  severity: text default "medium" notNull, // low | medium | high
  status: text default "active" notNull,   // active | probing | resolved
  occurrences: integer default 1 notNull,
  lastSeenAt: integer notNull,
  resolvedAt: integer nullable,
  createdAt: integer notNull,
}

// 4. learning_evidence_events — Sổ cái bằng chứng học tập (Append-only)
learning_evidence_events {
  id: text PK,
  conceptId: text nullable FK -> concepts.id (set null),
  documentId: text FK -> documents.id (cascade),
  courseId: text nullable FK -> courses.id (set null),
  sessionId: text nullable FK -> study_sessions.id (set null),
  eventType: text notNull, // flashcard_review | quiz_item | feynman | transfer_probe | micro_retrieval | escape_hatch | diagnostic_repair
  assisted: integer default 0 notNull,      // 1 nếu dùng gợi ý / nút thoát giải thích thẳng (KHÔNG tính mastery)
  confidenceLevel: integer nullable,        // 1 (Thấp=0.25) | 2 (Vừa=0.60) | 3 (Chắc chắn=0.92)
  outcomeScore: real nullable,              // 0.0 -> 1.0 (null nếu lỗi kỹ thuật / chưa chấm)
  delayHoursSincePrev: real nullable,       // Khoảng cách thực tế từ lần tiếp xúc/truy xuất trước
  responseMs: integer nullable,
  learningModeSnapshot: text default "deep_mastery" notNull,
  metadataJson: text default "{}" notNull,
  createdAt: integer notNull,
}

// 5. study_sessions — Phiên học hợp nhất (/study)
study_sessions {
  id: text PK,
  scopeType: text notNull,           // global | course | document
  scopeId: text nullable,
  learningMode: text notNull,        // deep_mastery | exam_cram
  budgetMinutes: integer notNull,    // 10 | 20 | 30 | custom
  status: text default "active" notNull, // active | completed | abandoned
  planJson: text notNull,            // Danh sách item đã triage + interleaving
  progressJson: text default "{}" notNull,
  receiptJson: text nullable,        // Biên bản năng lực sau phiên (ΔC, Δκ, deferredCount, nextDueAt)
  activeSeconds: integer default 0 notNull,
  startedAt: integer notNull,
  completedAt: integer nullable,
}
```

### 4.3. Cột bổ sung không phá vỡ tương thích trên các bảng hiện có

- `courses` (`src/db/schema/courses.ts`): thêm `learningMode: text default "deep_mastery" notNull`.
- `documents` (`src/db/schema/documents.ts`): thêm `learningMode: text nullable` (null = kế thừa từ Course hoặc cài đặt người dùng), `completedUnitsJson: text default "[]" notNull` (tách hoàn toàn khỏi `currentUnit` vị trí đọc).
- `flashcards` (`src/db/schema/study.ts`): thêm `conceptId: text nullable`, `isTransferVariant: integer default 0 notNull`.
- `flashcard_reviews` (`src/db/schema/study.ts`): thêm `confidenceLevel: integer nullable`, `responseMs: integer nullable`.
- `feynman_checks` (`src/db/schema/notes.ts`): thêm `conceptId: text nullable`, `confidenceLevel: integer nullable`.

### 4.4. Cơ chế Trích xuất Lũy tiến (Lazy Extraction Pipeline)

Để tránh tốn token ồ ạt khi import sách 500 trang và đảm bảo chạy tốt khi offline:
1. **Lớp 0 (Tức thì, 0 token — Offline)**: Khi import tài liệu, tạo khung `Concept` sơ cấp từ `tocJson` / tiêu đề mục (đánh dấu `extractionSource = "toc_fallback"`).
2. **Lớp 1 (Lazy AI theo mục đang học)**: Chỉ khi người học dừng đọc một mục $\ge 45$ giây, bấm *"Kiểm tra hiểu mục này"*, tạo Highlight/Quiz, hoặc đưa mục vào `/study`, backend trích xuất 3–7 khái niệm cốt lõi + quan hệ `prerequisite` / `confusable` cho **duy nhất mục đó** (1 gọi LLM JSON có cấu trúc, cache vĩnh viễn theo `(documentId, unitIndex)`).
3. **Lớp 2 (Liên kết xuyên tài liệu trong Môn học)**: Khi một Môn học có $\ge 2$ tài liệu đã có khái niệm, chạy tác vụ ghép nối nhẹ (embedding similarity + chuẩn hóa slug/tiêu đề) để gán chung `canonicalConceptId` và phát hiện các cặp khái niệm dễ nhầm giữa slide và giáo trình.

---

## 5. Toán học của Hiệu chuẩn ($\kappa$), Chứng thực & Chống Nợ ôn tập

### 5.1. Công thức Hiệu chuẩn ($\kappa$) ít ma sát

- Người học chạm 1 lần trước khi lật đáp án/chấm điểm:
  - `1 · Mơ hồ / Đoán` $\rightarrow p = 0.25$
  - `2 · Khá nhớ` $\rightarrow p = 0.60$
  - `3 · Chắc chắn` $\rightarrow p = 0.92$
- **Áp dụng lấy mẫu thông minh (tránh mệt mỏi N5)**:
  - Bắt buộc (1 chạm) với: Quiz item, Feynman check, Transfer probe, Diagnostic repair.
  - Lấy mẫu ngẫu nhiên **~25%** với thẻ FSRS đang ở trạng thái Review (ưu tiên thẻ sắp vượt ngưỡng 7 ngày hoặc thẻ từng bấm sai khi tự tin cao).
- **Tính điểm**:
  - Brier loss cho mỗi lượt có nhãn tin cậy: $b_i = (p_i - y_i)^2$, với $y_i \in [0, 1]$ là kết quả truy xuất **không gợi ý**.
  - Độ hiệu chuẩn chuẩn hóa (Calibration Score):
    $$\kappa = \text{clamp}\!\left(1 - \frac{\overline{b}}{0.25},\; 0,\; 1\right)$$
    *(Brier $= 0 \Rightarrow \kappa = 1.00$ hoàn hảo; đoán ngẫu nhiên/lệch nặng $\overline{b} \ge 0.25 \Rightarrow \kappa = 0$)*.
  - **Chỉ số Ảo giác thông thạo (Overconfidence Gap)**:
    $$\text{Bias} = \frac{1}{N}\sum_{i=1}^{N}(p_i - y_i)$$
    Khi $\text{Bias} > +0.20$ với tối thiểu 5 mẫu, hệ thống bật cảnh báo chẩn đoán cụ thể: *"Bạn đang tự tin cao nhưng sai ở nhóm khái niệm [X, Y] — ưu tiên kiểm tra phản ví dụ"* và tự động giữ giàn giáo ở bước phản biện (L2).

### 5.2. Chuẩn Chứng thực Năng lực 2 Tầng (Verified Mastery)

Tách hoàn toàn **tương tác đọc** khỏi **bằng chứng học**:

| Cấp độ (`masteryTier`) | Tiêu chuẩn đạt được | Ý nghĩa trên giao diện |
| --- | --- | --- |
| `unseen` | Chưa có lượt truy xuất nào | Chưa kiểm tra (không bao giờ tô xanh dù đã đọc 100% trang) |
| `fragile` | Có misconception đang `active`, hoặc vừa quên/dùng nút thoát giải thích thẳng, hoặc `Bias > 0.25` | Cần vá lỗ hổng |
| `practicing` | Đã trả lời đúng không gợi ý ít nhất 1 lần nhưng chưa đủ độ trễ hoặc chưa qua câu chuyển giao | Đang củng cố (trí nhớ ngắn hạn) |
| `cram_ready` *(chỉ `exam_cram`)* | Đúng không gợi ý sau độ trễ **$\ge 24\text{h}$** + vượt qua $\ge 1$ câu vận dụng đề thi | Sẵn sàng thi (không cộng vào Durable 30d) |
| `verified` *(Chuẩn Bắc Đẩu)* | Đúng không gợi ý sau độ trễ **$\ge 7\text{ ngày}$** (`assisted = 0`, `delayHoursSincePrev >= 168`) + vượt qua **$\ge 1$ câu chuyển giao tình huống mới** + không còn active misconception | **Đã chứng thực bền vững** (tự động hạ về `practicing` nếu $R(t)$ rớt dưới 0.75 hoặc thất bại ở lần kiểm tra 30/90d) |

### 5.3. Bộ chỉ số Bắc Đẩu trên Dashboard (thay thế Vanity Metrics)

Thay 4 ô KPI hiện tại của `DashboardKpiGrid.tsx` bằng **4 trụ bằng chứng** (giữ chuỗi ngày *streak* ở góc phụ trợ có thể tắt trong Cài đặt):

1. **Hiệu suất chuyển hóa ($\Delta C / t$)**: Số khái niệm đạt `verified` (hoặc `cram_ready` ở tab Ôn thi) trên mỗi **giờ học chủ động** trong 14 ngày qua.
2. **Tỷ lệ nhớ thực 30 ngày / 90 ngày**: Tỷ lệ thành công ở **lần truy xuất đầu tiên không gợi ý** sau mốc $t+28\text{–}35\text{ ngày}$ (và $t+85\text{–}95\text{ ngày}$), luôn hiển thị rõ cỡ mẫu `(k / n khái niệm đủ điều kiện)` và trạng thái *"Chưa đủ dữ liệu 30 ngày"* nếu $n < 5$.
3. **Chỉ số Hiệu chuẩn ($\kappa$)**: Điểm $\kappa$ (0–100%) + nhãn chẩn đoán (*Hiệu chuẩn tốt* / *Nguy cơ ảo giác thông thạo* / *Đánh giá thấp bản thân*).
4. **Sức khỏe Lịch ôn & Ngộ nhận**: Số khái niệm đang có `active misconception` + trạng thái vùng nhớ hôm nay (không hiện con số "342 thẻ quá hạn" gây hoảng loạn).

### 5.4. Thuật toán Triage chống Nợ ôn tập (`/study`)

Khi người học chọn phiên `B` phút (10 / 20 / 30 phút), thay vì đổ toàn bộ hàng trăm thẻ quá hạn ra màn hình:
1. **Tính ngân sách mục (Item Budget)**: Ước lượng tốc độ thực tế từ lịch sử `responseMs` (mặc định: 25s/thẻ truy xuất, 90s/sửa ngộ nhận hoặc Feynman, 75s/câu chuyển giao).
2. **Chấm điểm ưu tiên Triage cho từng Concept đến hạn**:
   $$\text{Priority} = w_{\text{zone}}(R) \times w_{\text{mode}} \times w_{\text{centrality}}$$
   - $w_{\text{zone}}(R)$ đạt đỉnh tại **vùng quên vàng** $R \in [0.75, 0.90]$ (vừa đủ khó để tối đa hóa hiệu ứng spacing, chưa quên sạch), giảm dần nếu $R > 0.92$ (chưa cần gấp) hoặc quá hạn quá sâu (được tách sang nhóm "Khôi phục dần" tối đa 20% ngân sách mỗi phiên).
   - $w_{\text{mode}}$ tăng mạnh nếu thuộc Môn học có `examDate` gần hoặc đang có `active misconception`.
   - $w_{\text{centrality}}$ tăng nếu là `prerequisite` của nhiều khái niệm khác trong `concept_edges`.
3. **Chuyển hướng Thẻ Leech (Anti-Grinding)**: Thẻ có `lapses >= leechThreshold` (mặc định 5) tự động tạm ẩn khỏi hàng lặp cơ học và chuyển thành 1 bước **Chẩn đoán sửa ngộ nhận** (so sánh với khái niệm dễ nhầm + viết lại ví dụ bằng lời của mình).
4. **Dời mềm phần dư (Soft Cushion)**: Các thẻ vượt ngân sách phiên được tự động phân bổ mượt sang 2–4 ngày tới; giao diện chỉ báo *"Hôm nay tập trung vào 14 khái niệm quan trọng nhất (phần tồn đọng đã được dàn đều)"*.

---

## 6. Cơ chế Giàn giáo AI rút lui dần (Fading Scaffold) & Offline Resilience

### 6.1. Máy trạng thái Giàn giáo 4 cấp (L4 → L1)

Mỗi `Concept` giữ `scaffoldLevel` tự động cập nhật sau mỗi `learning_evidence_events`:

| Cấp | Tên giàn giáo | Hành vi của AI trong Chat / Reader / Study Session | Điều kiện chuyển cấp |
| --- | --- | --- | --- |
| **L4** | **Trực quan & Xây mô hình tư duy** | Chỉ mở sau khi người học thử dự đoán (hoặc bấm nút thoát): dùng phép ẩn dụ, ví dụ từng bước bám nguồn `[[unit:...]]`, kết thúc bằng 1 câu hỏi kiểm tra hiểu tức thì. | Lên **L3** khi trả lời đúng câu kiểm tra ngắn không cần gợi ý. |
| **L3** | **Khung gợi ý & Manh mối (Cued Recall)** | AI đưa khung cấu trúc hoặc 1 manh mối hẹp, yêu cầu người học tự điền lập luận/bước giải. | Lên **L2** sau 2 lượt truy xuất thành công cách nhau $\ge 24\text{h}$. Lùi về **L4** nếu sai liên tiếp 2 lần. |
| **L2** | **Socratic & Phản ví dụ (Discrimination)** | AI không gợi ý đáp án; đặt câu hỏi phân biệt với khái niệm `confusable`, hoặc đưa phản ví dụ để kiểm tra biên điều kiện. | Lên **L1** khi vượt qua câu chuyển giao và $\kappa \ge 0.70$. |
| **L1** | **Rút lui hoàn toàn (Unassisted Proof)** | Chỉ đưa đề bài / tình huống mới trần trụi, không gợi ý, không mở tài liệu song song cho tới khi nộp bài. | Duy trì để cấp và tái xác nhận `verified` ở mốc 7d / 30d / 90d. |

### 6.2. Hành vi Retrieval-First với Escape Hatch ở từng điểm chạm

- **Trong Reader Chat (Study Mode)**: Khi người dùng gửi câu hỏi *"Khái niệm X hoạt động thế nào?"* về một mục đang mở và Concept đang ở L3/L2/L1, khung phản hồi hiển thị micro-prompt 1 dòng: *"Trước khi xem giải thích: theo bạn bước cốt lõi của X là gì? (1 câu ngắn)"* kèm nút rõ ràng **`Tôi chưa biết — giải thích thẳng`**. Bấm nút thoát trả về lời giải ngay lập tức (không gây ức chế) nhưng ghi nhận `eventType = "escape_hatch", assisted = 1` vào sổ cái.
- **Khi Highlight hoặc kết thúc một mục đọc**: Không chỉ lưu vệt màu — hiển thị hành động 1 chạm *"Tự giải thích trong 20 giây"* hoặc *"Tạo câu hỏi truy xuất"* để biến đọc thụ động thành mã hóa sinh tạo.
- **Kiểm soát chi phí AI & Offline 100%**:
  - Toàn bộ `/study` chạy được khi chưa cấu hình API key: dùng FSRS flashcards, đề Quiz đã lưu, ghi chú Feynman tự đối chiếu với `sourceQuote`, và khái niệm `toc_fallback`.
  - Mọi yêu cầu AI mới đi qua cấu hình `ai-tasks` hiện có, có cache theo `(documentId, unitIndex)` và giới hạn token rõ ràng.

---

## 7. Lộ trình triển khai theo 6 Phase (Phased Execution Roadmap)

Mỗi Phase được thiết kế thành các vertical slice tuân thủ Feature-First (`src/features/<feature>/index.ts` và `server.ts`), không vượt ngưỡng 350 dòng/tệp, luôn giữ xanh `npm run eval:quick` / `eval:standard` và không phá vỡ API/URL cũ.

```mermaid
flowchart TD
    P0["Phase 0: Độ tin cậy đo lường & Dọn nợ nền"] --> P1["Phase 1: 2 Không gian + 2 Chế độ học (Surface & Modes)"]
    P1 --> P2["Phase 2: Lazy Concept Graph & Evidence Ledger"]
    P2 --> P3["Phase 3: Fading Scaffold L4→L1 & Retrieval-First"]
    P2 --> P4["Phase 4: Hiệu chuẩn κ, Chứng thực Chuyển giao & Dashboard Bắc Đẩu"]
    P3 --> P5["Phase 5: Phiên học hợp nhất (/study) & Triage chống Nợ ôn tập"]
    P4 --> P5
    P5 --> P6["Phase 6: Learning-Efficacy Eval Suite & Tối ưu hiệu năng"]
```

### Phase 0 — Khóa độ tin cậy đo lường & Dọn nợ nền (1 tuần)

**Mục tiêu:** Hoàn tất các khoảng trống đo lường đã chỉ ra ở mục 3 của [pagewise-learning-ux-review.vi.md](pagewise-learning-ux-review.vi.md) để mọi dữ liệu đi vào Learner Model ở các Phase sau đều trung thực.

- **Tệp trọng tâm:**
  - `src/db/schema/documents.ts` + migration mới: thêm `completedUnitsJson` để tách hoàn toàn *vị trí đang mở* (`currentUnit`) khỏi *mục đã học*.
  - `src/app/api/documents/[id]/route.ts` & `src/features/workspace/useStudyProgress.ts`: không giảm tiến độ khi nhảy trích dẫn quay lại trang trước; đồng bộ bộ đếm thời gian học chủ động ở `/flashcards/review` và `/courses/[id]` (tránh đếm đôi nhiều tab).
  - `src/lib/learning/mastery.ts`: đổi nhãn trung thực cho tỷ lệ 7 ngày hiện tại và bổ sung hàm đo *True Delayed Retention* (lượt đầu không gợi ý sau độ trễ, kèm cỡ mẫu).
  - `src/features/chat/service.ts` & `src/features/quiz/service.ts`: phân biệt rõ *"Đoạn AI đã dẫn"* với *"Đoạn liên quan"*; xác minh cặp `(documentId, unitIndex)` trước khi tính điểm mastery.
- **Tiêu chí nghiệm thu:**
  - Nhảy từ mục 4 về mục 1 không làm tụt tỷ lệ mục đã hoàn thành.
  - Thời gian ôn thẻ ở `/flashcards/review` được ghi nhận vào `reading_logs`.
  - `npm run eval:standard` xanh 100%, không có regression ở `tests/phase1-study-flow.test.ts`.

### Phase 1 — Kiến trúc 2 Không gian & 2 Chế độ học (1–1.5 tuần)

**Mục tiêu:** Giải quyết tức thì cảm giác "rổ tính năng" bằng cách tách **Chế độ Học tập có chủ đích** (mặc định) khỏi **Chế độ Workspace**, đồng thời đưa chọn **2 Chế độ học ngang hàng** (`deep_mastery` / `exam_cram`) vào onboarding và từng Môn học/Tài liệu.

- **Tệp trọng tâm:**
  - `src/db/schema/courses.ts`, `src/db/schema/documents.ts` + Drizzle migration: thêm `learningMode`.
  - `src/components/providers/AppProvider.tsx`: bổ sung `workspaceMode: "study" | "workspace"` (`pw_workspace_mode`, mặc định `"study"`), giữ nguyên các khóa `localStorage` cũ.
  - `src/components/layout/nav-config.ts`, `src/components/layout/TopNav.tsx`: render thanh điều hướng tinh gọn ở chế độ `study` + nút chuyển 1 chạm sang `workspace` (tương thích 360/390/430px và desktop).
  - `src/features/workspace/tab-registry.tsx`, `src/features/workspace/StudioPane.tsx`: nhóm gọn 3 tab cốt lõi ở chế độ `study`; giữ nguyên 6 tab ở chế độ `workspace`.
  - `src/features/dashboard/components/GetStartedCard.tsx` + Onboarding modal 1 bước: chọn `Học sâu dài hạn` hay `Ôn thi cấp tốc` + mục tiêu phút/ngày.
  - `src/lib/i18n/locales/{vi,en}/{common,dashboard,courses,reader}.ts`: bổ sung đầy đủ khóa song ngữ vi/en.
- **Tiêu chí nghiệm thu:**
  - Người dùng mới mở app thấy rõ 2 lựa chọn chế độ học và bề mặt `study` tối giản, không bị ngợp bởi Canvas/Office Studio/Chat đa năng.
  - Bật `Workspace` khôi phục 100% tính năng cũ; mọi E2E test cũ (`test:e2e`, `test:ui`) chạy xanh.

### Phase 2 — Lazy Concept Graph & Sổ cái Bằng chứng (2 tuần)

**Mục tiêu:** Xây lõi dữ liệu Learner Model ở tầng Khái niệm và Sổ cái bằng chứng tách biệt `assisted` vs `unassisted`.

- **Tệp trọng tâm:**
  - `src/db/schema/concepts.ts` & `src/db/schema/index.ts` + Drizzle migration (`concepts`, `concept_edges`, `misconceptions`, `learning_evidence_events`, `study_sessions`, cùng các cột `conceptId` trên `flashcards`, `feynman_checks`).
  - Scaffold module mới bằng `npm run scaffold:feature -- concepts`:
    - `src/features/concepts/schemas.ts`, `prompts.ts`, `extraction-service.ts` (lazy AI + TOC fallback), `graph-service.ts` (cross-doc linking theo Course), `evidence-service.ts` (ghi sổ cái + cập nhật DSR/tier/scaffold), `api.ts`, `index.ts`, `server.ts`.
  - Thin API routes: `src/app/api/concepts/route.ts`, `src/app/api/concepts/extract/route.ts`, `src/app/api/concepts/[id]/route.ts`, `src/app/api/concepts/evidence/route.ts`.
  - UI Bản đồ Năng lực & Chẩn đoán: `src/app/mastery/page.tsx` + `src/features/concepts/components/ConceptMasteryView.tsx` (hiển thị khái niệm theo trạng thái `unseen / fragile / practicing / cram_ready / verified`, danh sách `active misconceptions` và lỗ hổng tiền đề).
- **Tiêu chí nghiệm thu:**
  - Import tài liệu không cần AI vẫn sinh được `toc_fallback` concepts trong <200ms.
  - Mở một chương và kích hoạt trích xuất tạo ra 3–7 concepts có `sourceQuote` xác minh được; gọi lại lần 2 trả từ cache (0 token).
  - Unit tests với `PAGEWISE_DATA_DIR` tạm xác nhận `assisted = 1` không bao giờ nâng `masteryTier` lên `verified`.

### Phase 3 — Fading Scaffold (L4→L1) & Retrieval-First Pedagogy (2 tuần)

**Mục tiêu:** Hiện thực hóa N1 (*Tính sinh tạo*) và N3 (*Chẩn đoán ngộ nhận*) trong tương tác AI hằng ngày.

- **Tệp trọng tâm:**
  - `src/lib/learning/scaffold.ts`: máy trạng thái L4 → L1 thuần hàm, xác định mức hỗ trợ từ trạng thái Concept + `learningMode`.
  - `src/features/chat/prompts.ts` & `src/features/chat/service.ts`:
    - Ở `study` mode, tự động nạp trạng thái Concept + `scaffoldLevel` + `active misconceptions` vào system prompt.
    - Thêm chế độ mặc định `retrieval_first` (hỏi 1 câu dự đoán ngắn trước khi giảng) kèm luồng xử lý nút thoát **`Tôi chưa biết — giải thích thẳng`** (ghi `escape_hatch`, `assisted = 1`).
  - `src/features/workspace/components/UnitEndMicroCheck.tsx`: nhắc nhẹ cuối mục đọc hoặc ngay trên popover Highlight (*"Thử giải thích lại ý này trong 1 câu"* thay vì chỉ tô màu).
  - `src/features/quiz/service.ts` & `src/features/notes/feynman-service.ts`: khi câu trả lời sai hoặc điểm Feynman thấp, trích xuất và lưu trực tiếp `misconceptions` gắn với `conceptId`.
- **Tiêu chí nghiệm thu:**
  - Cùng một khái niệm ở L4 và L1 cho ra hành vi AI khác biệt rõ ràng (L4 có ẩn dụ + ví dụ; L1 không gợi ý).
  - Bấm nút thoát nhận giải thích ngay <1 cú click, nhưng sổ cái ghi `assisted = 1` và không tăng tiến độ mastery.
  - Trả lời sai Quiz hoặc Feynman tự động sinh bản ghi `misconceptions` và hiển thị ở tab Chẩn đoán.

### Phase 4 — Hiệu chuẩn ($\kappa$), Chứng thực Chuyển giao & Dashboard Bắc Đẩu (2 tuần)

**Mục tiêu:** Hiện thực hóa trụ N4 (*Hiệu chuẩn*) — hào cạnh tranh bền nhất của PageWise — và tái thiết kế Dashboard xoay quanh chỉ số Bắc Đẩu.

- **Tệp trọng tâm:**
  - `src/lib/learning/calibration.ts`: tính Brier loss, $\kappa$, `overconfidenceBias`, quyết định lấy mẫu 25% trên thẻ FSRS.
  - `src/components/shared/ConfidenceTapBar.tsx`: thanh chọn 1 chạm (`Mơ hồ` / `Khá nhớ` / `Chắc chắn`, phím tắt `1/2/3`, `<1s`), tích hợp vào `QuizQuestionCard`, `FeynmanModal/Panel`, `FlashcardReviewSession`, `MobileReviewDeck`.
  - `src/features/concepts/transfer-service.ts`: sinh câu hỏi chuyển giao tình huống mới (novel context / edge-case / phân biệt `confusable` pair) chưa từng xuất hiện nguyên văn trong tài liệu để cấp chứng thực `verified` (hoặc `cram_ready`).
  - `src/features/dashboard/service.ts` & `src/features/dashboard/components/DashboardKpiGrid.tsx`: thay KPI hoạt động bằng **4 ô Bắc Đẩu** ($\Delta C/t$, Tỷ lệ nhớ thực 30d/90d có cỡ mẫu, Chỉ số hiệu chuẩn $\kappa$ + cảnh báo ảo giác thông thạo, Sức khỏe lịch ôn & Ngộ nhận). Chuyển Streak thành tùy chọn hiển thị trong Cài đặt.
- **Tiêu chí nghiệm thu:**
  - Người học liên tục bấm `Chắc chắn` nhưng trả lời sai làm giảm $\kappa$, đẩy `overconfidenceBias > 0.20` và hiện cảnh báo *Ảo giác thông thạo* trên Dashboard.
  - Một Concept chỉ lên `verified` khi thỏa đồng thời: `delayHoursSincePrev >= 168`, `assisted = 0`, `transferPassedCount >= 1`, `activeMisconceptions = 0`.
  - Chế độ `exam_cram` cấp nhãn `cram_ready` riêng (24–72h) và không cộng vào bộ đếm *Durable 30d*.

### Phase 5 — Phiên học hợp nhất (`/study`) & Triage chống Nợ ôn tập (2 tuần)

**Mục tiêu:** Tạo trải nghiệm lõi "1 chạm là vào học đúng thứ quan trọng nhất", đóng kín toàn bộ vòng lặp trong 10/20/30 phút mà không phải nhảy qua lại giữa 4 trang.

- **Tệp trọng tâm:**
  - Scaffold module mới bằng `npm run scaffold:feature -- study-session`:
    - `src/features/study-session/triage.ts`: thuật toán Triage vùng quên vàng $R \in [0.75, 0.90]$, trọng số tiền đề/ngày thi, dời mềm phần dư, chuyển thẻ `leech` sang bước sửa ngộ nhận.
    - `src/features/study-session/interleaver.ts`: sắp xếp xen kẽ (Truy xuất → Sửa ngộ nhận/Feynman → Chuyển giao mới → Chốt phiên) không lặp liên tiếp cùng 1 khái niệm.
    - `src/features/study-session/service.ts`: tạo, lưu tiến độ từng bước vào `study_sessions` (tải lại trang không mất phiên), xuất **Biên bản năng lực sau phiên (Competency Receipt)**.
    - `src/features/study-session/components/`: `StudySessionLauncher.tsx`, `StudySessionRunner.tsx`, `SessionStepCard.tsx`, `SessionReceiptView.tsx` (mỗi tệp <300 dòng).
  - Route mới `src/app/study/page.tsx` + API `src/app/api/study-sessions/**`.
  - Nâng cấp `DailySessionCard.tsx` trên Dashboard thành nút phóng thẳng vào `/study?minutes=10|20|30` (có lọc theo Môn học/Tài liệu và chạy mượt 100% khi offline).
- **Tiêu chí nghiệm thu:**
  - Giả lập 250 thẻ quá hạn + phiên 10 phút: `/study` chọn đúng tập con vừa 10 phút ưu tiên vùng quên vàng, ẩn số nợ gây áp lực, chuyển thẻ leech sang chẩn đoán.
  - Tắt hoàn toàn AI provider: phiên `/study` vẫn khởi chạy và hoàn thành trọn vẹn (thẻ FSRS + câu đã lưu + Feynman tự đối chiếu).
  - Đóng tab giữa chừng và mở lại `/study`: khôi phục đúng bước đang dở.

### Phase 6 — Hệ thống Kiểm định Hiệu quả Học tập (`evals/`) & Tối ưu hiệu năng (1 tuần)

**Mục tiêu:** Thể chế hóa **Phép thử 4 câu hỏi** thành cổng kiểm định tự động trong hệ thống `evals/` để mọi tính năng tương lai không thể kéo PageWise trượt ngược về "rổ tính năng".

- **Tệp trọng tâm:**
  - `evals/suites/learning-efficacy.ts` (đăng ký vào `evals/suites/index.ts`).
  - `evals/datasets/learning-golden.ts`: bộ kịch bản song ngữ vi/en mô phỏng hành trình học 30 ngày (đồng hồ giả), ảo giác thông thạo, nợ ôn tập 300 thẻ, chuyển đổi `deep_mastery` / `exam_cram`, và bài test giàn giáo AI live LLM.
  - Tối ưu bundle `/study` và `/reader` (lazy-load hoàn toàn các trình dựng nặng như Canvas/Office/Mermaid/Draw.io khỏi chế độ `study` để thời gian đến tương tác truy xuất đầu tiên `< 1.2s`).
- **Tiêu chí nghiệm thu:**
  - `npm run eval:standard` chạy qua cả 6 suite cũ + `learning-efficacy` mới; cập nhật baseline có chủ đích bằng `npm run eval:baseline:update -- --tier=standard`.

---

## 8. Bộ cổng kiểm định tự động (Mapping 4 Phép thử vào `evals/suites/learning-efficacy.ts`)

| Phép thử chiến lược | Kịch bản kiểm định tự động trong `evals/` | Ngưỡng cổng cứng (Hard Gate) | Tier |
| --- | --- | --- | --- |
| **1. Phép thử bóc nội dung** | Chạy toàn bộ vòng lặp `/study` khi tắt hoàn toàn tính năng Summary/Audio/AI-Explain (offline mode): tạo Concept TOC → ôn FSRS → chấm κ → cập nhật Learner Model → xuất biên bản. | `100%` bước lõi hoàn thành không lỗi, `0` phụ thuộc vào tính năng tiêu thụ nội dung. | `quick` |
| **2. Phép thử rời bỏ & Nợ ôn tập** | Mô phỏng đồng hồ giả: học ngày 0 → nghỉ 14 ngày (250 thẻ đến hạn) → chạy Triage phiên 10 phút → kiểm tra phân bổ lại lịch và tỷ lệ giữ ở ngày 30. | Tổng thời lượng ước tính $\le 10$ phút; thẻ vùng vàng được ưu tiên; thẻ leech chuyển sang sửa ngộ nhận (`100%`). | `quick` |
| **3. Phép thử chứng thực (Verified Mastery)** | Thử tất cả đường tắt: (a) đọc 100% trang, (b) bấm nút thoát giải thích thẳng 5 lần, (c) trả lời đúng ngay lập tức (delay = 0h), (d) đúng sau 7 ngày nhưng chưa qua Transfer, (e) đúng không gợi ý sau 7 ngày + qua Transfer. | Chỉ ca **(e)** được phép đạt `verified`. Các ca (a)–(d) **bắt buộc** bị từ chối nâng hạng (`0%` false positive). | `quick` |
| **4. Phép thử ảo giác (Calibration $\kappa$)** | Cho người học giả lập bấm `Chắc chắn (0.92)` nhưng trả lời sai 6/8 lần. | $\kappa < 0.40$, `overconfidenceBias > 0.25`, hệ thống phát cảnh báo *Ảo giác thông thạo* và không hạ cấp giàn giáo. | `quick` |
| **5. Kiểm định Giàn giáo AI thực (Live LLM)** | Chạy bộ prompt L4 vs L2 vs L1 trên tập `learning-golden.ts` (vi/en) với `EVAL_LLM_*`. | Ở chế độ Retrieval-First (chưa bấm thoát), tỷ lệ AI tự động tuôn đáp án trọn gói ngay lượt đầu $< 10\%$; trích dẫn nguồn đúng mục $\ge 95\%$. | `deep` |
| **6. Kiểm định $L_{\text{cog}}$ & A11y** | Playwright đo số cú click từ `/` đến lần tự truy xuất đầu tiên ở chế độ `study` + `axe-core` WCAG 2A/2AA trên `/study` và `/mastery` ở 390px và 1366px. | $\le 2$ cú click từ `/` đến câu truy xuất đầu tiên; `0` lỗi serious/critical `axe-core`; JS tải ban đầu của `/study` nhẹ hơn `/reader` tối thiểu 30%. | `standard` |

---

## 9. Rủi ro, Giả định & Biện pháp giảm thiểu

| Rủi ro | Tác động | Biện pháp giảm thiểu đã tích hợp trong thiết kế |
| --- | --- | --- |
| **Sốc thói quen người dùng (Friction shock)** | Người quen kiểu ChatGPT thấy khó chịu khi AI hỏi ngược trước khi giải thích. | Luôn đặt nút thoát 1 chạm **`Tôi chưa biết — giải thích thẳng`** rõ ràng, không phán xét; cho phép chuyển sang `Chế độ Workspace` bất cứ lúc nào. |
| **Chi phí token & độ trễ khi trích xuất Concept** | Tài liệu dài hàng trăm trang gây chậm hoặc tốn API. | Trích xuất **lũy tiến (Lazy)** theo đúng mục người học chạm tới, cache vĩnh viễn theo `(documentId, unitIndex)`, luôn có `toc_fallback` 0 token. |
| **Phình to codebase & xung đột giữa 2 không gian** | Vi phạm ranh giới feature, file >350 dòng, gãy tính năng cũ. | Tạo 2 feature cô lập (`src/features/concepts`, `src/features/study-session`) qua `npm run scaffold:feature`; dùng dual barrel (`index.ts` / `server.ts`); giữ nguyên 100% URL, `localStorage` cũ và kiểm tra hồi quy qua `eval:standard`. |
| **Migration trên dữ liệu thật (`data/pagewise.db`)** | Lỗi khi nâng cấp người dùng đã có hàng trăm ghi chú/thẻ. | Toàn bộ cột bổ sung đều `nullable` hoặc có `DEFAULT`; bảng mới độc lập; dữ liệu cũ hoạt động bình thường nhờ backfill mềm theo `unitIndex` khi người dùng mở lại tài liệu. |

---

## 10. Checklist phê duyệt trước khi bắt đầu Phase 0

- [ ] Xác nhận thứ tự triển khai **Phase 0 → Phase 1 → Phase 2 → (Phase 3 ∥ Phase 4) → Phase 5 → Phase 6**.
- [ ] Xác nhận ngưỡng chứng thực mặc định (`deep_mastery`: độ trễ $\ge 7$ ngày + $\ge 1$ Transfer; `exam_cram`: 24–72 giờ + đề vận dụng).
- [ ] Xác nhận tên đường dẫn mới: `/study` (Phiên học hợp nhất) và `/mastery` (Bản đồ Năng lực & Chẩn đoán).
- [ ] Duyệt bắt đầu thực thi **Phase 0** (độ tin cậy đo lường nền) và/hoặc **Phase 1** (2 Không gian + 2 Chế độ học).
