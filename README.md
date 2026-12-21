<p align="center">
  <img src="docs/images/hero-banner.jpg" alt="SmartPaste Pro v2.0.0 — Gemini 2.5 AI Solver, Stealth HUD & 15,000 WPM Auto-Typer" width="100%" />
</p>

<h1 align="center">SmartCopyPaste Pro</h1>

<p align="center">
  <a href="manifest.json"><img src="https://img.shields.io/badge/Version-2.0.0-2563eb.svg?style=for-the-badge" alt="Version 2.0.0" /></a>
  <a href="https://developer.chrome.com/docs/extensions/mv3/intro/"><img src="https://img.shields.io/badge/Manifest-V3-6366f1.svg?style=for-the-badge" alt="Manifest V3" /></a>
  <a href="tests/test-suite.js"><img src="https://img.shields.io/badge/Tests-16%2F16%20Passed-10b981.svg?style=for-the-badge" alt="16/16 Tests Passed" /></a>
  <a href="https://www.google.com/chrome/"><img src="https://img.shields.io/badge/Platform-Chromium%20%7C%20Chrome-4f46e5.svg?style=for-the-badge" alt="Chromium | Chrome" /></a>
  <a href="https://ai.google.dev/"><img src="https://img.shields.io/badge/AI-Gemini%202.5%20Flash%20%7C%20Pro-0ea5e9.svg?style=for-the-badge" alt="Gemini 2.5 Flash | Pro" /></a>
  <a href="#privacy--security"><img src="https://img.shields.io/badge/Privacy-100%25%20Local%20%7C%20Zero%20Tracking-06b6d4.svg?style=for-the-badge" alt="Privacy 100% Local" /></a>
</p>

> **High-Precision Gemini 2.5 Exam & Coding Solver, In-Page Stealth HUD (`Alt+S`), Universal Auto-Typing Engine (up to 15,000 WPM), Smart Clipboard, Page Scanner, Question Extractor, and Formatted A4 PDF Reports.**

Built for competitive programmers, students, developers, and power users who need fast problem capture, optimal top-1% solutions via Google Gemini 2.5, formatted A4 PDF exports, and reliable human-paced or ultra-fast typing into any web editor.

<p align="center">
  <img src="docs/images/features-showcase.jpg" alt="SmartPaste Pro Core Modules: Stealth HUD, Universal Auto-Typer, and A4 PDF Activity Report" width="100%" />
</p>

---

## What's New in v2.0.0

- **In-Page Stealth HUD (`Alt+S`) & Exam Shield**: Floating Shadow DOM overlay with **Grab Question**, auto language detection (`Java`, `Python3`, `C++`, `JavaScript`, `TypeScript`, `C#`, `Go`, `Rust`, etc.), **Solve with Gemini** live streaming, **Camo** mode, and instant **Panic Hide (`Alt+H` / `Esc`)**.
- **Dedicated Google Gemini 2.5 Pipeline**: High-accuracy verification reasoning (`thinkingBudget` tuned for coding, MCQs, SQL, and aptitude), primitive-first Beats-99% code optimization, hedged fallback (`gemini-2.5-flash` -> `gemini-2.5-flash-lite` / `2.0-flash` / `2.5-pro`), TLS pre-warmup, and fresh cache-bypass Retry.
- **Monaco / CodeMirror Anti-Staircase Fix**: Automatically disables Monaco's `autoIndent`, `autoClosingBrackets`, `autoClosingQuotes`, and `formatOnType` prior to typing and restores them afterward so multi-line code lands with clean indentation.
- **Compact Studio UI & Theme Engine**: Slim left navigation rail (`Home`, `Clips`, `Typer`, `Scan`, `Quiz`, `Setup`), S/M/L window sizing (`365x400`, `430x490`, `560x560`), Studio Dark & Light modes, custom in-app modals, and a built-in `v2.0.0` Feature Guide.
- **A4 PDF Activity Reports**: Pure client-side PDF 1.4 exporter (`shared/pdf-export.js`) with double-line page borders, aligned headers/footers, KPI cards, clipboard code blocks, and redacted API keys.

---

## 3-Step Dashboard Workflow

