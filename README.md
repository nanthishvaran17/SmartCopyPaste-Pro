<p align="center">
  <img src="docs/images/hero-banner.jpg" alt="SmartPaste Pro v2.0.0 — Gemini 2.5 AI Solver, Stealth HUD & 15,000 WPM Auto-Typer" width="600" />
</p>

<h1 align="center">SmartCopyPaste Pro</h1>

<p align="center">
  <strong>Zero-Friction AI Coding Copilot, Stealth HUD (<code>Alt+S</code>), Anti-Staircase Monaco Typer &amp; A4 PDF Reporter</strong>
</p>

<p align="center">
  <a href="manifest.json"><img src="https://img.shields.io/badge/v2.0.0-Manifest_V3-2563eb?style=for-the-badge" alt="Version 2.0.0" /></a>
  <a href="tests/test-suite.js"><img src="https://img.shields.io/badge/Tests-16%2F16_Passing-10b981?style=for-the-badge" alt="16/16 Tests Passing" /></a>
  <a href="https://ai.google.dev/"><img src="https://img.shields.io/badge/Gemini_2.5-Flash_%7C_Pro-0ea5e9?style=for-the-badge" alt="Gemini 2.5" /></a>
  <a href="#privacy"><img src="https://img.shields.io/badge/Privacy-100%25_Local-06b6d4?style=for-the-badge" alt="100% Local Privacy" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-8b5cf6?style=for-the-badge" alt="MIT License" /></a>
  <a href="https://github.com/nanthishvaran17/SmartCopyPaste-Pro/stargazers"><img src="https://img.shields.io/github/stars/nanthishvaran17/SmartCopyPaste-Pro?style=for-the-badge&color=f59e0b" alt="GitHub Stars" /></a>
</p>

<p align="center">
  <a href="#pipeline">Pipeline</a> •
  <a href="#before-vs-after">Benchmarks</a> •
  <a href="#features">Features</a> •
  <a href="#shortcuts">Shortcuts</a> •
  <a href="#quick-start">Install</a> •
  <a href="https://github.com/nanthishvaran17/SmartCopyPaste-Pro/stargazers"><strong>Star Repo</strong></a>
</p>

---

## Pipeline

<p align="center">
  <img src="docs/images/pipeline-flow.svg" alt="3-Stage Workflow: Platform Grabber to Gemini 2.5 Verified Solve to Universal Auto-Typer" width="760" />
</p>

---

## Before vs After

Why SmartCopyPaste Pro v2.0.0 outperforms generic copy-paste scripts and naive AI wrappers:

| Pain Point | Generic Tools / Naive AI | SmartCopyPaste Pro v2.0.0 |
| :--- | :--- | :--- |
| **Algorithm Speed** | Slow boxed `HashMap<Character, Integer>` (`46ms`, Beats 73%) | Verification `thinkingBudget` + primitive `int[128]` $O(N)$ (`~1–2ms`, Beats 99%+) |
| **Monaco Typing** | Cascading staircase indentation & broken auto-brackets | Temporarily disables `autoIndent` & `formatOnType`, restores cleanly |
| **Problem Grab** | Captures full-page nav links, login prompts & comments | Extracts exact problem container & active IDE language button |
| **Activity Reports** | Raw JSON dumps or unformatted clipboard exports | Pure client-side single-border **A4 PDF 1.4** report with masked API keys |

---

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Stealth HUD (<code>Alt+S</code>)</h3>
      <p>Isolated Shadow DOM overlay with <strong>Exam Shield</strong> anti-blur protection, clean problem extraction (<strong>LeetCode</strong>, <strong>HackerRank</strong>, <strong>Codeforces</strong>, <strong>GFG</strong>, <strong>CodeChef</strong>), toolbar language auto-detect, <strong>Camo</strong> mode, and <code>Alt+H</code> / <code>Esc</code> Panic Hide.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Gemini 2.5 Precision Engine</h3>
      <p>Runs with tuned verification reasoning (<code>512</code> coding/MCQ/SQL, <code>256</code> short queries, <code>2048</code> on <code>2.5-pro</code>), live SSE streaming with trailing-frame flush, <code>429/503</code> automatic failover, TLS warmup, and fresh cache-bypass <strong>Retry</strong>.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Universal Typer (Up to 15k WPM)</h3>
      <p>Drives <strong>Monaco</strong>, <strong>CodeMirror v5/v6</strong>, <strong>Ace</strong>, and standard inputs across <code>Char</code>, <code>Word</code>, <code>Line</code>, <code>Para</code>, and atomic <code>Instant</code> modes — complete with randomized human cadence or instant paste.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Studio UI &amp; A4 PDF Export</h3>
      <p>Slim-rail dashboard with <strong>S/M/L</strong> compact windows (<code>365×400</code> to <code>560×560</code>), Dark/Light themes, secret-filtered Smart Clipboard, Question Extractor, and single-border <strong>A4 PDF</strong> reports (<code>shared/pdf-export.js</code>).</p>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/images/features-showcase.jpg" alt="SmartPaste Pro Core Modules Showcase" width="600" />
</p>

---

## Shortcuts

| Control | Action |
| :--- | :--- |
| **`Alt + S`** | Toggle in-page Stealth HUD overlay |
| **`Alt + H` / `Esc`** | Instant Panic Hide & abort active typing |
| **`Camo`** | Toggle translucent stealth opacity |
| **`Pick Box`** | Lock onto any Monaco, CodeMirror, Ace, or input box |

---

## Quick Start

```bash
git clone https://github.com/nanthishvaran17/SmartCopyPaste-Pro.git
```

1. Open `chrome://extensions/` in Chrome, Edge, Brave, or Arc and enable **Developer mode**.
2. Click **Load unpacked** and select the `SmartCopyPaste-Pro` folder.
3. Pin **SmartPaste Pro**, enter your **Google Gemini API key** in Settings, and click **Test Key**.

---

## Desktop, Mobile & Verification

<details>
<summary><strong>Windows App (.exe), Android APK &amp; Automated Test Suite (16 / 16 Passing)</strong></summary>

<br />

- **Windows Desktop:** Launch [`SmartPastePro.exe`](SmartPastePro.exe) or [`Install-SmartPastePro.bat`](Install-SmartPastePro.bat) for native OS typing across VS Code, IntelliJ, and desktop apps.
- **Android APK & PWA:** Install [`SmartPastePro.apk`](SmartPastePro.apk), run `mobile/` as a PWA, or load `SmartPastePro-Extension.zip` inside Kiwi Browser.
- **Verification:**
  ```bash
  node tests/test-suite.js
  # Results: 16 / 16 tests passed.
  ```
  Covers Manifest V3 integrity, security token filtering, MCQ/question parsing, 15,000 WPM tokenization, zero-emoji UI checks, Gemini `503` fallback, JS syntax checks, and A4 PDF 1.4 generation.

</details>

---

## Privacy

Everything — clipboard history, extracted questions, typing logs, and settings — lives **100% locally** inside `chrome.storage.local` with zero telemetry, automatic secret filtering, and masked API keys in PDF reports.

---

<p align="center">
  <a href="LICENSE"><strong>MIT License</strong></a> · Built by <a href="https://github.com/nanthishvaran17">@nanthishvaran17</a> · If this saved you time, <a href="https://github.com/nanthishvaran17/SmartCopyPaste-Pro/stargazers"><strong>Star the Repo</strong></a>!
</p>
