# Terms of Use, Disclaimers & Trademark Policy

**Last Updated:** December 28, 2026  
**Copyright:** Copyright (C) 2026 `nhatvo08`  
**Vietnamese translation:** [docs/policies/TERMS.vi.md](./docs/policies/TERMS.vi.md) *(In case of any discrepancy, this English document is the canonical version.)*

---

## 1. Software License (GNU AGPL-3.0)

PageWise's source code is free and open-source software licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)**. See the full license text in [LICENSE](./LICENSE).

In plain terms (not a substitute for the legal text in `LICENSE`):
- **You may** download, run, study, modify, and redistribute PageWise's source code for personal, educational, or commercial use, provided you comply with all terms of **AGPL-3.0**.
- **Copyleft & Network Use:** If you distribute modified versions—or run a modified version of PageWise over a network for others to interact with (for example, as a hosted web service / SaaS)—you must make the corresponding modified source code publicly available under **AGPL-3.0**.
- **Third-Party Components:** AGPL-3.0 applies to PageWise's original code. Third-party npm dependencies, fonts, and shape/icon libraries remain under their respective upstream licenses and trademark rights, as documented in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).

---

## 2. Important Disclaimers (AI, Content & Local Security)

### 2.1 No Warranty ("AS IS")
As stated in Sections 15–16 of the GNU AGPL-3.0, PageWise is provided **"AS IS"** without warranty of any kind, express or implied, including but not limited to merchantability, fitness for a particular purpose, data integrity, or non-infringement. You are responsible for maintaining regular backups of your `./data/` directory.

### 2.2 AI-Generated Output Disclaimer
PageWise can connect to third-party or local Large Language Models (LLMs) to generate explanations, summaries, citations, flashcards, quizzes, study plans, diagrams, and Office artifacts (`.docx`, `.xlsx`, `.pptx`).
- **Verify important information:** AI models can hallucinate, omit context, misread equations/tables, or produce inaccurate outputs.
- **Not professional advice:** AI outputs are for personal study assistance only and do **not** constitute medical, legal, financial, engineering, or official academic grading advice.
- **Third-party AI billing & terms:** When using cloud AI APIs (OpenAI, Google Gemini, Anthropic, etc.), you are solely responsible for your API usage fees, rate limits, and compliance with your chosen AI provider's terms of service.

### 2.3 User Responsibility for Imported Content & Copyright
PageWise and the PageWise Web Clipper are general-purpose personal study and archiving tools.
- You are solely responsible for ensuring that you have the legal right (e.g., ownership, license, or applicable fair use / personal study exceptions under your local laws) to import, archive, transcribe, or process any PDF, e-book, Office document, web page, social post, or YouTube video you load into PageWise.
- You must respect the terms of service and copyright notices of third-party websites and content creators. PageWise does not endorse or facilitate copyright infringement or unauthorized redistribution of copyrighted works.

### 2.4 Local Security, LAN Sharing & Third-Party Plugins / MCP
- **Keep `data/.secret` private:** Never commit `./data/`, `./data/pagewise.db`, or `./data/.secret` to public repositories or share them with untrusted parties.
- **LAN Exposure (`PAGEWISE_HOST=0.0.0.0`):** PageWise is designed primarily for `127.0.0.1` (localhost). If you expose it on a LAN, you must configure `PAGEWISE_BASIC_AUTH_USER` and `PAGEWISE_BASIC_AUTH_PASS` (and TLS/HTTPS on untrusted networks) and should **not** expose the raw local server directly to the public Internet.
- **Third-Party Plugins & MCP Servers:** Installing community or third-party Chat Plugins / MCP servers grants them capabilities within your local environment. Only install plugins from sources you trust.

---

## 3. Trademark & Brand Policy

While PageWise's source code is licensed under **AGPL-3.0**, the **AGPL-3.0 license does not grant you trademark rights** to the **"PageWise"** name, logo (`public/pagewise-*.png`), or official brand identity.

This policy protects users from confusion, impersonation, and malicious clones—especially on GitHub, desktop download sites, and browser extension stores (Chrome Web Store, Edge Add-ons, Firefox Add-ons).

### 3.1 What You MAY Do (Fair / Nominative Use)
Without asking permission, you may:
- Truthfully refer to "PageWise" when discussing, reviewing, writing tutorials about, or linking to the official project (`https://github.com/nhatvo08/PageWise`).
- State clearly that your fork or derivative project is *"based on PageWise"* or *"forked from PageWise"* (as required for attribution under AGPL-3.0), provided your project has its own distinct name and logo.
- Describe a compatible plugin or integration as *"for PageWise"* (e.g., *"Anki Sync Plugin for PageWise"*), as long as it does not imply official endorsement.

### 3.2 What You MUST NOT Do Without Written Permission
- **Do not publish forks or modified builds under the name "PageWise"** (or confusingly similar names) or using the official PageWise logo/icon. If you distribute a fork, hosted service, desktop installer, or modified browser extension, you **must rebrand it** with your own name and icon.
- **Do not publish unofficial copies of PageWise Web Clipper** to the Chrome Web Store, Microsoft Edge Add-ons, Firefox Add-ons, or other app stores using the "PageWise" name or logo.
- **Do not imply official affiliation, sponsorship, or endorsement** by `nhatvo08` or the PageWise project.

### 3.3 Requesting Permission or Reporting Impersonation
If you have questions about trademark usage or wish to report an unauthorized/impersonating build or extension listing:
- **GitHub Issues:** [https://github.com/nhatvo08/PageWise/issues](https://github.com/nhatvo08/PageWise/issues)
- **Contact Email:** `[your-contact-email@example.com]` *(replace with maintainer email before store publication)*