Everything on the **Home** dashboard is organized into a fast 1-2-3 execution flow:

```
+-------------------------------------------------------------------------+
|   SMARTPASTE PRO v2.0.0  [Gemini AI]  [S|M|L]  [Theme]  [Guide]         |
+------+------------------------------------------------------------------+
| Home | [1] SOURCE TEXT / CODE                                           |
|      |     [ Grab Web Text ]  [ Paste Clip ]  [ Clear ]                 |
| Clip |     +----------------------------------------------------------+ |
|      |     | Paste or grab problem statement, code, or question...    | |
| Type |     +----------------------------------------------------------+ |
|      |                                                                  |
| Scan | [2] AI SOLVER & FIXER (Google Gemini 2.5)                        |
|      |     [ Auto / Code-Only ]  [ Auto Language ]  [ Solve / Retry ]   |
| Quiz |     +----------------------------------------------------------+ |
|      |     | Optimal streamed solution -> [ Use for Typing ] [ Copy ] | |
| Set  |     +----------------------------------------------------------+ |
|      |                                                                  |
|      | [3] EXECUTION & TARGET                                           |
|      |     [ Pick Box on Page ]   Mode: Char / Word / Line / Para / Inst|
|      |     Speed: [ Instant ] [ Ultra 2.5k ] [ Fast 800 ] [ Human 300 ] |
|      |     [============ START AUTO-TYPING / PASTE NOW ============]    |
+------+------------------------------------------------------------------+
```

---

## Key Capabilities

### 1. In-Page Stealth HUD (`Alt+S`) & Exam Shield
- **Platform-Aware Problem Extractor**: Extracts clean problem statements and titles directly from **LeetCode** (`[data-track-load="description_content"]`, `.elfjS`), **HackerRank**, **Codeforces**, **GeeksForGeeks**, and **CodeChef** without capturing navigation bars, login banners, or comment threads.
- **Toolbar Language Auto-Detect**: Reads both standard `<select>` dropdowns and modern IDE language toolbar buttons (e.g., `Java`, `Python3`, `C++`, `JavaScript`) near Monaco/CodeMirror editors.
- **Stealth Controls**:
  - `Alt+S`: Toggle Stealth HUD on the active page.
  - `Alt+H` or `Esc`: Instant Panic Hide / abort active typing.
  - **Camo**: Translucent mode to blend over bright backgrounds.
  - **Exam Shield**: Protects HUD focus from accidental `blur` / tab-switch listeners during HUD interaction.

### 2. High-Accuracy Google Gemini 2.5 AI Engine
- **Verification Reasoning**: Uses Gemini 2.5 `thinkingBudget` (`512` for coding/MCQs/aptitude/SQL/output-tracing, `256` for short queries, `2048` on `gemini-2.5-pro`) with `temperature: 0.0` so logic, constraints, edge cases, and options are verified before output.
- **Optimal Competitive Code**: Prioritizes asymptotically optimal $O(N)$ / $O(\log N)$ algorithms and primitive arrays (`int[128]`, `int[256]`, `int[]`) over slower boxed collections (`HashMap<Character, Integer>`) for minimal memory and top-percentile runtime.
- **Resilient Streaming & Failover**: Streams responses via SSE (`streamGenerateContent`), flushes trailing SSE frames cleanly, rejects interrupted single-line stubs from cache, and falls back across candidate models on `429`/`503` transient errors.
- **Fresh Retry**: Clicking **Retry** passes `skipCache: true` to force a fresh generation.

### 3. Universal Auto-Typing Engine (Up to 15,000 WPM)
- **Editor Support**: Works with **Monaco Editor** (via MAIN-world `executeDeepCodePaste` + editor option management), **Ace Editor**, **CodeMirror (v5 & v6)**, `<textarea>`, `<input>`, and `contenteditable` fields.
- **Modes**: `Character` (char-by-char), `Word` (word-by-word), `Line` (line-by-line), `Paragraph` (full block), and `Instant` (atomic insert).
- **Emergency Stop Pill**: Floating on-page status badge shows live progress with an instant `STOP (ESC)` control.

