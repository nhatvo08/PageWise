# PageWise Architecture & Plugin Socket Guide

Tài liệu này là **bản đồ nhanh cho AI agents và developers**: khi cần mở rộng tính năng, đọc bảng dưới để cắm đúng "chân cắm" (`src/core/`) thay vì phình to các file cũ.

## 1. Bản đồ mở rộng ("Muốn thêm X → Cắm vào Y")

| Muốn thêm… | Socket trong `src/core/` | Quy tắc |
| --- | --- | --- |
| AI Agent Tool (đọc/ghi/study) | `aiToolRegistry` (`@/core`) | Đặt file `<name>-tool.ts` trong feature sở hữu, khai báo `scopes`, `order`, `build(ctx)`. |
| Action Card / Human-in-the-loop Approval | `actionApprovalRegistry` (`@/core`) | Khai báo `kind` duy nhất + `execute(payload, ctx)`. |
| Chat Surface / Engine Adapter mới | `chatEngineRegistry` (`@/core`) | Gắn surface (`reader`, `standalone`, `course`). |
| Cơ chế khôi phục Tool Call (DSML/XML…) | `toolCallRecoveryRegistry` (`@/core`) | Pure function nhận text, trả `{ calls, cleanedText }`. |
| Slash Command (`/xxx`) | `slashCommandRegistry` (`@/core`) | Khai báo song ngữ (`vi`/`en`), `surfaces`, `buildPrompt`. |
| `@Mention` source hoặc Context Injector | `mentionProviderRegistry`, `contextProviderRegistry` (`@/core`) | Tách khỏi UI composer. |
| Định dạng tài liệu / Parser / Viewer mới | `documentFormatRegistry`, `documentAdapterRegistry`, `documentViewerRegistry` (`@/core`) | Đăng ký metadata (extensions, mimeTypes, unitLabel) tại một chỗ duy nhất. |
| Studio / Learning Generator mới | `studioGeneratorRegistry` (`@/core`) | Tránh nối `switch` dài trong service. |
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
