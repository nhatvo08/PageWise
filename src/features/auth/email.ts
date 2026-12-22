import net from "node:net";
import tls from "node:tls";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export type EmailDeliveryResult =
  | { delivered: true; provider: "resend" | "smtp" }
  | { delivered: false; provider: "console" };

export function isEmailDeliveryConfigured(): boolean {
  const hasResend = Boolean(
    process.env.RESEND_API_KEY?.trim() && process.env.PAGEWISE_EMAIL_FROM?.trim()
  );
  const hasSmtp = Boolean(
    process.env.SMTP_HOST?.trim() && process.env.PAGEWISE_EMAIL_FROM?.trim()
  );
  return hasResend || hasSmtp;
}

async function sendViaResend(msg: EmailMessage): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY!.trim();
  const from = process.env.PAGEWISE_EMAIL_FROM!.trim();
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [msg.to],
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Resend API failed (${response.status}): ${detail.slice(0, 200)}`);
  }
}

function escapeSmtpData(value: string): string {
  return value.replace(/\r?\n/g, "\r\n").replace(/^\./gm, "..");
}

function readSmtpResponse(socket: net.Socket | tls.TLSSocket): Promise<{ code: number; text: string }> {
  return new Promise((resolve, reject) => {
    let buffer = "";
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split("\r\n");
      for (const line of lines) {
        if (/^\d{3} /.test(line)) {
          cleanup();
          resolve({ code: Number(line.slice(0, 3)), text: buffer });
          return;
        }
      }
    };
    const onError = (err: Error) => {
      cleanup();
      reject(err);
    };
    const onClose = () => {
      cleanup();
      reject(new Error("SMTP connection closed unexpectedly"));
    };
    const cleanup = () => {
      socket.off("data", onData);
      socket.off("error", onError);
      socket.off("close", onClose);
    };
    socket.on("data", onData);
    socket.on("error", onError);
    socket.on("close", onClose);
  });
}

async function smtpCommand(
  socket: net.Socket | tls.TLSSocket,
  command: string,
  expectedCodes: number[]
) {
  socket.write(`${command}\r\n`);
  const res = await readSmtpResponse(socket);
  if (!expectedCodes.includes(res.code)) {
    throw new Error(`SMTP command failed (${res.code}): ${res.text.trim().slice(0, 200)}`);
  }
  return res;
}

function extractAddress(from: string): string {
  const match = /<([^>]+)>/.exec(from);
  return (match?.[1] || from).trim();
}

async function sendViaSmtp(msg: EmailMessage): Promise<void> {
  const host = process.env.SMTP_HOST!.trim();
  const port = Number(process.env.SMTP_PORT || "587");
  const user = process.env.SMTP_USER?.trim() || "";
  const pass = process.env.SMTP_PASS || "";
  const from = process.env.PAGEWISE_EMAIL_FROM!.trim();
  const implicitTls = process.env.SMTP_SECURE === "true" || port === 465;

  let socket: net.Socket | tls.TLSSocket = implicitTls
    ? tls.connect({ host, port, servername: host })
    : net.connect({ host, port });

  socket.setTimeout(15_000, () => socket.destroy(new Error("SMTP timeout")));

  try {
    await new Promise<void>((resolve, reject) => {
      socket.once(implicitTls ? "secureConnect" : "connect", () => resolve());
      socket.once("error", reject);
    });
    await readSmtpResponse(socket);
    const ehlo = await smtpCommand(socket, "EHLO pagewise.local", [250]);

    if (!implicitTls && !/STARTTLS/i.test(ehlo.text)) throw new Error("SMTP requires TLS");
    if (!implicitTls) {
      await smtpCommand(socket, "STARTTLS", [220]);
      socket = tls.connect({ socket, servername: host });
      await new Promise<void>((resolve, reject) => {
        socket.once("secureConnect", () => resolve());
        socket.once("error", reject);
      });
      await smtpCommand(socket, "EHLO pagewise.local", [250]);
    }

    if (user && pass) {
      const authPayload = Buffer.from(`\0${user}\0${pass}`).toString("base64");
      await smtpCommand(socket, `AUTH PLAIN ${authPayload}`, [235]);
    }

    await smtpCommand(socket, `MAIL FROM:<${extractAddress(from)}>`, [250]);
    await smtpCommand(socket, `RCPT TO:<${msg.to}>`, [250, 251]);
    await smtpCommand(socket, "DATA", [354]);

    const boundary = `pw-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const mime = [
      `From: ${from}`,
      `To: <${msg.to}>`,
      `Subject: =?UTF-8?B?${Buffer.from(msg.subject, "utf8").toString("base64")}?=`,
      `MIME-Version: 1.0`,
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      ``,
      `--${boundary}`,
      `Content-Type: text/plain; charset="UTF-8"`,
      ``,
      escapeSmtpData(msg.text),
      ``,
      `--${boundary}`,
      `Content-Type: text/html; charset="UTF-8"`,
      ``,
      escapeSmtpData(msg.html),
      ``,
      `--${boundary}--`,
      `.`,
    ].join("\r\n");

    socket.write(`${mime}\r\n`);
    const dataRes = await readSmtpResponse(socket);
    if (dataRes.code !== 250) {
      throw new Error(`SMTP DATA rejected (${dataRes.code}): ${dataRes.text.trim().slice(0, 200)}`);
    }
    await smtpCommand(socket, "QUIT", [221]).catch(() => {});
  } finally {
    socket.destroy();
  }
}

export async function sendAuthEmail(msg: EmailMessage): Promise<EmailDeliveryResult> {
  if (process.env.RESEND_API_KEY?.trim() && process.env.PAGEWISE_EMAIL_FROM?.trim()) {
    await sendViaResend(msg);
    return { delivered: true, provider: "resend" };
  }
  if (process.env.SMTP_HOST?.trim() && process.env.PAGEWISE_EMAIL_FROM?.trim()) {
    await sendViaSmtp(msg);
    return { delivered: true, provider: "smtp" };
  }
  if (process.env.NODE_ENV === "development" && process.env.PAGEWISE_PUBLIC !== "1") {
    console.info(`[PageWise Auth Email - console fallback]\nTo: ${msg.to}\nSubject: ${msg.subject}\n${msg.text}`);
  }
  return { delivered: false, provider: "console" };
}

export function renderEmailTemplate(params: {
  title: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
  footer: string;
}): { text: string; html: string } {
  const safe = (v: string) =>
    v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const text = `${params.title}\n\n${params.body}\n\n${params.ctaLabel}: ${params.ctaUrl}\n\n${params.footer}`;
  const html = `<!doctype html><html><body style="font-family:system-ui,-apple-system,sans-serif;background:#0b0d11;color:#f3f4f6;padding:32px">
  <div style="max-width:480px;margin:0 auto;background:#141821;border:1px solid #262c38;border-radius:12px;padding:28px">
    <h1 style="margin:0 0 12px;font-size:20px;font-weight:600;color:#ffffff">${safe(params.title)}</h1>
    <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#cbd5e1">${safe(params.body)}</p>
    <a href="${safe(params.ctaUrl)}" style="display:inline-block;background:#6366f1;color:#ffffff;text-decoration:none;padding:11px 20px;border-radius:8px;font-size:14px;font-weight:600">${safe(params.ctaLabel)}</a>
    <p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#94a3b8">${safe(params.footer)}</p>
  </div></body></html>`;
  return { text, html };
}