### 4. Smart Clipboard, Scanner, Quiz Extractor & PDF Reports
- **Smart Clipboard**: Auto-captures copied content, categorizes (`Code`, `Question`, `Article`, `Text`), supports pinning, search, category filters, and rejects sensitive secrets/API tokens automatically.
- **Page Scanner & Question Extractor**: Extracts headings, semantic paragraphs, code blocks, numbered questions, and A-D MCQ choices with confidence scores.
- **Formatted PDF Export**: Generates clean multi-page A4 PDF 1.4 activity reports from Options or Clipboard with KPI summary cards, table/card borders, aligned headers & footers, and masked API keys.

---

## Speed & Mode Matrix

| Preset | Speed (WPM) | Behavior | Recommended Use Case |
| :--- | :---: | :--- | :--- |
| **Human** | `60 - 300` | Randomized human keystroke rhythm (`30ms - 120ms`) | Natural typing cadence, exam portals |
| **Fast** | `800` | Rapid steady keystrokes | Forms, notes, standard coding |
| **Ultra / Turbo** | `2500 - 15000` | High-throughput batch typing (`5k` / `10k` / `15k` Max) | Large multi-file solutions |
| **Instant** | Unlimited (`0ms`) | Direct atomic insertion (`Paste Now` / `Instant`) | Offline editors, fast full-code insertion |

---

## Architecture

```
+------------------------------------------------------------------------------------+
|                             CHROME EXTENSION (MANIFEST V3)                         |
+------------------------------------------------------------------------------------+
                                         |
      +----------------------------------+----------------------------------+
      |                                  |                                  |
      v                                  v                                  v
+-----------------------+   +------------------------+   +------------------------+
|   POPUP & OPTIONS     |   |   BACKGROUND WORKER    |   |     CONTENT SCRIPT     |
|  popup.js / options.js|   |   service-worker.js    |   |    content-main.js     |
+-----------------------+   +------------------------+   +------------------------+
| - 1-2-3 Command Flow  |   | - Gemini 2.5 SSE Router|   | - Stealth HUD (Alt+S)  |
| - S/M/L Compact Views |   | - MAIN-World Monaco API|   | - Universal Typer      |
| - Theme & Custom Modals|  | - chrome.storage.local |   | - LeetCode/IDE Grabber |
| - A4 PDF Export Call  |   | - LRU Cache & Warmup   |   | - Target Picker & ESC  |
+-----------------------+   +------------------------+   +------------------------+
                                         |
                                         v
                            +------------------------+
                            |    SHARED MODULES      |
                            |  shared/pdf-export.js  |
                            +------------------------+
```

---

## Project Structure

```
SmartCopyPaste-Pro/
|-- manifest.json               # Manifest V3 configuration (v2.0.0)
|-- README.md                   # Project documentation
|-- create-icons.py             # Python PNG icon generator
|-- Install-SmartPastePro.bat   # Windows desktop shortcut installer
|-- SmartPastePro.exe           # Standalone Windows desktop executable
|-- SmartPastePro.apk           # Prebuilt Android APK
|-- SmartPastePro-Extension.zip # Packaged Chromium extension archive
|-- .github/
|   `-- workflows/
|       `-- build-apk.yml       # GitHub Actions Android APK workflow
|-- background/
|   `-- service-worker.js       # Gemini router, MAIN-world editor hooks, storage, cache
|-- content/
|   |-- content-main.js         # Stealth HUD, page grabber, typing engine, target picker
|   `-- content-styles.css      # Page target picker & floating pill styles
|-- popup/
|   |-- popup.html              # Slim-rail Studio popup UI (6 tabs + feature tour modal)
|   |-- popup.css               # Dark/Light theme & compact window size stylesheets
|   `-- popup.js                # Dashboard, Gemini studio, clipboard, scanner, typing controller
|-- options/
|   |-- options.html            # Full-page extension settings & analytics
|   |-- options.css             # Options studio stylesheet
|   `-- options.js              # Settings persistence, Gemini key test, PDF/JSON export
|-- shared/
|   `-- pdf-export.js           # Client-side A4 PDF 1.4 report generator
|-- desktop/
|   `-- SmartPastePro.cs        # Windows native SendKeys desktop source
|-- docs/
|   `-- images/                 # README hero banner & feature showcase visuals
|-- mobile/                     # Mobile PWA shell
|-- icons/                      # 16, 32, 48, 128 PNG extension icons
`-- tests/
    `-- test-suite.js           # Automated verification suite (16 checks)
