<p align="center">
  <img src="docs/images/hero-banner.jpg" alt="SmartPaste Pro v2.0.0" width="620" />
</p>

<h1 align="center">SmartCopyPaste Pro</h1>

<p align="center">
  <strong>AI Coding & Exam Copilot for Chrome — Gemini 2.5 Solver, Stealth HUD (<code>Alt+S</code>), 15,000 WPM Typer & A4 PDF Reports</strong>
</p>

<p align="center">
  <a href="manifest.json"><img src="https://img.shields.io/badge/v2.0.0-Manifest_V3-2563eb?style=for-the-badge" alt="Version 2.0.0" /></a>
  <a href="tests/test-suite.js"><img src="https://img.shields.io/badge/Tests-16%2F16_Passing-10b981?style=for-the-badge" alt="16/16 Tests Passing" /></a>
  <a href="https://ai.google.dev/"><img src="https://img.shields.io/badge/Gemini_2.5-Flash_%7C_Pro-0ea5e9?style=for-the-badge" alt="Gemini 2.5" /></a>
  <a href="#privacy"><img src="https://img.shields.io/badge/Storage-100%25_Local-06b6d4?style=for-the-badge" alt="100% Local" /></a>
  <a href="https://github.com/nanthishvaran17/SmartCopyPaste-Pro/stargazers"><img src="https://img.shields.io/github/stars/nanthishvaran17/SmartCopyPaste-Pro?style=for-the-badge&color=f59e0b" alt="GitHub Stars" /></a>
</p>

<p align="center">
  <a href="#highlights">Highlights</a> •
  <a href="#shortcuts">Shortcuts</a> •
  <a href="#quick-start">Quick Start</a> •
  <a href="#desktop--android">Desktop & Mobile</a> •
  <a href="https://github.com/nanthishvaran17/SmartCopyPaste-Pro/stargazers"><strong>Star Repo</strong></a>
</p>

<p align="center">
  <sub><strong>Works seamlessly on:</strong> LeetCode • HackerRank • Codeforces • GeeksForGeeks • CodeChef • Monaco • CodeMirror • Ace</sub>
</p>

---

## Highlights

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>In-Page Stealth HUD (<code>Alt+S</code>)</h3>
      <p>Floating Shadow DOM overlay with clean problem grabbers for <strong>LeetCode</strong>, <strong>HackerRank</strong>, <strong>Codeforces</strong>, <strong>GFG</strong>, and <strong>CodeChef</strong>, auto IDE language detection, <strong>Camo</strong> opacity, and <strong>Panic Hide</strong> (<code>Alt+H</code> / <code>Esc</code>).</p>
    </td>
    <td width="50%" valign="top">
      <h3>Gemini 2.5 Precision Engine</h3>
      <p>Tuned verification <code>thinkingBudget</code> (<code>512</code> coding/MCQ/SQL, <code>2048</code> Pro), primitive-first <em>Beats-99%</em> optimization (<code>int[128]</code> over boxed maps), live SSE streaming, <code>429/503</code> failover, and cache-bypass <strong>Retry</strong>.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Anti-Staircase Typer (15k WPM)</h3>
      <p>Safely disables Monaco <code>autoIndent</code> and auto-closing brackets during typing and restores them cleanly afterward. Supports <code>Char</code>, <code>Word</code>, <code>Line</code>, <code>Para</code>, and atomic <code>Instant</code> modes.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Studio UI &amp; A4 PDF Export</h3>
      <p>Slim left-rail popup with <strong>S/M/L</strong> sizes (<code>365×400</code> to <code>560×560</code>), Dark/Light themes, custom modals, smart secret-filtered clipboard, and crisp single-border <strong>A4 PDF 1.4</strong> activity reports.</p>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/images/features-showcase.jpg" alt="SmartPaste Pro Core Modules Showcase" width="620" />
</p>

---

## Shortcuts

| Key / Button | Action |
| :--- | :--- |
| **`Alt + S`** | Open or close the in-page Stealth HUD |
| **`Alt + H` / `Esc`** | Instant Panic Hide and abort active typing |
| **`Camo`** | Toggle translucent stealth visibility |
| **`Pick Box`** | Lock onto any Monaco, CodeMirror, Ace, or input box |

---

## Quick Start

```bash
git clone https://github.com/nanthishvaran17/SmartCopyPaste-Pro.git
```

1. Open `chrome://extensions/` in Chrome, Edge, Brave, or Arc and toggle **Developer mode**.
2. Click **Load unpacked** and choose the `SmartCopyPaste-Pro` folder.
3. Pin **SmartPaste Pro**, paste your **Google Gemini API key** in Settings, and click **Test Key**.

---

## Desktop & Android

<details>
<summary><strong>Native Windows App, Android APK &amp; Verification Details</strong></summary>

<br />

- **Windows Desktop App:** Run [`SmartPastePro.exe`](SmartPastePro.exe) or [`Install-SmartPastePro.bat`](Install-SmartPastePro.bat) for native OS keystroke emulation in VS Code, IntelliJ, and desktop editors.
- **Android APK & PWA:** Install [`SmartPastePro.apk`](SmartPastePro.apk), open `mobile/` as a PWA, or load `SmartPastePro-Extension.zip` inside Kiwi Browser.
- **Automated Test Suite:**
  ```bash
  node tests/test-suite.js
  # Results: 16 / 16 tests passed.
  ```
  Verifies Manifest V3 structure, security secret filtering, question extraction, 15,000 WPM tokenization, zero-emoji UI checks, Gemini `503` failover, JS syntax, and A4 PDF 1.4 output.

</details>

---

## Privacy

100% local persistence inside `chrome.storage.local` — zero analytics, zero telemetry, automatic filtering of passwords/tokens from clipboard capture, and masked API keys in PDF exports.

---

<p align="center">
  <strong>MIT License</strong> · Built by <a href="https://github.com/nanthishvaran17">@nanthishvaran17</a> · <a href="https://github.com/nanthishvaran17/SmartCopyPaste-Pro/stargazers">Give it a Star on GitHub</a>
</p>
