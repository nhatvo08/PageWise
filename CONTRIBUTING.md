# Contributing to PageWise

**Last Updated:** December 28, 2026  
**Vietnamese translation:** [docs/policies/CONTRIBUTING.vi.md](./docs/policies/CONTRIBUTING.vi.md) *(In case of any discrepancy, this English document is the canonical version.)*

Thank you for your interest in **PageWise**!

---

## 1. How You Can Contribute Today

Community feedback is essential to making PageWise a better local-first study workspace. You are warmly welcome to contribute via **GitHub Issues**:

- **Bug Reports:** Report crashes, broken document rendering (PDF/EPUB/PPTX/DOCX/Web/YouTube), FSRS scheduling issues, or Web Clipper bugs. Please include your OS, Node.js version, steps to reproduce, and output of `npm run doctor` (make sure to strip any private paths or secrets).
- **Feature Ideas & UX Feedback:** Suggest workflow improvements, study modes, accessibility fixes, or documentation clarifications.
- **Translation & Documentation Feedback:** Report typos, unclear instructions, or Vietnamese/English UI string issues.
- **Security Reports:** Please follow [SECURITY.md](./SECURITY.md) and report privately instead of opening a public issue.

Open an issue at: [https://github.com/nhatvo08/PageWise/issues](https://github.com/nhatvo08/PageWise/issues)

---

## 2. Current Policy on Pull Requests (Code Contributions)

At the current stage of the project, **PageWise does not accept unsolicited external Pull Requests (code contributions)**.

### Why?
- **Clean Copyright & Governance:** Retaining unified ownership of the core codebase avoids licensing and contributor-agreement complexity while the project is actively evolving.
- **Architecture & Quality Gates:** PageWise enforces strict internal feature boundaries and a 5-pillar automated eval harness (`AGENTS.md`, `evals/`).

### What If You Want to Customize PageWise?
- **Fork freely under AGPL-3.0:** Because PageWise is open source under **GNU AGPL-3.0** ([LICENSE](./LICENSE)), you are completely free to fork the repository, customize it for your own needs, or maintain your own community fork—just follow the AGPL-3.0 terms and our [Trademark Policy](./TERMS.md#3-trademark--brand-policy) (use a distinct name and logo for distributed forks).
- **Build Chat Plugins:** You can extend PageWise's AI Chat without modifying core code by creating external Chat Plugins or MCP integrations (see [docs/chat-plugins.vi.md](./docs/chat-plugins.vi.md)).
- **Share Patches in Issues:** If you find a bug and have a small diagnostic snippet or suggested fix, feel free to describe it in a GitHub Issue. (Please note that unsolicited PRs may be closed without merging.)

If we open up to external Pull Requests in the future, we will update this file with full contributor guidelines and licensing terms.

---

## 3. Community Standards

When participating in GitHub Issues or Discussions:
- Be respectful, constructive, and patient.
- Do not post harassment, spam, pirated copyrighted materials, or personal/private data (yours or others').
- Keep bug reports and feature discussions focused, reproducible, and relevant to PageWise.
