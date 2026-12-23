# PageWise Architecture & Plugin Socket Guide

Để thêm công cụ, kỹ năng hoặc lệnh ngay trong Chat AI, xem [hướng dẫn plugin JSON](chat-plugins.vi.md). Mỗi lượt chat tạo registry riêng theo workspace và phạm vi trong `src/features/chat/plugins/runtime.ts`.

Tài liệu này là **bản đồ nhanh cho AI agents và developers**: khi cần mở rộng tính năng, đọc bảng dưới để cắm đúng "chân cắm" (`src/core/`) thay vì phình to các file cũ.

## 1. Bản đồ mở rộng ("Muốn thêm X → Cắm vào Y")

| Muốn thêm… | Socket trong `src/core/` | Quy tắc |
| --- | --- | --- |
| Tác vụ AI | `aiTaskRegistry`, `aiTaskGroupRegistry` | Khai báo bằng `defineAiTask`, sau đó dùng runtime từ `@/features/settings/server`. |
| AI Agent Tool (đọc/ghi/study) | `aiToolRegistry` (`@/core`) | Đặt file `<name>-tool.ts` trong feature sở hữu, khai báo `scopes`, `order`, `build(ctx)`. |
| Action Card / Human-in-the-loop Approval | `actionApprovalRegistry` (`@/core`) | Khai báo `kind` duy nhất + `execute(payload, ctx)`. |
| Chat Surface / Engine Adapter mới | `chatEngineRegistry` (`@/core`) | Gắn surface (`reader`, `standalone`, `course`). |
| Cơ chế khôi phục Tool Call (DSML/XML…) | `toolCallRecoveryRegistry` (`@/core`) | Pure function nhận text, trả `{ calls, cleanedText }`. |
| Slash Command (`/xxx`) | `slashCommandRegistry` (`@/core`) | Khai báo song ngữ (`vi`/`en`), `surfaces`, `buildPrompt`. |
| `@Mention` source hoặc Context Injector | `mentionProviderRegistry`, `contextProviderRegistry` (`@/core`) | Tách khỏi UI composer. |
| Định dạng tài liệu / Parser / Viewer mới | `documentFormatRegistry`, `documentAdapterRegistry`, `documentViewerRegistry` (`@/core`) | Đăng ký metadata (extensions, mimeTypes, unitLabel) tại một chỗ duy nhất. |
| Studio / Learning Generator mới | `studioGeneratorRegistry` (`@/core`) | Tránh nối `switch` dài trong service. |
| Hình khối / Stencil Pack mới cho Canvas | `shapeRegistry`, `shapeCategoryRegistry`, `shapePackRegistry` (`@/core`) | Hỗ trợ plugin TS có handle tham số lẫn JSON stencil pack khai báo (`0..100` primitives + color tokens). |
| AI Provider Hook / RAG Strategy / Reranker / Embedding | `providerHookRegistry`, `retrievalStrategyRegistry`, `rerankerRegistry`, `embeddingHookRegistry` (`@/core`) | Độc lập với core factory. |

## 2. Quy tắc biên kiến trúc (tự động kiểm tra)

1. **`src/core/` phải thuần & client-safe**: không import `@/db`, `node:fs`, `better-sqlite3`, `@/features/*`, hay `@/lib/*`. Chỉ chứa contracts, types và `createRegistry` (`Map`).
2. **Dual Barrel trong mỗi `src/features/<name>/`**:
   - `index.ts`: client-safe (components, hooks, api client, types, schemas).
   - `server.ts`: server-only (service, prompts, tool builders, DB orchestration).
   - Cấm import đường dẫn sâu từ ngoài feature (ESLint `no-restricted-imports`).
3. **Ngưỡng kích thước file**: mục tiêu **250–400 dòng**. ESLint cảnh báo `max-lines` tại **450 dòng** (bỏ dòng trống & comment).
4. **API routes mỏng** (`src/app/api/**/route.ts`): parse bằng Zod → gọi service trong `@/features/<name>/server` → bọc bằng `withApiHandler`.

## 3. Lệnh tạo khung tự động (Scaffold)

```bash
# Tạo feature mới đúng chuẩn dual-barrel + schemas + service + api client
npm run scaffold:feature -- <feature-name>

# Tạo AI Tool plugin mới gắn đúng socket aiToolRegistry
npm run scaffold:tool -- <feature-name> <tool-name>
```

## 4. Architecture Contract Tests

`tests/architecture-contracts.test.ts` tự động xác minh:
- `createRegistry` chặn trùng ID, hỗ trợ unregister an toàn, lookup chính xác.
- Tất cả file trong `src/core/` client-safe tuyệt đối.
- Tất cả `src/features/*/index.ts` không rò rỉ import server-only (`@/db`, `fs`, `better-sqlite3`, `*/server`).
- Các helper của 6 socket (`buildScopedTools`, `findActionApprovalByKind`, `matchRegisteredSlashCommand`, `detectFormatByFileName`) hoạt động đúng contract.

## 5. Lộ trình tái cấu trúc các module lớn

