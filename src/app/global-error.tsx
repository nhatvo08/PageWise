"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[PageWise global error]", error);
  }, [error]);

  return (
    <html lang="vi" data-theme="dark">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          backgroundColor: "#0b0d11",
          color: "#f2f4f8",
          fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "440px",
            borderRadius: "16px",
            border: "1px solid #1c2230",
            backgroundColor: "#141821",
            padding: "24px",
            boxShadow: "0 20px 50px rgba(0, 0, 0, 0.35)",
          }}
        >
          <h1 style={{ margin: 0, fontSize: "18px", fontWeight: 600 }}>
            PageWise encountered an unexpected error
          </h1>
          <p
            style={{
              marginTop: "10px",
              fontSize: "14px",
              lineHeight: 1.6,
              color: "#98a2b3",
            }}
          >
            Đã xảy ra lỗi hệ thống ngoài ý muốn. Dữ liệu đã lưu của bạn vẫn an
            toàn. / An unexpected application error occurred. Your saved data is
            safe.
          </p>
          {error?.digest && (
            <p
              style={{
                marginTop: "8px",
                fontSize: "12px",
                fontFamily: "monospace",
                color: "#667085",
              }}
            >
              Digest: {error.digest}
            </p>
          )}
          <div
            style={{
              marginTop: "20px",
              display: "flex",
              justifyContent: "flex-end",
              gap: "10px",
            }}
          >
            <button
              type="button"
              onClick={() => {
                window.location.href = "/";
              }}
              style={{
                padding: "8px 14px",
                borderRadius: "8px",
                border: "1px solid #2b3447",
                backgroundColor: "#10131a",
                color: "#f2f4f8",
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              Trang chủ / Home
            </button>
            <button
              type="button"
              onClick={reset}
              style={{
                padding: "8px 14px",
                borderRadius: "8px",
                border: "none",
                backgroundColor: "#8db4ff",
                color: "#0b0d11",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Thử lại / Retry
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
