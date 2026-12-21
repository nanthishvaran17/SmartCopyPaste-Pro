<p align="center">
  <img src="docs/images/hero-banner.jpg" alt="SmartPaste Pro v2.0.0 — Gemini 2.5 AI Solver, Stealth HUD & 15,000 WPM Auto-Typer" width="720" />
</p>

<h1 align="center">SmartCopyPaste Pro</h1>

<p align="center">
  <strong>Gemini 2.5 AI Coding & Exam Solver · In-Page Stealth HUD (<code>Alt+S</code>) · 15,000 WPM Auto-Typer · A4 PDF Reports</strong>
</p>

<p align="center">
  <a href="manifest.json"><img src="https://img.shields.io/badge/Version-2.0.0-2563eb.svg?style=flat-square" alt="Version 2.0.0" /></a>
  <a href="https://developer.chrome.com/docs/extensions/mv3/intro/"><img src="https://img.shields.io/badge/Manifest-V3-6366f1.svg?style=flat-square" alt="Manifest V3" /></a>
  <a href="tests/test-suite.js"><img src="https://img.shields.io/badge/Tests-16%2F16%20Passed-10b981.svg?style=flat-square" alt="16/16 Tests Passed" /></a>
  <a href="https://ai.google.dev/"><img src="https://img.shields.io/badge/AI-Gemini%202.5%20Flash%20%7C%20Pro-0ea5e9.svg?style=flat-square" alt="Gemini 2.5" /></a>
  <a href="#privacy--security"><img src="https://img.shields.io/badge/Privacy-100%25%20Local-06b6d4.svg?style=flat-square" alt="100% Local" /></a>
  <a href="https://github.com/nanthishvaran17/SmartCopyPaste-Pro/stargazers"><img src="https://img.shields.io/github/stars/nanthishvaran17/SmartCopyPaste-Pro?style=flat-square&color=f59e0b" alt="GitHub Stars" /></a>
</p>

<p align="center">
  <a href="#why-smartpaste-pro">Features</a> •
  <a href="#stealth-shortcuts">Shortcuts</a> •
  <a href="#quick-start">Quick Start</a> •
  <a href="#desktop--mobile">Desktop & Mobile</a> •
  <a href="#verification">Tests</a>
</p>

---

## Why SmartPaste Pro?

Built for competitive programmers, developers, and students who want **sub-second problem capture**, **top-1% optimal code**, and **clean, zero-glitch typing** inside Monaco, CodeMirror, Ace, and standard web editors.

<p align="center">
  <img src="docs/images/features-showcase.jpg" alt="SmartPaste Pro Core Modules: Stealth HUD, Universal Auto-Typer, and A4 PDF Report" width="720" />
</p>

### Core Highlights

- **In-Page Stealth HUD (`Alt+S`)** — Floating Shadow DOM overlay with platform-aware grabbers for **LeetCode**, **HackerRank**, **Codeforces**, **GeeksForGeeks**, and **CodeChef** plus automatic IDE toolbar language detection (`Java`, `Python3`, `C++`, `JS/TS`, `Go`, `Rust`).
- **High-Accuracy Gemini 2.5 Engine** — Verification `thinkingBudget` (`512` for coding/MCQs/SQL/aptitude, `256` short queries, `2048` on `2.5-pro`), primitive-array first optimization ($O(N)$ / `int[128]`), live SSE streaming, automatic `429`/`503` failover, and cache-bypass **Retry**.
- **Anti-Staircase Universal Typer (`60 – 15,000 WPM`)** — Temporarily disables Monaco `autoIndent` and auto-closing brackets during typing and restores them cleanly afterward. Supports `Char`, `Word`, `Line`, `Para`, and atomic `Instant` modes.
- **Compact Studio UI & Theme Engine** — Slim left navigation rail (`Home`, `Clips`, `Typer`, `Scan`, `Quiz`, `Setup`), S/M/L compact window presets (`365×400`, `430×490`, `560×560`), Studio Dark & Light themes, custom in-app modals, and a built-in `v2.0.0` Feature Guide.
- **Smart Clipboard, Scanner & A4 PDF Export** — Auto-categorizes snippets, rejects sensitive API tokens/passwords, extracts numbered & MCQ questions, and exports formatted multi-page A4 PDF 1.4 reports (`shared/pdf-export.js`) with redacted keys.

---

## Stealth Shortcuts

| Control | Action |
| :--- | :--- |
| **`Alt + S`** | Toggle in-page Stealth HUD overlay |
| **`Alt + H` / `Esc`** | Instant Panic Hide / abort active typing |
| **`Camo`** | Toggle translucent stealth opacity |
| **`Pick Box`** | Lock onto any Monaco, CodeMirror, Ace, or textarea target |

---

## Quick Start

```bash
git clone https://github.com/nanthishvaran17/SmartCopyPaste-Pro.git
```

1. Open `chrome://extensions/` in Chrome, Edge, Brave, or Arc and enable **Developer mode**.
2. Click **Load unpacked** and select the `SmartCopyPaste-Pro` folder.
3. Pin **SmartPaste Pro**, add your **Google Gemini API key** in Settings (or Step 2), and click **Test Key**.

> **Tip:** After pulling updates, click **Reload** in `chrome://extensions/` and refresh open tabs (`F5`).

---

## Desktop & Mobile

- **Windows App:** Run [`SmartPastePro.exe`](SmartPastePro.exe) or [`Install-SmartPastePro.bat`](Install-SmartPastePro.bat) for native OS keystroke automation across VS Code, IntelliJ, and desktop apps.
- **Android APK & PWA:** Install [`SmartPastePro.apk`](SmartPastePro.apk), open `mobile/` as a PWA, or load `SmartPastePro-Extension.zip` inside Kiwi Browser.

---

## Verification

```bash
node tests/test-suite.js
# Results: 16 / 16 tests passed.
```

Covers Manifest V3 validation, security token rejection, question extraction, typing tokenization up to `15,000 WPM`, zero-emoji UI checks, Gemini `503` failover, script syntax validation, and A4 PDF 1.4 generation.

---

## Privacy & Security

All clipboard clips, scanned pages, questions, and preferences are stored **100% locally** inside `chrome.storage.local` with zero analytics or tracking. Passwords and tokens are filtered automatically, and API keys are masked in exported PDFs.

---

<p align="center">
  <strong>MIT License</strong> · If SmartPaste Pro helps your workflow, consider giving it a <a href="https://github.com/nanthishvaran17/SmartCopyPaste-Pro/stargazers">Star on GitHub</a>!
</p>
