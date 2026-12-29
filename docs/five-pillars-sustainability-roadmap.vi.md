# PageWise · Kế hoạch Phát triển Bền vững 20 Năm theo 5 Trụ cột (Master Roadmap v2)

> **Trạng thái:** Đã hoàn tất trọn vẹn toàn bộ **Phase 1 – Phase 6 (Cả 5 Trụ cột Bền vững 20 năm)**  
> **Ngày ban hành:** 28/12/2026  
> **Tài liệu nền liên quan:** [Learning-First Master Roadmap (v1)](learning-first-roadmap.vi.md) · [Kiến trúc & Plugin Sockets](ARCHITECTURE.md) · [Hệ thống Eval](EVAL_SYSTEM.md) · [Quy ước AGENTS.md](../AGENTS.md)

---

## 1. Tầm nhìn & Triết lý Bền vững 20 Năm

Sau khi hoàn thiện giai đoạn **Learning-First (Phase 0–6)** với Lazy Concept Graph, Fading Scaffold (`L4 → L1`), Hiệu chuẩn $\kappa$, Misconceptions, Sổ cái bằng chứng (`learning_evidence_events`) và phiên học hợp nhất `/study`, PageWise chuyển sang kiến trúc bền vững dài hạn dựa trên **5 trụ cột tương hỗ**:

1. **Trụ cột 5 — Quyền sở hữu tri thức (Knowledge Sovereignty):** *"Nếu một ngày PageWise ngừng tồn tại, tri thức của người dùng vẫn phải tiếp tục tồn tại."*
2. **Trụ cột 1 — Bộ nhớ trí tuệ cá nhân (Personal Intellectual Memory):** Lưu giữ bối cảnh tiếp thu, nguồn gốc, quan điểm cá nhân, sự thay đổi nhận thức, mạng lưới quan hệ tri thức và lịch sử tự sửa sai suốt nhiều năm.
3. **Trụ cột 3 — Mô hình người học dài hạn (Longitudinal Learner Model):** Kiến trúc ước lượng đa chiều có thể cắm thêm mô hình nghiên cứu (BKT / IRT / DKT / Graph-Bayesian) để ước lượng điều biết, chưa biết, ảo giác thông thạo, tiền đề thiếu hổng, lỗi tư duy lặp lại và năng lực chuyển giao.
4. **Trụ cột 4 — Hỗ trợ tư duy độc lập (Cognitive Augmentation):** *"Sử dụng trí tuệ nhân tạo để phát triển trí tuệ con người, thay vì khiến con người ngày càng phụ thuộc vào trí tuệ nhân tạo."*
5. **Trụ cột 2 — Hiểu biết thực sự (Knowledge Mastery v2):** Phủ trọn thang Bloom 7 bậc (*Tiếp cận → Hiểu → Ghi nhớ → Vận dụng → Phân tích → Đánh giá → Sáng tạo*) và đánh giá thực nghiệm xem phương pháp nào thực sự cải thiện kết quả học theo từng bối cảnh.

---

## 2. 7 Quyết định Kiến trúc Nền tảng

| # | Trục quyết định | Phương án đã chốt |
| --- | --- | --- |
| **D1** | **Thứ tự xây dựng** | Từ nền móng lên: **P5 (Sovereignty & Provenance) → P1 (Personal Memory) → P3 (Pluggable Learner Model) → P4 (Cognitive Augmentation) → P2 (Higher-Order Bloom & Empirical Efficacy Lab)** |
| **D2** | **Trụ cột 5 — Lưu trữ 20 năm** | **Chủ quyền 2 tầng:** SQLite làm engine tốc độ cao + chuẩn xuất/nhập mở **Open Knowledge Bundle (`pwkb-v1`)** ra thư mục cục bộ không bị trần 64MB (Markdown + JSON-LD + JSONL + tệp gốc + `SCHEMA.md`) + tầng **Provenance thống nhất** + cờ **`local_only`** chặn Cloud AI + **Cascade Purge** |
| **D3** | **Trụ cột 1 — Bộ nhớ cá nhân** | **Tầng Tri thức Thống nhất trên nền Notes + Concepts:** `knowledge_claims`, `claim_revisions`, `note_revisions`, `acquisition_contexts`, và `knowledge_edges` (`supports / contradicts / refines / supersedes / inspired_by`) |
| **D4** | **Trụ cột 3 — Learner Model** | **Plugin Socket `learnerModelRegistry`** trong `src/core/` + **Engine v2 cục bộ** (FSRS-DSR + Bayesian Prerequisite Propagation + Cross-Course Canonical + Recurring Error Taxonomy) + **Offline Replay & Benchmark Harness** |
| **D5** | **Trụ cột 4 — Tư duy độc lập** | **Epistemic Partner có cấu trúc + Anti-Offloading Guardrails:** `/critique`, `/assumptions`, `/steelman`, `/contradictions`, nhãn `[Fact / Inference / Speculation / Limit]`, đối chiếu mâu thuẫn xuyên bộ nhớ, **Chỉ số Tự chủ Tư duy** (không khóa cứng Workspace) |
| **D6** | **Trụ cột 2 — Mastery & Thực nghiệm** | **Đủ 7 bậc Bloom (`Analyze / Evaluate / Create` + Rubric)** + **Personal Efficacy Lab** (`methodTag` attribution + **N-of-1 Self-Experiments**) + suite kiểm định trong `evals/` |
| **D7** | **Nguyên tắc tương thích & biên kiến trúc** | Không làm gãy URL, `localStorage` keys, API contracts hiện có; tuân thủ tuyệt đối Dual Barrel (`index.ts` / `server.ts`), `src/core/` thuần client-safe, Drizzle migrations và `eval:standard` |

