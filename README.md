<p align="center">
  <img src="docs/images/hero-banner.jpg" alt="SmartPaste Pro v2.0.0" width="680" />
</p>

<h1 align="center">SmartCopyPaste Pro</h1>

<p align="center">
  <strong>AI Coding &amp; Exam Copilot for Chrome</strong><br />
  <sub>Gemini 2.5 Precision Solver · In-Page Stealth HUD (<code>Alt+S</code>) · Anti-Staircase 15,000 WPM Typer · A4 PDF Reports</sub>
</p>

<p align="center">
  <a href="manifest.json"><img src="https://img.shields.io/badge/Version-2.0.0-2563eb?style=flat" alt="Version 2.0.0" /></a>
  <a href="tests/test-suite.js"><img src="https://img.shields.io/badge/Tests-16%2F16_Passing-10b981?style=flat" alt="16/16 Tests Passing" /></a>
  <a href="https://ai.google.dev/"><img src="https://img.shields.io/badge/AI-Gemini_2.5_Flash_%7C_Pro-0ea5e9?style=flat" alt="Gemini 2.5" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-8b5cf6?style=flat" alt="MIT License" /></a>
  <a href="https://github.com/nanthishvaran17/SmartCopyPaste-Pro/stargazers"><img src="https://img.shields.io/github/stars/nanthishvaran17/SmartCopyPaste-Pro?style=social" alt="GitHub Stars" /></a>
</p>

<p align="center">
  <a href="#pipeline">Pipeline</a> ·
  <a href="#why-smartcopypaste-pro">Benchmarks</a> ·
  <a href="#features">Features</a> ·
  <a href="#quick-start--shortcuts">Quick Start</a> ·
  <a href="#ecosystem--verification">Desktop &amp; Tests</a>
</p>

---

## Pipeline

<p align="center">
  <img src="docs/images/pipeline-flow.svg" alt="Platform Grabber to Gemini 2.5 Verified Solve to Universal Auto-Typer" width="740" />
</p>

---

## Why SmartCopyPaste Pro?

Instead of emitting textbook boxed-collection solutions or cascading staircase brackets in Monaco, **SmartCopyPaste Pro** pairs tuned Gemini 2.5 verification reasoning with editor-aware DOM injection:

```diff
- HashMap<Character, Integer> map = new HashMap<>();   // 46 ms · Beats 73.31% · 47.33 MB
+ int[] lastIndex = new int[128];                      // ~1-2 ms · Beats 99%+ · Zero autoboxing
```

> [!TIP]
> **Anti-Staircase Guarantee:** When typing into Monaco, SmartCopyPaste Pro disables `autoIndent`, `autoClosingBrackets`, `autoClosingQuotes`, and `formatOnType` before typing starts and restores them automatically once finished.

---

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Stealth HUD (<kbd>Alt</kbd>+<kbd>S</kbd>)</h3>
      <p>Isolated Shadow DOM overlay with <strong>Exam Shield</strong> anti-blur protection, clean problem extraction on <strong>LeetCode</strong>, <strong>HackerRank</strong>, <strong>Codeforces</strong>, <strong>GFG</strong>, &amp; <strong>CodeChef</strong>, automatic toolbar language detection, and <strong>Camo</strong> mode.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Gemini 2.5 Precision Engine</h3>
      <p>Verification <code>thinkingBudget</code> (<code>512</code> coding/MCQ/SQL, <code>256</code> short queries, <code>2048</code> Pro), SSE streaming with trailing-frame flush, <code>429/503</code> automatic failover, TLS warmup, and cache-bypass <strong>Retry</strong>.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Universal Auto-Typer (15k WPM)</h3>
      <p>Native compatibility with <strong>Monaco</strong>, <strong>CodeMirror v5/v6</strong>, <strong>Ace</strong>, and standard inputs across <code>Char</code>, <code>Word</code>, <code>Line</code>, <code>Para</code>, and atomic <code>Instant</code> modes with human-like cadence or instant paste.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Studio UI &amp; A4 PDF Export</h3>
      <p>Slim left-rail popup with <strong>S/M/L</strong> compact sizes (<code>365×400</code> to <code>560×560</code>), Dark/Light themes, secret-filtered Smart Clipboard, Question Extractor, and single-border <strong>A4 PDF 1.4</strong> reports.</p>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/images/features-showcase.jpg" alt="Stealth HUD, Universal Auto-Typer, and A4 PDF Activity Report" width="680" />
</p>

---

## Quick Start &amp; Shortcuts

<table>
  <tr>
    <td width="55%" valign="top">
      <h4>Install Unpacked Extension</h4>
      <ol>
        <li>Clone: <code>git clone https://github.com/nanthishvaran17/SmartCopyPaste-Pro.git</code></li>
        <li>Open <code>chrome://extensions/</code> and enable <strong>Developer mode</strong>.</li>
        <li>Click <strong>Load unpacked</strong> and select <code>SmartCopyPaste-Pro</code>.</li>
        <li>Pin <strong>SmartPaste Pro</strong>, add your <strong>Gemini API key</strong> in Settings, and click <strong>Test Key</strong>.</li>
      </ol>
    </td>
    <td width="45%" valign="top">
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
- **Android APK & PWA:** Install [`SmartPastePro.apk`](SmartPastePro.apk), run `mobile/` as a PWA, or load [`SmartPastePro-Extension.zip`](SmartPastePro-Extension.zip) in Kiwi Browser.
- **Automated Verification (`16 / 16` passing):**
  ```bash
  node tests/test-suite.js
  ```
  Validates Manifest V3 config, secret/token rejection, MCQ parsing, `15,000 WPM` tokenization, zero-emoji UI integrity, Gemini `503` failover, JS syntax, and A4 PDF 1.4 output.

</details>

---

<p align="center">
  <strong>100% Local Privacy</strong> (<code>chrome.storage.local</code> · Zero Telemetry) · <a href="LICENSE"><strong>MIT License</strong></a> · <a href="https://github.com/nanthishvaran17/SmartCopyPaste-Pro/stargazers"><strong>Star on GitHub</strong></a>
</p>
