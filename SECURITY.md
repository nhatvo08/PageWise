# Security Policy

**Last Updated:** December 28, 2026  
**Vietnamese translation:** [docs/policies/SECURITY.vi.md](./docs/policies/SECURITY.vi.md) *(In case of any discrepancy, this English document is the canonical version.)*

---

## 1. Supported Versions

Security fixes are maintained on the latest release and the `main` branch of `github.com/nhatvo08/PageWise`, including the bundled **PageWise Web Clipper** in `extensions/pagewise-clipper/`.

| Component | Supported |
| :--- | :--- |
| Latest `main` / latest tagged release | Yes |
| PageWise Web Clipper (latest version in `extensions/pagewise-clipper/`) | Yes |
| Older commits / modified third-party forks | No |

---

## 2. Reporting a Vulnerability

**Please do NOT open a public GitHub Issue for security vulnerabilities.** Publicly posting exploit details before a fix is available can put self-hosted and LAN users at risk.

Instead, report vulnerabilities privately through either of the following channels:

1. **GitHub Private Vulnerability Reporting (Preferred):**  
   Go to the repository's **Security** tab → **Advisories** → **Report a vulnerability**:  
   [https://github.com/nhatvo08/PageWise/security/advisories/new](https://github.com/nhatvo08/PageWise/security/advisories/new)
2. **Direct Security Contact Email:**  
   `[your-contact-email@example.com]` *(replace with maintainer email before public launch)*  
   Use a clear subject line such as `[SECURITY] PageWise: <short summary>`.

### What to Include in Your Report
- Affected component (e.g., Next.js API route, Web Clipper MV3, SSRF/URL ingestion, Markdown/HTML/SVG sanitizer, SQLite/upload path handling, Basic Auth / LAN mode, or startup script).
- Clear steps to reproduce (or a minimal proof-of-concept).
- Impact assessment (what an attacker could read, write, or execute).
- Any suggested remediation, if known.

### Response Expectations
PageWise is maintained as an independent project, so response times are best-effort:
- **Acknowledgment:** Within **3–7 days**.
- **Triage & Fix:** Critical/high-severity issues (such as RCE, arbitrary file read/write, SSRF bypass, XSS in rendered documents/notes, or secret disclosure) are prioritized first.
- **Coordinated Disclosure:** We will work with you to verify the fix before publishing a security advisory and crediting you (unless you prefer to remain anonymous).

---

## 3. Security Scope & Threat Model

PageWise is a **Local-First single-user application** running on the user's machine (`127.0.0.1` by default).

### In Scope
- **Arbitrary file read/write / path traversal** in upload handling, backup/restore ZIP, or media path resolution.
- **Cross-Site Scripting (XSS)** or HTML/SVG/Mermaid injection when rendering untrusted PDFs, EPUBs, DOCX, Markdown, clipped web pages, or AI responses.
- **SSRF / unsafe external fetch** bypassing `src/lib/security/safe-fetch.ts` or `url-guard.ts`.
- **CSRF / origin bypass** or **Web Clipper token bypass** on `/api/clipper` or state-changing API routes.
- **Authentication bypass** when `PAGEWISE_BASIC_AUTH_USER` and `PAGEWISE_BASIC_AUTH_PASS` are configured for LAN access.
- **Leakage of encrypted AI API keys** or `data/.secret` through API responses, logs, or backups.
- **Command injection** in startup/bootstrap scripts or local tooling integrations.

### Out of Scope
- Physical or local OS-level compromise of the user's own computer (if an attacker already has shell access as your OS user, they can already read `./data/`).
- Exposing PageWise directly to the public Internet without Basic Auth, reverse proxy, or HTTPS (explicitly warned against in `README.md` and `TERMS.md`).
- Vulnerabilities in third-party cloud AI providers or third-party Chat Plugins / MCP servers installed by the user.
- Denial of service caused solely by importing extremely large malicious files locally by the machine's own owner (unless it triggers memory corruption or crashes in a remotely exploitable path).

---

## 4. Security Best Practices for Users

1. **Keep the default host (`PAGEWISE_HOST=127.0.0.1`)** unless you specifically need access from another device on a trusted Wi-Fi/LAN.
2. **When enabling LAN mode (`PAGEWISE_HOST=0.0.0.0`):** Always set strong `PAGEWISE_BASIC_AUTH_USER` and `PAGEWISE_BASIC_AUTH_PASS` values, and place PageWise behind HTTPS (e.g., a local reverse proxy or Tailscale/VPN) rather than exposing port `3000` directly to the Internet.
3. **Protect your Web Clipper:** Generate a `PAGEWISE_CLIPPER_TOKEN` in **Settings → Diagnostics** and restrict `PAGEWISE_CLIPPER_ORIGINS` when appropriate.
4. **Never share or commit `./data/`:** Your `./data/` folder contains your SQLite database, uploaded documents, and `./data/.secret` encryption key.
5. **Audit third-party plugins:** Only enable external Chat Plugins or MCP servers that you understand and trust.