---

## 3. Sơ đồ Liên kết 5 Trụ cột

```mermaid
flowchart TB
    subgraph P5["Phase 1 · Tru cot 5: Knowledge Sovereignty"]
        PROV["Provenance Layer\n(source | human | ai_inferred | ai_verified_by_human)"]
        PRIV["Privacy Boundary\n(local_only guard tai ai-task-runtime)"]
        PWKB["Open Knowledge Bundle (pwkb-v1)\n(Markdown + JSON-LD + JSONL + Raw Files + SCHEMA.md)"]
        PURGE["Cascade Purge + Tombstones"]
    end

    subgraph P1["Phase 2 · Tru cot 1: Personal Intellectual Memory"]
        CLAIMS["Knowledge Claims & Stances"]
        REVS["Belief & Note Revision Timeline"]
        CTX["Acquisition Contexts"]
        UGRAPH["Unified Knowledge Graph"]
    end

    subgraph P3["Phase 3 · Tru cot 3: Longitudinal Learner Model"]
        LMSOCK["src/core/learner-model\n(learnerModelRegistry)"]
        ENG2["Engine v2: Graph-Bayesian Prerequisite\n+ Cross-Course Canonical + Error Taxonomy"]
        REPLAY["Offline Replay & Research Harness"]
    end

    subgraph P4["Phase 4 · Tru cot 4: Cognitive Augmentation"]
        EPART["Epistemic Partner\n(/critique, /assumptions, /steelman, /contradictions)"]
        BADGE["Epistemic Badges\n(Fact | Inference | Speculation | Limit)"]
        INDEP["Cognitive Independence Index"]
    end

    subgraph P2["Phase 5 · Tru cot 2: Knowledge Mastery v2"]
        BLOOM["Higher-Order Bloom\n(Analyze -> Evaluate -> Create)"]
        LAB["Personal Efficacy Lab\n(Method Lift + N-of-1 Self-Experiments)"]
    end

    P5 --> P1
    P1 --> P3
    P1 --> P4
    P3 --> P4
    P3 --> P2
    P4 --> P2
```

---

## 4. Lộ trình 6 Phase Chi tiết

### Phase 1 — Trụ cột 5: Quyền sở hữu Tri thức, Provenance & Privacy Boundary
- **Core Socket (`src/core/sovereignty/index.ts`):** `ProvenanceOrigin`, `PrivacyScope`, `sovereigntyExporterRegistry` cho phép các Phase 2–5 tự động cắm thêm mục dữ liệu vào gói mở `pwkb-v1`.
- **Schema (`src/db/schema/sovereignty.ts` + cột mở rộng):** `sovereignty_exports`, `data_purge_logs`, `privacy_mode` trên `documents` / `notes` / `courses`, `provenance_origin` & `provenance_json` trên `documents` / `notes` / `highlights` / `feynman_checks` / `concepts` / `concept_edges` / `misconceptions`.
- **Feature Slice (`src/features/sovereignty/`):**
  - **Privacy Guard:** Chặn gọi Cloud AI ở `resolveAiTaskRuntime` khi ngữ cảnh chứa thực thể `local_only` (chỉ cho phép endpoint loopback cục bộ như Ollama/LM Studio/vLLM).
  - **Open Knowledge Bundle (`pwkb-v1`):** Xuất/xác minh SHA-256/nhập gói tri thức chuẩn mở ra thư mục cục bộ (không bị giới hạn 64MB), kèm `SCHEMA.md` tự giải thích.
  - **Cascade Purge:** Xóa triệt để khỏi SQLite, FTS5, `sqlite-vec`, `ai_request_logs`, tệp đĩa và tùy chọn `VACUUM`, chỉ giữ hash ẩn danh trong `data_purge_logs`.
