export const LEARNING_GOLDEN_MARKDOWN = `# Cấu trúc dữ liệu cốt lõi (Core Data Structures)

## Ngăn xếp (Stack — LIFO)
Ngăn xếp hoạt động theo nguyên tắc vào sau ra trước (Last-In First-Out). Thao tác đẩy (push) và lấy (pop) đều thực hiện ở đỉnh ngăn xếp với độ phức tạp O(1), rất phù hợp cho lịch sử hoàn tác (Undo) và call stack.

## Hàng đợi (Queue — FIFO)
Hàng đợi hoạt động theo nguyên tắc vào trước ra trước (First-In First-Out). Phần tử được thêm ở cuối hàng (enqueue) và lấy ra ở đầu hàng (dequeue), phù hợp cho lập lịch tác vụ và duyệt theo chiều rộng (BFS).
`;

export const CALIBRATION_ILLUSION_SAMPLES = [
  { confidenceLevel: 3, outcomeScore: 0.0 },
  { confidenceLevel: 3, outcomeScore: 0.1 },
  { confidenceLevel: 3, outcomeScore: 0.0 },
  { confidenceLevel: 3, outcomeScore: 0.2 },
  { confidenceLevel: 3, outcomeScore: 0.0 },
  { confidenceLevel: 3, outcomeScore: 0.1 },
];

export const CALIBRATION_ALIGNED_SAMPLES = [
  { confidenceLevel: 3, outcomeScore: 1.0 },
  { confidenceLevel: 3, outcomeScore: 0.9 },
  { confidenceLevel: 2, outcomeScore: 0.6 },
  { confidenceLevel: 1, outcomeScore: 0.25 },
  { confidenceLevel: 3, outcomeScore: 0.95 },
  { confidenceLevel: 2, outcomeScore: 0.65 },
];
