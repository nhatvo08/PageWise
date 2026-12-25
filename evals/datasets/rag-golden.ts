export interface RagGoldenLesson {
  title: string;
  body: string;
}

export interface RagGoldenQuery {
  id: string;
  query: string;
  /** Index into RAG_GOLDEN_LESSONS, or null for unanswerable / negative query. */
  expectedLessonIndex: number | null;
  expectedSubstring?: string;
}

/**
 * Bilingual (Vietnamese + English) deterministic RAG benchmark corpus.
 * Covers Vietnamese diacritics, technical English, disambiguation pairs,
 * OCR noise, and out-of-corpus negative queries.
 */
export const RAG_GOLDEN_LESSONS: RagGoldenLesson[] = [
  {
    title: "Động năng và thế năng",
    body: "Động năng của một vật phụ thuộc trực tiếp vào khối lượng và bình phương vận tốc theo công thức Wd = 1/2 m v^2.",
  },
  {
    title: "Quá trình quang hợp",
    body: "Quang hợp ở thực vật sử dụng sắc tố diệp lục để chuyển hóa năng lượng ánh sáng mặt trời thành năng lượng hóa học trong glucose.",
  },
  {
    title: "Cellular Respiration",
    body: "Mitochondria synthesize ATP molecules during oxidative phosphorylation inside eukaryotic cells.",
  },
  {
    title: "Kinematics Velocity",
    body: "Velocity is a vector quantity combining both the speed and direction of a moving rigid body.",
  },
  {
    title: "Scanned Circuit Diagram",
    body: "OCR n0ise disrupts the printed resistor label on this scanned circuit diagram near node R7.",
  },
  {
    title: "Sleep and Memory",
    body: "Memory consolidation transfers short-term hippocampal traces into long-term neocortical storage during deep sleep cycles.",
  },
  {
    title: "Heap Memory Allocation",
    body: "Memory allocation in systems programming reserves dynamic heap storage blocks via malloc or custom arena allocators.",
  },
  {
    title: "Database Replication",
    body: "Primary-replica database replication streams write-ahead log records across multiple read-only follower servers.",
  },
  {
    title: "DNA Replication",
    body: "Semi-conservative replication of DNA strands requires helicase unwinding and DNA polymerase enzymes.",
  },
  {
    title: "Bộ nhớ đệm truy vấn",
    body: "Bộ nhớ đệm lưu tạm kết quả truy vấn thường xuyên trong RAM nhằm giảm độ trễ đọc đĩa cho hệ quản trị cơ sở dữ liệu.",
  },
  {
    title: "Spaced Repetition FSRS",
    body: "Free Spaced Repetition Scheduler estimates memory stability and retrievability to schedule optimal flashcard review intervals.",
  },
  {
    title: "Định lý Bayes",
    body: "Định lý Bayes tính xác suất hậu nghiệm dựa trên xác suất tiên nghiệm và hàm hợp lý của dữ liệu quan sát được.",
  },
  {
    title: "HTTP Caching Headers",
    body: "Cache-Control directives such as no-store and max-age govern whether browsers and proxies retain HTTP response payloads.",
  },
  {
    title: "Lập chỉ mục FTS5 SQLite",
    body: "SQLite FTS5 xây dựng chỉ mục đảo ngược toàn văn hỗ trợ xếp hạng BM25 cực nhanh ngay trên máy cục bộ.",
  },
  {
    title: "Vector Cosine Similarity",
    body: "Cosine similarity compares the angle between normalized embedding vectors independent of vector magnitude.",
  },
  {
    title: "Cách mạng công nghiệp lần thứ tư",
    body: "Cách mạng công nghiệp 4.0 kết hợp trí tuệ nhân tạo, vạn vật kết nối IoT và tự động hóa dữ liệu thời gian thực.",
  },
];

export const RAG_GOLDEN_QUERIES: RagGoldenQuery[] = [
  { id: "vi-no-diacritics-kinetic", query: "dong nang khoi luong van toc", expectedLessonIndex: 0, expectedSubstring: "khối lượng" },
  { id: "vi-diacritics-photosynthesis", query: "quang hợp diệp lục ánh sáng", expectedLessonIndex: 1, expectedSubstring: "diệp lục" },
  { id: "en-mitochondria-atp", query: "mitochondria synthesize ATP oxidative", expectedLessonIndex: 2, expectedSubstring: "ATP" },
  { id: "en-velocity-vector", query: "vector speed direction moving body", expectedLessonIndex: 3, expectedSubstring: "vector" },
  { id: "ocr-noise-resistor", query: "scanned circuit diagram n0ise R7", expectedLessonIndex: 4, expectedSubstring: "n0ise" },
  { id: "disambig-memory-sleep", query: "memory consolidation deep sleep cycles", expectedLessonIndex: 5, expectedSubstring: "consolidation" },
  { id: "disambig-memory-heap", query: "memory allocation dynamic heap malloc", expectedLessonIndex: 6, expectedSubstring: "heap" },
  { id: "disambig-db-replication", query: "database replication write-ahead log follower servers", expectedLessonIndex: 7, expectedSubstring: "write-ahead" },
  { id: "disambig-dna-replication", query: "DNA replication helicase polymerase enzymes", expectedLessonIndex: 8, expectedSubstring: "polymerase" },
  { id: "vi-no-diacritics-cache", query: "bo nho dem truy van RAM", expectedLessonIndex: 9, expectedSubstring: "truy vấn" },
  { id: "en-fsrs-stability", query: "FSRS memory stability retrievability flashcard", expectedLessonIndex: 10, expectedSubstring: "retrievability" },
  { id: "vi-bayes-theorem", query: "xac suat hau nghiem tien nghiem Bayes", expectedLessonIndex: 11, expectedSubstring: "Bayes" },
  { id: "en-http-cache-control", query: "Cache-Control no-store max-age HTTP", expectedLessonIndex: 12, expectedSubstring: "no-store" },
  { id: "vi-sqlite-fts5-bm25", query: "SQLite FTS5 chi muc dao nguoc BM25", expectedLessonIndex: 13, expectedSubstring: "BM25" },
  { id: "en-cosine-embedding", query: "cosine similarity angle embedding vectors", expectedLessonIndex: 14, expectedSubstring: "Cosine" },
  { id: "vi-industry-40", query: "cach mang cong nghiep 4.0 IoT tu dong hoa", expectedLessonIndex: 15, expectedSubstring: "IoT" },
  { id: "negative-out-of-corpus-1", query: "xylophonium hyperwarp antimatter reactor", expectedLessonIndex: null },
  { id: "negative-out-of-corpus-2", query: "quarzitron galactic taxonomy protocol", expectedLessonIndex: null },
];
