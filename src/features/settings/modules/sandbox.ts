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
        "Sandbox trình duyệt an toàn (Pyodide/Worker/Iframe) hoặc ưu tiên Local Runtime khi đã bật trên máy cá nhân.",
        "Safe browser sandbox (Pyodide/Worker/Iframe) by default, or prefer Local Runtime when enabled on a local machine."
      ),
      valueType: "enum",
      defaultValue: "browser",
      enumOptions: choices(
        ["browser", "Trình duyệt cô lập (Mặc định)", "Isolated Browser (Default)"],
        ["local", "Local Runtime (Nếu đã bật)", "Local Runtime (When enabled)"]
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
        "Cho phép Local Runtime (Node / Python / Shell cục bộ)",
        "Enable Local Runtime (Node / Python / Shell)",
        "Chỉ hoạt động trên máy chạy local (tự tắt ở chế độ public/cloud). Chạy lệnh trong thư mục cô lập theo phiên và mặc định hỏi duyệt từng lệnh AI.",
        "Local installations only (auto-disabled in public/cloud mode). Runs commands in an isolated per-session folder and requires approval for AI commands."
      ),
      valueType: "boolean",
      defaultValue: false,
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
      defaultValue: 30,
      min: 5,
      max: 120,
      tier: "advanced",
    },
    sandboxLocalAllowNetwork: {
      ...labels(
        "Cho phép mạng ngoài trong Local Runtime",
        "Allow outbound network in Local Runtime",
        "Mặc định tắt để chặn lệnh cài gói/gọi mạng ngoài ý muốn. Chỉ bật khi bạn cần pip/npm hoặc gọi API công khai trong sandbox local.",
        "Disabled by default to prevent unintended network calls or installs. Enable only when you need pip/npm or public network access locally."
      ),
      valueType: "boolean",
      defaultValue: false,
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