```

---

## Installation & Setup

### Chrome / Edge / Brave / Arc (Unpacked Extension)
1. Clone or download this repository:
   ```bash
   git clone https://github.com/nanthishvaran17/SmartCopyPaste-Pro.git
   ```
2. Open `chrome://extensions/` in your Chromium browser.
3. Enable **Developer mode** (top-right).
4. Click **Load unpacked** and select the `SmartCopyPaste-Pro` folder.
5. Pin **SmartPaste Pro** from the browser Extensions toolbar icon.
6. Open **Settings** (or Step 2 in the popup), paste your Google Gemini API key, and click **Test Key**.

> **Tip:** After pulling updates or editing extension files, click **Reload** on the extension card in `chrome://extensions/` and refresh any open coding tabs (`F5`) so the updated content script connects cleanly.

---

## Desktop & Mobile Ecosystem

- **Windows Desktop App (`SmartPastePro.exe`)**: Native Windows binary with configurable focus countdown and OS keystroke emulation (`desktop/SmartPastePro.cs`) plus `Install-SmartPastePro.bat` for desktop shortcut creation.
- **Android APK & PWA**: `SmartPastePro.apk` (built via `.github/workflows/build-apk.yml`), mobile PWA (`mobile/`), or load `SmartPastePro-Extension.zip` inside Kiwi Browser on Android.

---

## Automated Verification Suite

Run the full test suite and Node syntax validation:

```bash
node tests/test-suite.js
```

Latest verified test output:

```text
====================================================
   SmartPaste Pro – Comprehensive Test Suite       
====================================================

  [PASS] Manifest V3 structure and permissions verification
  [PASS] Verify all 4 required PNG icons exist and have non-zero size
  [PASS] Security: Sensitive credentials and API tokens are rejected
  [PASS] Category Detection: Correctly classifies code, questions, articles, and text
  [PASS] Smart Paste: Text cleaning removes excessive whitespace and Windows CRLF
  [PASS] Question Extractor: Extracts numbered questions and MCQ choices A-D
  [PASS] Typing Engine: Keystroke delay calculation logic
  [PASS] Typing Engine: Tokenization for Character, Word, Line, and Paragraph modes
  [PASS] Data Architecture: Backup export and import schema fidelity
  [PASS] All mandatory project files are present and non-empty
  [PASS] Typing Engine: Ultra-high speed (up to 15000 WPM) and Instant mode handling
  [PASS] UI Integrity: Verify zero emojis in HTML, CSS, and JS
  [PASS] Gemini AI Studio: Dedicated Gemini dispatch & removed ChatGPT/Claude UI providers
  [PASS] Service Worker: saveSettings deep-merges apiKeys, Gemini falls back on 503, and pinned clips sort first
  [PASS] Syntax validation across background, content, popup, options, and shared scripts
  [PASS] PDF Export: Generates valid PDF 1.4 with aligned headers, footers, pagination, and redacted keys

----------------------------------------------------
Results: 16 / 16 tests passed.
----------------------------------------------------

>>> ALL AUTOMATED TESTS EXECUTED AND PASSED SUCCESSFULLY! <<<
```

---

## Privacy & Security

- **100% Local Storage**: Clipboard history, extracted questions, sessions, and settings live locally inside `chrome.storage.local`.
- **Zero Tracking**: No third-party telemetry, analytics beacons, or external servers beyond direct user-initiated Google Gemini API calls.
- **Credential & Token Guard**: Built-in filters prevent passwords, secret keys, and authorization tokens from being captured into clipboard history, and API keys are masked in exported PDF reports.

---

## License

Licensed under the MIT License. Issues and Pull Requests are welcome at [SmartCopyPaste-Pro](https://github.com/nanthishvaran17/SmartCopyPaste-Pro).
