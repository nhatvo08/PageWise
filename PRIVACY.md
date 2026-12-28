# Privacy Policy

**Last Updated:** December 28, 2026  
**Applies to:** PageWise Local Application (source & future standalone desktop installers), PageWise Web Clipper (Browser Extension), and the Official PageWise Landing Page (`https://pagewiselandingpage.vercel.app`)  
**Vietnamese translation:** [docs/policies/PRIVACY.vi.md](./docs/policies/PRIVACY.vi.md) *(In case of any discrepancy, this English document is the canonical version.)*

---

## 1. Core Commitment: Local-First & Zero Telemetry

PageWise is designed from the ground up as a **Local-First** study workspace.

- **No accounts required:** You do not need to create an account or sign in to use PageWise.
- **No developer backend:** PageWise does not operate any cloud server that stores, syncs, or processes your documents, notes, flashcards, chat history, or API keys.
- **Zero telemetry in the App and Web Clipper:** Neither the PageWise application nor the PageWise Web Clipper collects analytics, usage metrics, crash reports, advertising identifiers, or behavioral tracking data.
- **No sale or sharing of data:** Because we do not collect your personal study data, we never sell, rent, or transfer it to third parties.

---

## 2. Data Stored Locally on Your Device

All study data stays on your own computer under your direct control:

| Location | What Is Stored | Purpose |
| :--- | :--- | :--- |
| `PAGEWISE_DATA_DIR` (default: `./data/`) | `pagewise.db` (SQLite + FTS5 + `sqlite-vec`), uploaded/imported documents, clipped media, and exported backups | Stores your library, courses, notes, Canvas diagrams, flashcards (FSRS), quizzes, chat sessions, and embeddings locally |
| `./data/.secret` (or `PAGEWISE_SECRET` env var) | Local encryption key (32+ chars) | Encrypts AI provider API keys stored in SQLite |
| Browser `localStorage` (on your local origin) | UI preferences (`pw_theme`, `pw_locale`, `pw_typography`, `pw_split_layout_v1`) | Remembers theme, language, typography, and split-pane layout |
| Web Clipper `chrome.storage.local` | `pwServerUrl` (default `http://localhost:3000`) and optional `pwClipperToken` | Connects the browser extension only to your configured PageWise instance |

---

## 3. User-Initiated External Network Connections

PageWise works offline for reading, note-taking, Canvas diagramming, and FSRS flashcard review. External network connections occur **only** when you explicitly configure or trigger one of the following features:

1. **AI Providers (Bring Your Own Key — BYOK):**  
   If you configure a cloud AI provider (such as Google Gemini, OpenAI, Anthropic, or a custom OpenAI-compatible API endpoint), PageWise sends your prompts and relevant local context (document excerpts, RAG chunks, notes, or selected images/PDF pages) directly from your machine to that provider. Those requests are governed by your chosen provider's privacy policy and terms. If you connect a local model runtime (such as Ollama or LM Studio on `localhost`), AI traffic stays on your device.
2. **Web, YouTube & URL Ingestion / Web Search:**  
   When you import a web page, arXiv paper, or YouTube URL (or explicitly enable web search tools), your machine connects directly to those target websites/services to retrieve the requested content.
3. **First-Run Runtime Bootstrapping:**  
   - The one-click launchers (`start.bat`, `start.command`, `start.sh`) may download a portable **Node.js 24 LTS** binary from `nodejs.org` (verified via SHA-256 checksum) into `.pagewise/` if a compatible Node.js runtime is not installed.
   - Installing dependencies (`npm install`) fetches open-source packages from the npm registry.
   - Running `npm run browser:install` downloads Playwright's Chromium headless shell for client-rendered web page capture.
4. **User-Installed Chat Plugins & MCP Servers:**  
   If you install or connect third-party Chat Plugins or Model Context Protocol (MCP) servers, any data routed to those tools is controlled by you and subject to those third-party tools' own policies.
5. **Optional Local Network (LAN) Access:**  
   By default, PageWise binds only to `127.0.0.1` (localhost). If you manually set `PAGEWISE_HOST=0.0.0.0`, PageWise becomes reachable on your local network. You are solely responsible for securing LAN access (including setting `PAGEWISE_BASIC_AUTH_USER` / `PAGEWISE_BASIC_AUTH_PASS` and HTTPS where appropriate).

---

## 4. PageWise Web Clipper (Browser Extension) Privacy & Permissions

