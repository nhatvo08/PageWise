import { section, labels, choices } from "../feature-fields";

export const sandbox = section(
  "sandbox",
  "chat",
  58,
  labels(
    "Sandbox thực thi & Lập trình",
    "Code & Data Sandbox",
    "Cấu hình môi trường chạy mã (Python, JS/TS, Web Preview, SQL và Local Runtime) dùng chung cho AI Chat và người dùng.",
    "Configure code execution environments (Python, JS/TS, Web Preview, SQL, and Local Runtime) shared by AI Chat and users."
  ),
  {
    sandboxDefaultRuntime: {
      ...labels(
        "Môi trường chạy mặc định",
        "Default execution runtime",
        "Ưu tiên Local Python Native (nhanh như IDE cài trên máy) khi chạy local, tự động lùi về Pyodide WASM trình duyệt khi ở chế độ cloud hoặc chưa cài Python.",
        "Prefer Native Local Python (native IDE speed) on local installs, automatically falling back to browser Pyodide WASM in cloud mode or when Python is unavailable."
      ),
      valueType: "enum",
      defaultValue: "local",
      enumOptions: choices(
        ["local", "Local Python Native (Mặc định local)", "Local Native Python (Local default)"],
        ["browser", "Trình duyệt cô lập (Pyodide WASM)", "Isolated Browser (Pyodide WASM)"]
      ),
    },
    sandboxStrictOffline: {
      ...labels(
        "Chế độ Strict Offline / Chặn mạng trình duyệt",
        "Strict Offline / No-Network Browser Mode",
        "Chặn toàn bộ tải CDN và truy cập mạng trong Web Preview & Browser Sandbox (chỉ chạy mã thuần ngoại tuyến).",
        "Block external CDN loads and network calls in Web Preview & Browser Sandbox (strict offline CSP)."
      ),
      valueType: "boolean",
      defaultValue: false,
    },
    sandboxEnableLocalRuntime: {
      ...labels(
        "Cho phép Local Runtime (Native Python Kernel / Node / Shell)",
        "Enable Local Runtime (Native Python Kernel / Node / Shell)",
        "Chỉ hoạt động trên máy chạy local (tự khóa cứng ở chế độ public/cloud). Chạy Python daemon nền & lệnh trong thư mục cô lập theo phiên; AI chạy shell vẫn cần phê duyệt.",
        "Local installations only (hard-disabled in public/cloud mode). Runs persistent Python kernel & commands in an isolated per-session folder; AI shell commands still require approval."
      ),
      valueType: "boolean",
      defaultValue: true,
      tier: "advanced",
    },
    sandboxLocalTimeoutSec: {
      ...labels(
        "Giới hạn thời gian lệnh Local (giây)",
        "Local command timeout (seconds)",
        "Tự động hủy tiến trình nếu chạy vượt quá thời gian cho phép.",
        "Automatically terminate local sandbox processes that exceed this duration."
      ),
      valueType: "number",
      defaultValue: 60,
      min: 5,
      max: 300,
      tier: "advanced",
    },
    sandboxKernelIdleMinutes: {
      ...labels(
        "Thời gian giữ Kernel Python chạy nền (phút)",
        "Persistent Python kernel idle TTL (minutes)",
        "Tự giải phóng tiến trình Python chạy nền sau khoảng thời gian không hoạt động để tiết kiệm RAM.",
        "Automatically recycle idle persistent Python kernel daemons after this inactivity window to free RAM."
      ),
      valueType: "number",
      defaultValue: 20,
      min: 5,
      max: 120,
      tier: "advanced",
    },
    sandboxLocalAllowNetwork: {
      ...labels(
        "Cho phép mạng ngoài trong Local Runtime (uv / pip / API)",
        "Allow outbound network in Local Runtime (uv / pip / API)",
        "Cho phép cài thư viện nhanh qua uv/pip và gọi mạng trong sandbox local. Tắt nếu muốn cô lập mạng tuyệt đối.",
        "Allow fast package installs via uv/pip and outbound requests in local sandbox. Disable for strict network isolation."
      ),
      valueType: "boolean",
      defaultValue: true,
      tier: "advanced",
    },
    sandboxAutoOpenOnRun: {
      ...labels(
        "Tự mở bảng Sandbox khi AI chạy mã",
        "Auto-open Sandbox panel on AI run",
        "Tự động mở Sandbox Workbench khi AI tạo/chỉnh sửa dự án hoặc chạy Live Preview.",
        "Automatically open the Sandbox Workbench when AI writes project files or launches Live Preview."
      ),
      valueType: "boolean",
      defaultValue: true,
    },
  }
);