- **API & UI:** `/api/sovereignty/{bundle,privacy,purge}`, `SovereigntyWorkspaceCard` trong `/settings`, `ProvenanceBadge`, song ngữ `vi` + `en`, và `evals/suites/sovereignty.eval.ts`.

### Phase 2 — Trụ cột 1: Bộ nhớ Trí tuệ Cá nhân
- **Schema (`src/db/schema/memory.ts`):** `acquisition_contexts`, `knowledge_claims`, `claim_revisions` (append-only), `note_revisions`, `knowledge_edges` (`supports | contradicts | refines | supersedes | inspired_by | evidence_for`).
- **Feature Slice (`src/features/memory/`):** Quản lý quan điểm cá nhân, lịch sử đổi nhận thức & sửa sai, lịch sử phiên bản ghi chú (diff & restore), đồ thị tri thức hợp nhất nối Document ↔ Note ↔ Concept ↔ Claim, tự động xuất vào `pwkb-v1` qua `sovereigntyExporterRegistry`.

### Phase 3 — Trụ cột 3: Mô hình Người học Dài hạn Pluggable & Research Harness
- **Core Socket (`src/core/learner-model/index.ts`):** `learnerModelRegistry` tách rời hoàn toàn thuật toán suy luận khỏi UI.
- **Engine v2 (`src/features/concepts/engines/graph-bayesian-engine.ts`):** FSRS-DSR + lan truyền xác suất đồ thị tiền đề (*Root-Cause Prerequisite Gap*) + `canonical_concepts` xuyên khóa học/nhiều năm + phân loại lỗi tư duy hệ thống (*Recurring Error Taxonomy*) + năng lực chuyển giao gần/xa (*Near vs Far Transfer*).
- **Research Replay & Benchmark Harness:** Xuất chuỗi sự kiện ẩn danh (`anonymized-events.jsonl`), trình mô phỏng học sinh tổng hợp và so sánh định lượng AUC/Brier/ECE giữa các engine (v1 Heuristic vs v2 Graph-Bayesian vs BKT/IRT/DKT cắm ngoài).

### Phase 4 — Trụ cột 4: Hỗ trợ Tư duy Độc lập (Cognitive Augmentation)
- **Feature Slice (`src/features/epistemic/`):** Tích hợp vào `slashCommandRegistry` & `aiTaskRegistry` với 5 công cụ phản biện (`/critique`, `/assumptions`, `/steelman`, `/contradictions`, `selfExplainPrompt`).
- **Epistemic Separation:** Tách nhãn nhận thức trong `RichMarkdown` (`[Fact]`, `[Inference]`, `[Speculation]`, `[Limit]`).
- **Cross-Memory Contradiction Check:** Tự động đối chiếu ghi chú/lập luận mới với `knowledge_claims` và nguồn gốc cũ, cho phép chuyển xung đột thành bản ghi `claim_revisions` 1 chạm.
- **Cognitive Independence Index:** Đo tỷ lệ *Think-First* so với *AI Offload* minh bạch trên Dashboard và trong phiên học.

### Phase 5 — Trụ cột 2: Bloom Bậc cao & Personal Learning-Efficacy Lab
- **Schema:** Bổ sung `method_tag` & `bloom_stage` trên `learning_evidence_events`, thêm `learning_experiments` (N-of-1 Self-Experiments) và `higher_order_submissions`.
- **Higher-Order Bloom (Bậc 5–7):** Bài tập **Phân tích** (đối chiếu đa nguồn), **Đánh giá** (thẩm định lỗi tinh vi & bảo vệ lập luận), **Sáng tạo** (tổng hợp đa khái niệm + tự chấm rubric trước khi AI phản biện, lưu thành Knowledge Artifact).
- **Personal Efficacy Lab:** Thống kê Retention/Transfer Lift theo từng phương pháp + thử nghiệm N-of-1 trong 14–30 ngày + bộ eval sư phạm `evals/suites/pedagogy-v2.eval.ts`.

### Phase 6 — Quản trị Độ bền 20 Năm & Khóa Baseline
- Sao lưu định kỳ `pwkb-v1`, công cụ CLI `scripts/verify-pwkb.mjs`, bộ kiểm thử di chuyển phiên bản chéo (*cross-generation migration*), và chốt `evals/baseline.json` ở tier `standard`.
