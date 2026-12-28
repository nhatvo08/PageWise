# PageWise Browser Web Clipper (Manifest V3)

1-click clip web articles, arXiv papers, YouTube lectures, or highlighted excerpts directly into your local PageWise instance.

## Quick Install (Chrome / Edge / Brave)

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this `extensions/pagewise-clipper` directory.
4. Start PageWise with `npm start`. In [Settings → Diagnostics](http://localhost:3000/settings?tab=diagnostics), generate a Clipper token. If you restrict origins, add `chrome-extension://<extension-id>` using the ID shown on the extensions page.
5. Open **PageWise settings** in the popup. Enter the server origin and token, then save. The extension stores them in this browser profile. Use a trusted server and HTTPS on a network.
6. Select text on an HTTP(S) page and choose **Save selection to PageWise** from the context menu. The badge displays a checkmark on success. Open PageWise Notes to see the text and source.
7. The popup suggests article mode for arXiv abstracts and YouTube transcripts. Leave the selection empty to import a full YouTube transcript.

After a production build, `npm run test:clipper` uses a temporary browser profile with the unpacked extension. It exercises the popup and calls the context menu handler directly.

## Privacy, Permissions & License

- **Local-First & Zero Telemetry:** The extension activates only when you click the toolbar icon or the right-click context menu, stores only your local PageWise URL (`pwServerUrl`) and optional token (`pwClipperToken`) in `chrome.storage.local`, and sends clipped content exclusively to your configured PageWise server.
- **Privacy Policy (Browser Store Compliance):** [PRIVACY.md](../../PRIVACY.md) · [Bản tiếng Việt](../../docs/policies/PRIVACY.vi.md)
- **Terms, Disclaimers & Trademark Policy:** [TERMS.md](../../TERMS.md) · [Bản tiếng Việt](../../docs/policies/TERMS.vi.md)
- **License:** GNU AGPL-3.0 — see [LICENSE](../../LICENSE). Note that unofficial or modified builds must not be published to browser extension stores using the "PageWise" name or logo.