This section applies to the **PageWise Web Clipper (Manifest V3)** distributed via GitHub, Chrome Web Store, Microsoft Edge Add-ons, or Firefox Add-ons.

### 4.1 What the Extension Accesses & When
- The extension operates **strictly on demand** — only when you click the PageWise toolbar icon, trigger a clip action, or click **"Save selection to PageWise"** in the right-click context menu.
- It does **not** run background browsing surveillance, does **not** track your browsing history, and does **not** transmit data to any server owned or operated by the PageWise developer.
- Clipped content (page URL, title, selected text, article/post DOM, or user-requested images) is transmitted **exclusively** via HTTP `POST` (with redirects disabled) to `<pwServerUrl>/api/clipper` — your own local PageWise server (`http://localhost:3000` by default).

### 4.2 Permission Justification

| Permission | Why It Is Needed |
| :--- | :--- |
| `activeTab` | Grants temporary access to the currently active tab **only** when you explicitly invoke the extension to clip an article, selection, or YouTube lecture. |
| `scripting` | Injects the on-demand content extractor into the active tab after you trigger a clip (e.g., to pick a single post, expand comments, or archive visible images offline). |
| `storage` | Saves your local PageWise server URL (`pwServerUrl`) and optional authentication token (`pwClipperToken`) in `chrome.storage.local` within your browser profile. |
| `contextMenus` | Adds the right-click **"Save selection to PageWise"** menu item for saving highlighted text directly to your local Notes vault. |
| `host_permissions` (`http://localhost:*/*`, `http://127.0.0.1:*/*`) | Allows the extension to deliver clipped content to your local PageWise instance. |
| `optional_host_permissions` (`http://*/*`, `https://*/*`) | Requested **only if you explicitly grant permission** to connect to a custom PageWise server on your trusted LAN or fetch embedded images for offline archiving. |

### 4.3 Browser Store Limited Use Compliance
The PageWise Web Clipper's use of information received from browser APIs adheres strictly to the **Chrome Web Store User Data Policy**, including the **Limited Use** requirements:
- Data is used solely to provide the user-facing web clipping feature to your own PageWise instance.
- Data is never transferred to third parties, never used for personalized advertising, never used to determine creditworthiness or for lending purposes, and never used to train generalized AI/ML models by the developer.

---

## 5. Official Landing Page (`pagewiselandingpage.vercel.app`)

The official informational landing page at `https://pagewiselandingpage.vercel.app` is a static/web showcase hosted on **Vercel** and is completely separate from your local PageWise application.
- Your local PageWise documents, notes, flashcards, and API keys are **never** sent to or accessible from the landing page.
- Like standard websites, the hosting provider (Vercel) may automatically process basic server/access logs (such as IP address, browser user-agent, and request timestamps) for delivery, DDoS protection, and operational reliability under Vercel's privacy policy.

---

## 6. Future Standalone Desktop Installers

When standalone installers (EXE / DMG / AppImage) are released, the same **Local-First & Zero Telemetry** commitment applies. If an optional manual or automatic update check is introduced in a future desktop release, this policy will be updated beforehand to clearly disclose the endpoint contacted and provide an option to disable it.

---

## 7. Data Control, Backup & Deletion

Because all data lives on your device, you have full ownership and control at all times:
- **Export / Backup:** Use PageWise's built-in ZIP backup feature in **Settings** or copy your `./data/` folder.
- **Delete App Data:** Stop PageWise and delete the `./data/` directory (and clear browser site data for `localhost`).
- **Delete Extension Data:** Remove/uninstall the PageWise Web Clipper from your browser, which deletes its `chrome.storage.local` settings (`pwServerUrl`, `pwClipperToken`).

---

## 8. Children's Privacy

PageWise is a local software tool and does not knowingly collect personal information from anyone, including children under 13 (or the applicable age of digital consent in your jurisdiction). Parents, guardians, and educators should review the privacy policies of any third-party cloud AI providers they choose to connect.

---

## 9. Changes to This Policy & Contact

We may update this Privacy Policy as PageWise evolves (for example, when desktop installers or new optional integrations are added). Material changes will be reflected by updating the "Last Updated" date at the top of this file and noted in release notes.

For privacy questions or browser store compliance inquiries:
- **GitHub Issues:** [https://github.com/nhatvo08/PageWise/issues](https://github.com/nhatvo08/PageWise/issues)
- **Contact Email:** `[your-contact-email@example.com]` *(replace with maintainer email before store publication)*
