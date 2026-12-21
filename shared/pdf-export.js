(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SmartPastePDF = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PAGE_W = 595.28; // A4 width in pt
  const PAGE_H = 841.89; // A4 height in pt
  const MARGIN_L = 42;
  const MARGIN_R = 42;
  const CONTENT_W = PAGE_W - MARGIN_L - MARGIN_R;
  const BODY_TOP = 754;
  const BODY_BOTTOM = 62;

  function toPdfSafe(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/\t/g, '  ')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\u2026/g, '...')
      .replace(/\u2022/g, '*')
      .replace(/\u00B7/g, '|')
      .replace(/[\u2190-\u21FF]/g, '->')
      .replace(/[^\x20-\x7E\n]/g, '?');
  }

  function escapePdfString(str) {
    return toPdfSafe(str)
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');
  }

  function approxTextWidth(text, fontSize, isMono = false) {
    if (!text) return 0;
    if (isMono) return text.length * fontSize * 0.6;
    let width = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if ('ilI.,:;|!\'"` '.includes(ch)) width += 0.28;
      else if ('mwMW@%#'.includes(ch)) width += 0.78;
      else if (ch >= 'A' && ch <= 'Z') width += 0.64;
      else width += 0.51;
    }
    return width * fontSize;
  }

  function wrapLine(line, maxWidth, fontSize, isMono = false) {
    const clean = toPdfSafe(line).replace(/\n/g, '');
    if (!clean) return [''];
    const maxChars = Math.max(20, Math.floor(maxWidth / (fontSize * (isMono ? 0.6 : 0.52))));
    if (clean.length <= maxChars) return [clean];

    const out = [];
    let rest = clean;
    while (rest.length > maxChars) {
      let splitAt = -1;
      for (let i = maxChars; i >= Math.floor(maxChars * 0.45); i--) {
        if (rest[i] === ' ' || rest[i] === ',' || rest[i] === ';' || rest[i] === ')') {
          splitAt = i + (rest[i] === ' ' ? 0 : 1);
          break;
        }
      }
      if (splitAt <= 0) splitAt = maxChars;
      out.push(rest.slice(0, splitAt).trimEnd());
      rest = rest.slice(splitAt).trimStart();
    }
    if (rest.length > 0) out.push(rest);
    return out;
  }

  function formatDisplayDate(iso) {
    const d = iso ? new Date(iso) : new Date();
    if (Number.isNaN(d.getTime())) return String(iso || '');
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function rgbFill(r, g, b) {
    return `${(r / 255).toFixed(3)} ${(g / 255).toFixed(3)} ${(b / 255).toFixed(3)} rg`;
  }

  function rgbStroke(r, g, b) {
    return `${(r / 255).toFixed(3)} ${(g / 255).toFixed(3)} ${(b / 255).toFixed(3)} RG`;
  }

  function drawText(cmds, fontKey, size, x, y, text, color = [15, 23, 42]) {
    cmds.push(rgbFill(color[0], color[1], color[2]));
    cmds.push(`BT /${fontKey} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${escapePdfString(text)}) Tj ET`);
  }

  function drawRect(cmds, x, y, w, h, fillColor, strokeColor = null, lineWidth = 0.75) {
    cmds.push('q');
    if (fillColor) cmds.push(rgbFill(fillColor[0], fillColor[1], fillColor[2]));
    if (strokeColor) {
      cmds.push(rgbStroke(strokeColor[0], strokeColor[1], strokeColor[2]));
      cmds.push(`${lineWidth} w`);
    }
    const op = fillColor && strokeColor ? 'B' : fillColor ? 'f' : 'S';
    cmds.push(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re ${op}`);
    cmds.push('Q');
  }

  function drawLine(cmds, x1, y1, x2, y2, color = [203, 213, 225], width = 0.75) {
    cmds.push('q');
    cmds.push(rgbStroke(color[0], color[1], color[2]));
    cmds.push(`${width} w`);
    cmds.push(`${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
    cmds.push('Q');
  }

  function generateReportPDF(data = {}) {
    const exportedAt = formatDisplayDate(data.exportedAt);
    const version = toPdfSafe(data.version || '2.0.0');
    const clipboard = Array.isArray(data.clipboard_history) ? data.clipboard_history : [];
    const pagesData = Array.isArray(data.scanned_pages) ? data.scanned_pages : [];
    const questions = Array.isArray(data.extracted_questions) ? data.extracted_questions : [];
    const sessions = Array.isArray(data.typing_sessions) ? data.typing_sessions : [];
    const settings = data.settings || {};

    const pages = [];
    let cmds = [];
    let y = BODY_TOP;

    const newPage = () => {
      if (cmds.length > 0) pages.push(cmds);
      cmds = [];
      y = BODY_TOP;
    };

    const ensureSpace = (neededHeight) => {
      if (y - neededHeight < BODY_BOTTOM) {
        newPage();
      }
    };

    const addSectionHeader = (title, countText = '') => {
      ensureSpace(36);
      y -= 6;
      drawRect(cmds, MARGIN_L, y - 3, 3.5, 14, [37, 99, 235]);
      drawText(cmds, 'F2', 11, MARGIN_L + 10, y, title.toUpperCase(), [15, 23, 42]);
      if (countText) {
        const w = approxTextWidth(countText, 8.5, false);
        drawText(cmds, 'F1', 8.5, PAGE_W - MARGIN_R - w, y + 1, countText, [100, 116, 139]);
      }
      y -= 9;
      drawLine(cmds, MARGIN_L, y, PAGE_W - MARGIN_R, y, [226, 232, 240], 0.75);
      y -= 14;
    };

    // Start Page 1
    newPage();

    // Executive Summary Box
    const boxH = 54;
    drawRect(cmds, MARGIN_L, y - boxH + 10, CONTENT_W, boxH, [248, 250, 252], [203, 213, 225], 0.8);
    const cols = [
      { label: 'CLIPBOARD CLIPS', value: String(clipboard.length) },
      { label: 'SCANNED PAGES', value: String(pagesData.length) },
      { label: 'QUESTIONS', value: String(questions.length) },
      { label: 'TYPING SESSIONS', value: String(sessions.length) }
    ];
    const colW = CONTENT_W / cols.length;
    cols.forEach((c, idx) => {
      const cx = MARGIN_L + idx * colW + 14;
      if (idx > 0) {
        drawLine(cmds, MARGIN_L + idx * colW, y - boxH + 18, MARGIN_L + idx * colW, y + 2, [226, 232, 240], 0.6);
      }
      drawText(cmds, 'F2', 7.5, cx, y - 5, c.label, [100, 116, 139]);
      drawText(cmds, 'F2', 15, cx, y - 27, c.value, [37, 99, 235]);
    });
    y -= boxH + 12;

    // 1. Clipboard History
    addSectionHeader('Clipboard History', `${clipboard.length} item(s)`);
    if (clipboard.length === 0) {
      drawText(cmds, 'F1', 9.5, MARGIN_L + 6, y, 'No clipboard items recorded.', [100, 116, 139]);
      y -= 18;
    } else {
      clipboard.forEach((item, idx) => {
        const rawText = toPdfSafe(item.text || '');
        const isCode = item.category === 'code';
        const fontKey = isCode ? 'F3' : 'F1';
        const fontSize = isCode ? 8.2 : 9;
        const lineH = isCode ? 11 : 12.5;
        const innerW = CONTENT_W - 22;

        const rawLines = rawText.split('\n');
        const wrappedLines = [];
        for (const rl of rawLines) {
          const parts = wrapLine(rl, innerW, fontSize, isCode);
          for (const p of parts) {
            wrappedLines.push(p);
            if (wrappedLines.length >= 48) break;
          }
          if (wrappedLines.length >= 48) break;
        }
        const totalWrappedNote = rawLines.length > 48 || rawText.length > 3600
          ? `[... truncated for compact PDF (${rawText.length.toLocaleString()} total chars) ...]`
          : '';
        if (totalWrappedNote) wrappedLines.push(totalWrappedNote);

        ensureSpace(44);
        const cat = toPdfSafe(item.category || 'general').toUpperCase();
        const metaParts = [
          `#${idx + 1}  [${cat}]`,
          item.label ? `Label: ${item.label}` : '',
          `${item.wordCount || 0} words | ${(item.charCount || rawText.length).toLocaleString()} chars`,
          formatDisplayDate(item.timestamp)
        ].filter(Boolean).join('   |   ');

        drawRect(cmds, MARGIN_L, y - 5, CONTENT_W, 18, [241, 245, 249], [226, 232, 240], 0.5);
        drawText(cmds, 'F2', 8.2, MARGIN_L + 8, y, metaParts.slice(0, 96), [30, 41, 59]);
        y -= 20;

        for (const wl of wrappedLines) {
          if (y - lineH < BODY_BOTTOM) {
            newPage();
            drawText(cmds, 'F2', 8, MARGIN_L, y, `#${idx + 1} [${cat}] (continued)`, [100, 116, 139]);
            y -= 14;
          }
          drawLine(cmds, MARGIN_L + 4, y - 2, MARGIN_L + 4, y + lineH - 2, [203, 213, 225], 1.2);
          drawText(cmds, fontKey, fontSize, MARGIN_L + 12, y, wl, [30, 41, 59]);
          y -= lineH;
        }
        y -= 10;
      });
    }

    // 2. Extracted Questions
    if (questions.length > 0) {
      addSectionHeader('Extracted Questions', `${questions.length} item(s)`);
      questions.slice(0, 100).forEach((q, idx) => {
        ensureSpace(34);
        const qTitle = `${q.number || idx + 1}. [${(q.type || 'open').toUpperCase()}] ${toPdfSafe(q.text || '')}`;
        const qLines = wrapLine(qTitle, CONTENT_W - 12, 9.2, false);
        qLines.forEach((line, lIdx) => {
          ensureSpace(14);
          drawText(cmds, lIdx === 0 ? 'F2' : 'F1', 9.2, MARGIN_L + 4, y, line, [15, 23, 42]);
          y -= 13;
        });
        if (Array.isArray(q.options)) {
          q.options.forEach((opt) => {
            const optText = `   ${opt.letter || ''}. ${toPdfSafe(opt.text || '')}`;
            wrapLine(optText, CONTENT_W - 24, 8.8, false).forEach((ol) => {
              ensureSpace(12);
              drawText(cmds, 'F1', 8.8, MARGIN_L + 14, y, ol, [71, 85, 105]);
              y -= 12;
            });
          });
        }
        y -= 6;
      });
    }

    // 3. Scanned Pages
    if (pagesData.length > 0) {
      addSectionHeader('Scanned Pages', `${pagesData.length} page(s)`);
      pagesData.slice(0, 50).forEach((p, idx) => {
        ensureSpace(28);
        const title = `${idx + 1}. ${toPdfSafe(p.title || 'Untitled Page')}`;
        wrapLine(title, CONTENT_W - 10, 9.2, false).forEach((tl) => {
          ensureSpace(13);
          drawText(cmds, 'F2', 9.2, MARGIN_L + 4, y, tl, [15, 23, 42]);
          y -= 13;
        });
        const info = `${toPdfSafe(p.domain || '')}  |  ${p.wordCount || 0} words  |  ${formatDisplayDate(p.timestamp)}`;
        drawText(cmds, 'F1', 8.3, MARGIN_L + 12, y, info.slice(0, 95), [100, 116, 139]);
        y -= 16;
      });
    }

    // 4. Typing Sessions
    addSectionHeader('Typing Sessions', `${sessions.length} session(s)`);
    if (sessions.length === 0) {
      drawText(cmds, 'F1', 9.5, MARGIN_L + 6, y, 'No typing sessions recorded.', [100, 116, 139]);
      y -= 18;
    } else {
      ensureSpace(24);
      drawRect(cmds, MARGIN_L, y - 4, CONTENT_W, 16, [241, 245, 249], [226, 232, 240], 0.5);
      drawText(cmds, 'F2', 8, MARGIN_L + 8, y, 'MODE', [71, 85, 105]);
      drawText(cmds, 'F2', 8, MARGIN_L + 110, y, 'SPEED', [71, 85, 105]);
      drawText(cmds, 'F2', 8, MARGIN_L + 200, y, 'LENGTH', [71, 85, 105]);
      drawText(cmds, 'F2', 8, MARGIN_L + 300, y, 'STATUS', [71, 85, 105]);
      drawText(cmds, 'F2', 8, MARGIN_L + 390, y, 'TIMESTAMP', [71, 85, 105]);
      y -= 18;

      sessions.slice(0, 60).forEach((s, idx) => {
        ensureSpace(15);
        if (idx % 2 === 1) {
          drawRect(cmds, MARGIN_L, y - 3, CONTENT_W, 13, [248, 250, 252], null);
        }
        drawText(cmds, 'F1', 8.5, MARGIN_L + 8, y, toPdfSafe(s.mode || 'character').toUpperCase(), [30, 41, 59]);
        drawText(cmds, 'F1', 8.5, MARGIN_L + 110, y, `${s.speed || 60} WPM`, [30, 41, 59]);
        drawText(cmds, 'F1', 8.5, MARGIN_L + 200, y, `${(s.textLength || 0).toLocaleString()} chars`, [30, 41, 59]);
        drawText(
          cmds,
          'F2',
          8.5,
          MARGIN_L + 300,
          y,
          s.completed ? 'Completed' : 'Partial',
          s.completed ? [5, 150, 105] : [180, 83, 9]
        );
        drawText(cmds, 'F1', 8.2, MARGIN_L + 390, y, formatDisplayDate(s.timestamp), [100, 116, 139]);
        y -= 14;
      });
      y -= 8;
    }

    // 5. Settings & Privacy Summary (API Keys Redacted)
    addSectionHeader('Configuration & Privacy Summary');
    const geminiConfigured = Boolean(settings?.apiKeys?.gemini);
    const settingsRows = [
      ['Theme', toPdfSafe(settings.theme || 'dark')],
      ['Default Typing Mode / Speed', `${toPdfSafe(settings.typingMode || 'character')} (${settings.typingSpeed || 60} WPM)`],
      ['Gemini Model Preference', toPdfSafe(settings.geminiModel || 'auto')],
      ['Default Code Language', toPdfSafe(settings.aiLanguage || 'auto')],
      ['AI Output Style', toPdfSafe(settings.aiStyle || 'code-only')],
      ['Gemini API Key', geminiConfigured ? 'Configured (Redacted for Security)' : 'Not Configured']
    ];
    settingsRows.forEach(([k, v]) => {
      ensureSpace(15);
      drawText(cmds, 'F2', 8.8, MARGIN_L + 8, y, `${k}:`, [71, 85, 105]);
      drawText(cmds, 'F1', 8.8, MARGIN_L + 195, y, v, [15, 23, 42]);
      y -= 14;
    });

    if (cmds.length > 0) pages.push(cmds);

    // Paint consistent Header and Footer on every page
    const totalPages = pages.length;
    const pageStreams = pages.map((bodyCmds, pageIdx) => {
      const pageNum = pageIdx + 1;
      const chrome = [];

      // Header band
      drawRect(chrome, MARGIN_L, 780, CONTENT_W, 34, [15, 23, 42], null);
      drawRect(chrome, MARGIN_L, 780, 5, 34, [37, 99, 235], null);
      drawText(chrome, 'F2', 11.5, MARGIN_L + 14, 799, 'SmartPaste Pro', [255, 255, 255]);
      drawText(chrome, 'F1', 8.2, MARGIN_L + 14, 787, 'Activity, Clipboard & Typing Report', [147, 197, 253]);

      const rightHeader = `v${version}  |  Exported ${exportedAt}`;
      const rhWidth = approxTextWidth(rightHeader, 8.2, false);
      drawText(chrome, 'F1', 8.2, PAGE_W - MARGIN_R - 12 - rhWidth, 793, rightHeader, [203, 213, 225]);
      drawLine(chrome, MARGIN_L, 772, PAGE_W - MARGIN_R, 772, [203, 213, 225], 0.8);

      // Footer bar
      drawLine(chrome, MARGIN_L, 46, PAGE_W - MARGIN_R, 46, [203, 213, 225], 0.75);
      drawText(chrome, 'F1', 8, MARGIN_L, 31, `SmartPaste Pro v${version}  |  100% Local Privacy Report`, [100, 116, 139]);
      const pageLabel = `Page ${pageNum} of ${totalPages}`;
      const plWidth = approxTextWidth(pageLabel, 8.5, false);
      drawText(chrome, 'F2', 8.5, PAGE_W - MARGIN_R - plWidth, 31, pageLabel, [51, 65, 85]);

      return [...chrome, ...bodyCmds].join('\n');
    });

    // Assemble valid PDF 1.4 document with exact byte xref offsets
    const objects = [];
    const addObj = (body) => {
      objects.push(body);
      return objects.length;
    };

    const catalogId = addObj(''); // 1
    const pagesId = addObj('');   // 2
    const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
    const fontMonoId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');

    const pageIds = [];
    for (const streamContent of pageStreams) {
      const streamBytes = new TextEncoder().encode(streamContent).length;
      const contentId = addObj(`<< /Length ${streamBytes} >>\nstream\n${streamContent}\nendstream`);
      const pageId = addObj(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
        `/Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R /F3 ${fontMonoId} 0 R >> >> ` +
        `/Contents ${contentId} 0 R >>`
      );
      pageIds.push(pageId);
    }

    objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

    const chunks = ['%PDF-1.4\n'];
    const offsets = [0];
    const encoder = new TextEncoder();
    let byteCursor = encoder.encode(chunks[0]).length;

    objects.forEach((objBody, i) => {
      offsets.push(byteCursor);
      const entry = `${i + 1} 0 obj\n${objBody}\nendobj\n`;
      chunks.push(entry);
      byteCursor += encoder.encode(entry).length;
    });

    const xrefOffset = byteCursor;
    const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
    for (let i = 1; i < offsets.length; i++) {
      xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }
    const trailer = `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

    chunks.push(xrefLines.join(''), trailer);
    return encoder.encode(chunks.join(''));
  }

  return { generateReportPDF, toPdfSafe };
});