- **Phase 1 (Đã hoàn thành)**: Khung `src/core/` (6 sockets), ESLint guardrails, `docs/ARCHITECTURE.md`, scaffold CLI, contract tests.
- **Phase 2 (Đã hoàn thành)**: Cắm `aiToolRegistry`, `actionApprovalRegistry`, `toolCallRecoveryRegistry`, `slashCommandRegistry`; tách nhỏ `session-service`, `study-tools`, `workspace-bridge-tools`, `stream-runner`, `service`, `useStandaloneChat`, `useChatSession`; khử trùng lặp `hasVisibleAssistantResult`.
- **Phase 3 (Đã hoàn thành)**: Cắm nốt `documentFormatRegistry`/`documentAdapterRegistry`, `studioGeneratorRegistry`, `retrievalStrategyRegistry`/`rerankerRegistry`; tách nhỏ `vault-io-service`, `vault-sync-service`, `provider-options`, `structured`.
- **Phase 4 (Đã hoàn thành)**: Tách nhỏ `MermaidBlock` & `ProviderAdvancedTab`, chạy full regression suite (`npm run check` + `npm run build`).

> Tiếp theo (tùy chọn khi mở rộng từng domain): tiếp tục tách các UI god files còn lại (`NoteEditor`, `VaultWorkspace`, `ObsidianEditor`, `CanvasStage`, `useChatSession`, `useStandaloneChat`) theo từng PR nhỏ khi chạm vào tính năng tương ứng.

## Settings registration

`npm run scaffold:feature -- writing-lab` creates a client-safe descriptor in
`src/features/settings/modules/writing-lab.ts` and connects it through the static
`modules/index.ts` barrel. The new section is immediately searchable and can be
pinned to Settings quick access. Existing features can add a module the same way.
See `modules/video.ts` for a complete example.

1. Define unique fields using `section`, `labels` and `choices`. Give each field a Vietnamese
   and English name, help text, type, default and appropriate limits. Use only non-secret
   preferences. Keep provider credentials in the provider service.
2. The catalog derives the TypeScript shape, input validation, defaults, editor, search,
   modified counts, reset, profiles and JSON import/export. No new SQLite table or URL is needed.
3. In a client feature, read `usePreferences()` from `@/features/settings`. For a quick control
   that can override a starting value, use `usePreferenceDefault(usePreferences().videoMode)`.
   A feature still needs to implement the behavior of its own options.
4. Backend consumers use the public settings server barrel and `resolveSetting` with
   the relevant document or course id. Add scoped options only when the consumer
   implements that scope. Browser-only preferences such as Canvas use the existing
   local store and do not travel in settings profiles.
5. Run `npm run check`, `npm run build` and `node scripts/smoke-settings.mjs`.
   The smoke test uses a disposable SQLite database. It defaults to Edge.

## Đăng ký và thực thi tác vụ AI

Chạy `npm run scaffold:ai-task -- study practiceHints` để tạo mô tả trong `src/features/settings/ai-tasks/` và nối vào danh mục. Chọn nhóm đã đăng ký trong `groups.ts`. Bổ sung nhãn tiếng Việt và tiếng Anh, vai trò, khả năng, mẫu prompt và các tham số mà tính năng sử dụng. Giao diện và bộ đọc cấu hình cùng dùng mô tả này.

Trong service, dùng `resolveAiTaskRuntime("practiceHints", { documentId, locale })`. Nếu chưa có `config`, trả lỗi cấu hình phù hợp hoặc dùng luồng dự phòng cục bộ. Chuyển `config` cho `createLanguageModelFromConfig`, đặt `maxRetries: 0` ở AI SDK. Mỗi lần gọi mô hình sẽ tự áp dụng chỉ dẫn, giới hạn thời gian, thử lại, dự phòng và ghi nhật ký. Truyền `providerConfig` cho `generateStructuredJson` để sử dụng lựa chọn sửa JSON. Đọc `taskParams.length` để đưa độ dài ví dụ vào chỉ dẫn. Với SDK khác, dùng `runAiTaskWithFallback(taskId, context, async ({ config, signal, reportUsage }) => ...)` và chuyển tín hiệu hủy cho SDK. Chỉ đặt thao tác tạo nội dung trong hàm thử lại. Ghi dữ liệu sau khi đã có kết quả.

Thứ tự ưu tiên tăng dần là vai trò, cấu hình toàn cục, môn học, tài liệu, rồi lựa chọn của phiên. Chỉ truyền `explicitProviderId` và `explicitModel` khi có lựa chọn thủ công. Để áp dụng cả môn học và tài liệu, truyền cả hai mã định danh. Mẫu cũ `promptTemplateOverrides` vẫn được đọc ở từng phạm vi. Trong cùng phạm vi, `aiTaskRouting` được ưu tiên.

Chuỗi dự phòng riêng chạy trước chuỗi toàn cục. Khi luồng đã bắt đầu trả dữ liệu, hệ thống không phát lại nội dung. Dự phòng embedding chỉ dùng cùng tên mô hình để tránh trộn các không gian vector. Hãy lập chỉ mục lại sau khi đổi mô hình nhúng. Chỉ lưu bí mật trong trường khóa API được mã hóa của nhà cung cấp. Các tùy chỉnh yêu cầu trong Studio thuộc dữ liệu cấu hình có thể xuất.
