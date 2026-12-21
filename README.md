<p align="center">
  <img src="docs/images/hero-header.svg" alt="SmartCopyPaste Pro v2.0.0 — AI Coding & Exam Copilot" width="100%" />
</p>

<p align="center">
  <a href="manifest.json"><img src="https://img.shields.io/badge/Version-2.0.0-2563eb?style=for-the-badge" alt="Version 2.0.0" /></a>
  <a href="tests/test-suite.js"><img src="https://img.shields.io/badge/Tests-16%2F16_Passing-10b981?style=for-the-badge" alt="16/16 Tests Passing" /></a>
  <a href="https://ai.google.dev/"><img src="https://img.shields.io/badge/AI-Gemini_2.5_Flash_%7C_Pro-0ea5e9?style=for-the-badge" alt="Gemini 2.5" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-8b5cf6?style=for-the-badge" alt="MIT License" /></a>
  <a href="https://github.com/nanthishvaran17/SmartCopyPaste-Pro/stargazers"><img src="https://img.shields.io/github/stars/nanthishvaran17/SmartCopyPaste-Pro?style=for-the-badge&color=f59e0b" alt="GitHub Stars" /></a>
</p>

<p align="center">
  <a href="#live-pipeline">Pipeline</a> ·
  <a href="#why-it-stands-out">Benchmarks</a> ·
  <a href="#core-modules">Features</a> ·
  <a href="#quick-start--controls">Quick Start</a> ·
  <a href="#ecosystem--verification">Desktop &amp; Tests</a>
</p>

<p align="center">
  <img src="docs/images/hero-banner.jpg" alt="SmartPaste Pro Workspace Preview" width="640" />
</p>

---

## Live Pipeline

<p align="center">
  <img src="docs/images/pipeline-flow.svg" alt="3-Stage Workflow: Platform Grabber to Gemini 2.5 Verified Solve to Universal Auto-Typer" width="760" />
</p>

---

## Why It Stands Out

Instead of emitting textbook boxed-collection code or broken staircase brackets inside Monaco, **SmartCopyPaste Pro** pairs tuned Gemini 2.5 verification reasoning with editor-aware DOM injection:

```diff
- HashMap<Character, Integer> map = new HashMap<>();   // 46 ms · Beats 73.31% · 47.33 MB
+ int[] lastIndex = new int[128];                      // ~1-2 ms · Beats 99%+ · Zero autoboxing
```

> [!TIP]
> **Anti-Staircase Guarantee:** Before typing into Monaco, SmartCopyPaste Pro disables `autoIndent`, `autoClosingBrackets`, `autoClosingQuotes`, and `formatOnType` — then cleanly restores them afterward.

---

## Core Modules

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Stealth HUD (<kbd>Alt</kbd>+<kbd>S</kbd>)</h3>
      <p>Isolated Shadow DOM overlay with <strong>Exam Shield</strong> anti-blur protection, clean problem extraction on <strong>LeetCode</strong>, <strong>HackerRank</strong>, <strong>Codeforces</strong>, <strong>GFG</strong>, &amp; <strong>CodeChef</strong>, automatic IDE language detection, and <strong>Camo</strong> mode.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Gemini 2.5 Precision Engine</h3>
      <p>Verification <code>thinkingBudget</code> (<code>512</code> coding/MCQ/SQL, <code>256</code> short queries, <code>2048</code> Pro), SSE streaming with trailing-frame flush, <code>429/503</code> automatic failover, TLS warmup, and cache-bypass <strong>Retry</strong>.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Universal Auto-Typer (15k WPM)</h3>
      <p>Works natively with <strong>Monaco</strong>, <strong>CodeMirror v5/v6</strong>, <strong>Ace</strong>, and standard inputs across <code>Char</code>, <code>Word</code>, <code>Line</code>, <code>Para</code>, and atomic <code>Instant</code> modes with human cadence or instant paste.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Studio UI &amp; A4 PDF Export</h3>
      <p>Slim left-rail popup with <strong>S/M/L</strong> compact sizes (<code>365×400</code> to <code>560×560</code>), Dark/Light themes, secret-filtered Smart Clipboard, Question Extractor, and single-border <strong>A4 PDF 1.4</strong> reports.</p>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/images/features-showcase.jpg" alt="Stealth HUD, Universal Auto-Typer, and A4 PDF Activity Report" width="640" />
</p>

---

## Quick Start &amp; Controls

<table>
  <tr>
    <td width="56%" valign="top">
      <h4>Install Unpacked Extension</h4>
      <ol>
        <li>Clone: <code>git clone https://github.com/nanthishvaran17/SmartCopyPaste-Pro.git</code></li>
        <li>Open <code>chrome://extensions/</code> and enable <strong>Developer mode</strong>.</li>
        <li>Click <strong>Load unpacked</strong> and select <code>SmartCopyPaste-Pro</code>.</li>
        <li>Pin <strong>SmartPaste Pro</strong>, paste your <strong>Gemini API key</strong> in Settings, and click <strong>Test Key</strong>.</li>
      </ol>
    </td>
    <td width="44%" valign="top">
      <h4>Stealth &amp; Editor Controls</h4>
      <table>
        <tr><td><kbd>Alt</kbd> + <kbd>S</kbd></td><td>Toggle Stealth HUD</td></tr>
        <tr><td><kbd>Alt</kbd> + <kbd>H</kbd> / <kbd>Esc</kbd></td><td>Panic Hide &amp; Abort</td></tr>
        <tr><td><strong>Camo</strong></td><td>Translucent overlay</td></tr>
        <tr><td><strong>Pick Box</strong></td><td>Lock target editor</td></tr>
      </table>
    </td>
  </tr>
</table>

---

## Ecosystem &amp; Verification

<details>
<summary><strong>Windows App (.exe), Android APK &amp; 16-Check Test Suite</strong></summary>

<br />

- **Windows Desktop:** Launch [`SmartPastePro.exe`](SmartPastePro.exe) or [`Install-SmartPastePro.bat`](Install-SmartPastePro.bat) for native OS typing in VS Code, IntelliJ, and desktop apps.
- **Android APK & PWA:** Install [`SmartPastePro.apk`](SmartPastePro.apk), run `mobile/` as a PWA, or load [`SmartPastePro-Extension.zip`](SmartPastePro-Extension.zip) inside Kiwi Browser.
- **Automated Verification (`16 / 16` passing):**
  ```bash
  node tests/test-suite.js
  ```
  Validates Manifest V3 config, secret/token rejection, MCQ parsing, `15,000 WPM` tokenization, zero-emoji UI integrity, Gemini `503` failover, JS syntax, and A4 PDF 1.4 output.

</details>

<br />

<p align="center">
  <a href="https://github.com/nanthishvaran17/SmartCopyPaste-Pro/stargazers">
    <img src="docs/images/footer-wave.svg" alt="100% Local Privacy · MIT License · Star SmartCopyPaste-Pro on GitHub" width="100%" />
  </a>
</p>
