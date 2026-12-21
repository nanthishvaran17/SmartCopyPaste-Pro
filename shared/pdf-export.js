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
  const BORDER_M = 18;   // Outer page frame margin
  const MARGIN_L = 38;
  const MARGIN_R = 38;
  const CONTENT_W = PAGE_W - MARGIN_L - MARGIN_R; // 519.28 pt
  const BODY_TOP = 736;
  const BODY_BOTTOM = 60;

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
    const maxChars = Math.max(20, Math.floor(maxWidth / (fontSize * (isMono ? 0.605 : 0.53))));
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
        return true;
      }
      return false;
    };

    const addSectionHeader = (title, countText = '') => {
      ensureSpace(44);
      y -= 4;
      drawRect(cmds, MARGIN_L, y - 3, 4, 15, [37, 99, 235]);
      drawText(cmds, 'F2', 11.5, MARGIN_L + 11, y, title.toUpperCase(), [15, 23, 42]);
      if (countText) {
        const w = approxTextWidth(countText, 8.5, false);
        drawText(cmds, 'F2', 8.5, PAGE_W - MARGIN_R - w, y + 1, countText, [100, 116, 139]);
      }
      y -= 10;
      drawLine(cmds, MARGIN_L, y, PAGE_W - MARGIN_R, y, [203, 213, 225], 0.85);
      y -= 16;
    };

    newPage();

    // ─── Executive Summary KPI Cards (4 Equal Framed Cards) ──────────────────
    const cardGap = 10;
    const cardW = (CONTENT_W - cardGap * 3) / 4;
    const cardH = 56;
    const cardBottom = y - cardH + 10;
    const kpis = [
      { label: 'CLIPBOARD CLIPS', value: String(clipboard.length), accent: [37, 99, 235] },
      { label: 'SCANNED PAGES', value: String(pagesData.length), accent: [5, 150, 105] },
      { label: 'QUESTIONS', value: String(questions.length), accent: [124, 58, 237] },
      { label: 'TYPING SESSIONS', value: String(sessions.length), accent: [217, 119, 6] }
    ];

    kpis.forEach((k, idx) => {
      const cx = MARGIN_L + idx * (cardW + cardGap);
      drawRect(cmds, cx, cardBottom, cardW, cardH, [248, 250, 252], [203, 213, 225], 0.8);
      drawRect(cmds, cx, cardBottom + cardH - 3.5, cardW, 3.5, k.accent);
      drawText(cmds, 'F2', 7.2, cx + 11, cardBottom + cardH - 19, k.label, [100, 116, 139]);
      drawText(cmds, 'F2', 17, cx + 11, cardBottom + 13, k.value, [15, 23, 42]);
    });
    y = cardBottom - 20;

    // ─── 1. Clipboard History ────────────────────────────────────────────────
    addSectionHeader('Clipboard History', `${clipboard.length} item(s)`);
    if (clipboard.length === 0) {
      drawText(cmds, 'F1', 9.5, MARGIN_L + 8, y, 'No clipboard items recorded.', [100, 116, 139]);
      y -= 20;
    } else {
      clipboard.forEach((item, idx) => {
        const rawText = toPdfSafe(item.text || '');
        const isCode = item.category === 'code';
        const fontKey = isCode ? 'F3' : 'F1';
        const fontSize = isCode ? 8.2 : 9.2;
        const lineH = isCode ? 12.2 : 13.5;
        const padX = 12;
        const innerW = CONTENT_W - padX * 2;

        // Wrap cleanly, capping huge minified blobs at 26 lines for clean readability
        const rawLines = rawText.split('\n');
        const maxLines = 26;
        const wrappedLines = [];
        let wasTruncated = false;
        for (const rl of rawLines) {
          const parts = wrapLine(rl, innerW, fontSize, isCode);
          for (const p of parts) {
            if (wrappedLines.length >= maxLines) {
              wasTruncated = true;
              break;
            }
            wrappedLines.push(p);
          }
          if (wasTruncated) break;
        }
        if (wasTruncated || rawText.length > 2600) {
          wrappedLines.push(`[... truncated for neat PDF layout (${rawText.length.toLocaleString()} total chars) ...]`);
        }

        ensureSpace(56);
        const cat = toPdfSafe(item.category || 'general').toUpperCase();
        const metaLeft = `#${idx + 1}  [${cat}]${item.label ? '  ' + toPdfSafe(item.label) : ''}`;
        const metaRight = `${item.wordCount || 0} words  |  ${(item.charCount || rawText.length).toLocaleString()} chars  |  ${formatDisplayDate(item.timestamp)}`;

        // Item Header Bar (continuous 3pt left accent bar matching body box)
        const hdrH = 22;
        const accentColor = isCode ? [37, 99, 235] : [148, 163, 184];
        drawRect(cmds, MARGIN_L, y - 6, CONTENT_W, hdrH, [241, 245, 249], [203, 213, 225], 0.75);
        drawRect(cmds, MARGIN_L, y - 6, 3, hdrH, accentColor);
        drawText(cmds, 'F2', 8.5, MARGIN_L + 11, y + 1, metaLeft.slice(0, 48), [30, 64, 175]);
        const mrWidth = approxTextWidth(metaRight, 8, false);
        drawText(cmds, 'F1', 8, PAGE_W - MARGIN_R - 10 - mrWidth, y + 1, metaRight, [100, 116, 139]);
        y -= 10;

        // Render code/text body inside crisp framed blocks per page slice
        let lineIdx = 0;
        while (lineIdx < wrappedLines.length) {
          const availLines = Math.floor((y - BODY_BOTTOM - 16) / lineH);
          if (availLines < 2) {
            newPage();
            drawText(cmds, 'F2', 8, MARGIN_L, y, `#${idx + 1} [${cat}] (continued)`, [100, 116, 139]);
            y -= 14;
            continue;
          }

          const sliceCount = Math.min(availLines, wrappedLines.length - lineIdx);
          const slice = wrappedLines.slice(lineIdx, lineIdx + sliceCount);
          const boxTop = y + 4;
          const padTop = 12;
          const padBottom = 9;
          const sliceBoxH = padTop + slice.length * lineH + padBottom;
          const boxBottom = boxTop - sliceBoxH;

          drawRect(cmds, MARGIN_L, boxBottom, CONTENT_W, sliceBoxH, [252, 253, 255], [203, 213, 225], 0.7);
          drawRect(cmds, MARGIN_L, boxBottom, 3, sliceBoxH, isCode ? [37, 99, 235] : [148, 163, 184]);

          let ty = boxTop - padTop - 2;
          for (const wl of slice) {
            drawText(cmds, fontKey, fontSize, MARGIN_L + padX, ty, wl, [30, 41, 59]);
            ty -= lineH;
          }

          y = boxBottom - 12;
          lineIdx += sliceCount;

          if (lineIdx < wrappedLines.length) {
            newPage();
            drawText(cmds, 'F2', 8, MARGIN_L, y, `#${idx + 1} [${cat}] (continued)`, [100, 116, 139]);
            y -= 14;
          }
        }
        y -= 6;
      });
    }

    // ─── 2. Extracted Questions ──────────────────────────────────────────────
    if (questions.length > 0) {
      addSectionHeader('Extracted Questions', `${questions.length} item(s)`);
      questions.slice(0, 100).forEach((q, idx) => {
        const qTitle = `${q.number || idx + 1}. [${(q.type || 'open').toUpperCase()}] ${toPdfSafe(q.text || '')}`;
        const qLines = wrapLine(qTitle, CONTENT_W - 24, 9.2, false);
        const optLines = [];
        if (Array.isArray(q.options)) {
          q.options.forEach((opt) => {
            const oText = `${opt.letter || ''}. ${toPdfSafe(opt.text || '')}`;
            wrapLine(oText, CONTENT_W - 38, 8.8, false).forEach((ol) => optLines.push(ol));
          });
        }
        const totalH = 14 + qLines.length * 13.5 + optLines.length * 12.5 + 8;
        ensureSpace(Math.min(totalH, 160));

        const cardTop = y + 4;
        const cardHeight = 10 + qLines.length * 13.5 + optLines.length * 12.5 + 6;
        if (y - cardHeight >= BODY_BOTTOM) {
          drawRect(cmds, MARGIN_L, cardTop - cardHeight, CONTENT_W, cardHeight, [248, 250, 252], [226, 232, 240], 0.7);
        }

        y -= 8;
        qLines.forEach((line, lIdx) => {
          ensureSpace(15);
          drawText(cmds, lIdx === 0 ? 'F2' : 'F1', 9.2, MARGIN_L + 12, y, line, [15, 23, 42]);
          y -= 13.5;
        });
        optLines.forEach((ol) => {
          ensureSpace(13);
          drawText(cmds, 'F1', 8.8, MARGIN_L + 24, y, ol, [71, 85, 105]);
          y -= 12.5;
        });
        y -= 14;
      });
    }

    // ─── 3. Scanned Pages ────────────────────────────────────────────────────
    if (pagesData.length > 0) {
      addSectionHeader('Scanned Pages', `${pagesData.length} page(s)`);
      pagesData.slice(0, 50).forEach((p, idx) => {
        ensureSpace(38);
        drawRect(cmds, MARGIN_L, y - 24, CONTENT_W, 34, [248, 250, 252], [226, 232, 240], 0.7);
        const title = `${idx + 1}. ${toPdfSafe(p.title || 'Untitled Page')}`;
        drawText(cmds, 'F2', 9.2, MARGIN_L + 10, y - 2, wrapLine(title, CONTENT_W - 24, 9.2, false)[0], [15, 23, 42]);
        const info = `${toPdfSafe(p.domain || '')}  |  ${p.wordCount || 0} words  |  ${formatDisplayDate(p.timestamp)}`;
        drawText(cmds, 'F1', 8.3, MARGIN_L + 10, y - 16, info.slice(0, 90), [100, 116, 139]);
        y -= 42;
      });
    }

    // ─── 4. Typing Sessions Table (Bordered, Generous Row Height) ────────────
    addSectionHeader('Typing Sessions', `${sessions.length} session(s)`);
    if (sessions.length === 0) {
      drawText(cmds, 'F1', 9.5, MARGIN_L + 8, y, 'No typing sessions recorded.', [100, 116, 139]);
      y -= 20;
    } else {
      const colX = [MARGIN_L + 10, MARGIN_L + 112, MARGIN_L + 202, MARGIN_L + 302, MARGIN_L + 394];
      const drawTableHeader = () => {
        drawRect(cmds, MARGIN_L, y - 6, CONTENT_W, 20, [226, 232, 240], [203, 213, 225], 0.75);
        drawText(cmds, 'F2', 8, colX[0], y + 1, 'MODE', [30, 41, 59]);
        drawText(cmds, 'F2', 8, colX[1], y + 1, 'SPEED', [30, 41, 59]);
        drawText(cmds, 'F2', 8, colX[2], y + 1, 'LENGTH', [30, 41, 59]);
        drawText(cmds, 'F2', 8, colX[3], y + 1, 'STATUS', [30, 41, 59]);
        drawText(cmds, 'F2', 8, colX[4], y + 1, 'TIMESTAMP', [30, 41, 59]);
        y -= 22;
      };

      ensureSpace(44);
      drawTableHeader();

      sessions.slice(0, 60).forEach((s, idx) => {
        if (ensureSpace(20)) {
          drawTableHeader();
        }
        const rowH = 18;
        const rowBottom = y - 5;
        drawRect(
          cmds,
          MARGIN_L,
          rowBottom,
          CONTENT_W,
          rowH,
          idx % 2 === 1 ? [248, 250, 252] : [255, 255, 255],
          [226, 232, 240],
          0.5
        );
        drawText(cmds, 'F2', 8.3, colX[0], y + 1, toPdfSafe(s.mode || 'character').toUpperCase(), [30, 41, 59]);
        drawText(cmds, 'F1', 8.5, colX[1], y + 1, `${s.speed || 60} WPM`, [51, 65, 85]);
        drawText(cmds, 'F1', 8.5, colX[2], y + 1, `${(s.textLength || 0).toLocaleString()} chars`, [51, 65, 85]);

        const isDone = Boolean(s.completed);
        drawRect(
          cmds,
          colX[3] - 4,
          rowBottom + 3,
          64,
          12,
          isDone ? [209, 250, 229] : [254, 243, 199],
          isDone ? [16, 185, 129] : [245, 158, 11],
          0.4
        );
        drawText(
          cmds,
          'F2',
          7.8,
          colX[3] + 4,
          y + 1,
          isDone ? 'Completed' : 'Partial',
          isDone ? [6, 95, 70] : [146, 64, 14]
        );
        drawText(cmds, 'F1', 8.2, colX[4], y + 1, formatDisplayDate(s.timestamp), [100, 116, 139]);
        y -= rowH;
      });
      y -= 16;
    }

    // ─── 5. Configuration & Privacy Summary Card ────────────────────────────
    addSectionHeader('Configuration & Privacy Summary');
    const geminiConfigured = Boolean(settings?.apiKeys?.gemini);
    const settingsRows = [
      ['Interface Theme', toPdfSafe(settings.theme || 'dark')],
      ['Default Typing Mode / Speed', `${toPdfSafe(settings.typingMode || 'character')} (${settings.typingSpeed || 60} WPM)`],
      ['Gemini Model Preference', toPdfSafe(settings.geminiModel || 'auto')],
      ['Default Code Language', toPdfSafe(settings.aiLanguage || 'auto')],
      ['AI Output Style', toPdfSafe(settings.aiStyle || 'code-only')],
      ['Gemini API Key', geminiConfigured ? 'Configured (Redacted for Security)' : 'Not Configured']
    ];

    const cfgRowH = 20;
    ensureSpace(settingsRows.length * cfgRowH + 12);
    settingsRows.forEach(([k, v], idx) => {
      const rowBottom = y - 6;
      drawRect(
        cmds,
        MARGIN_L,
        rowBottom,
        CONTENT_W,
        cfgRowH,
        idx % 2 === 1 ? [248, 250, 252] : [255, 255, 255],
        [226, 232, 240],
        0.55
      );
      drawText(cmds, 'F2', 8.8, MARGIN_L + 12, y, k, [71, 85, 105]);
      drawText(
        cmds,
        'F1',
        8.8,
        MARGIN_L + 210,
        y,
        v,
        k === 'Gemini API Key' && geminiConfigured ? [5, 150, 105] : [15, 23, 42]
      );
      y -= cfgRowH;
    });

    if (cmds.length > 0) pages.push(cmds);

    // ─── Paint Header -> Body -> Footer (Preserves Clean Visual & Text Order) ─
    const totalPages = pages.length;
    const pageStreams = pages.map((bodyCmds, pageIdx) => {
      const pageNum = pageIdx + 1;
      const header = [];
      const footer = [];

      // Outer A4 Black Design Border Frame (classic double-rule + bold geometric corner brackets)
      const bx = BORDER_M;
      const by = BORDER_M;
      const bw = PAGE_W - BORDER_M * 2;
      const bh = PAGE_H - BORDER_M * 2;
      const black = [15, 15, 18];
      const charcoal = [55, 65, 81];

      // Crisp double black frame
      drawRect(header, bx, by, bw, bh, null, black, 1.45);
      drawRect(header, bx + 4, by + 4, bw - 8, bh - 8, null, charcoal, 0.55);

      // Decorative bold black corner L-brackets & corner square accents on all 4 corners
      const arm = 18;
      const sq = 4.5;
      const x1 = bx;
      const x2 = bx + bw;
      const y1 = by;
      const y2 = by + bh;

      // Top-Left corner
      drawLine(header, x1 - 1, y2 + 1, x1 + arm, y2 + 1, black, 2.4);
      drawLine(header, x1 - 1, y2 + 1, x1 - 1, y2 - arm, black, 2.4);
      drawRect(header, x1 + 2.5, y2 - 2.5 - sq, sq, sq, black);

      // Top-Right corner
      drawLine(header, x2 + 1, y2 + 1, x2 - arm, y2 + 1, black, 2.4);
      drawLine(header, x2 + 1, y2 + 1, x2 + 1, y2 - arm, black, 2.4);
      drawRect(header, x2 - 2.5 - sq, y2 - 2.5 - sq, sq, sq, black);

      // Bottom-Left corner
      drawLine(header, x1 - 1, y1 - 1, x1 + arm, y1 - 1, black, 2.4);
      drawLine(header, x1 - 1, y1 - 1, x1 - 1, y1 + arm, black, 2.4);
      drawRect(header, x1 + 2.5, y1 + 2.5, sq, sq, black);

      // Bottom-Right corner
      drawLine(header, x2 + 1, y1 - 1, x2 - arm, y1 - 1, black, 2.4);
      drawLine(header, x2 + 1, y1 - 1, x2 + 1, y1 + arm, black, 2.4);
      drawRect(header, x2 - 2.5 - sq, y1 + 2.5, sq, sq, black);

      // Header band (y = 766..806, cleanly inset inside top border)
      drawRect(header, MARGIN_L, 766, CONTENT_W, 40, [15, 23, 42], [15, 23, 42], 0.75);
      drawRect(header, MARGIN_L, 766, 4.5, 40, [37, 99, 235], null);
      drawText(header, 'F2', 12, MARGIN_L + 15, 789, 'SmartPaste Pro', [255, 255, 255]);
      drawText(header, 'F1', 8.5, MARGIN_L + 15, 775, 'Activity, Clipboard & Typing Report', [147, 197, 253]);

      const rightHeader = `v${version}  |  Exported ${exportedAt}`;
      const rhWidth = approxTextWidth(rightHeader, 8.5, false);
      drawText(header, 'F1', 8.5, PAGE_W - MARGIN_R - 14 - rhWidth, 783, rightHeader, [203, 213, 225]);
      drawLine(header, MARGIN_L, 756, PAGE_W - MARGIN_R, 756, [148, 163, 184], 0.9);

      // Footer bar (y = 30..48, cleanly above bottom page border)
      drawLine(footer, MARGIN_L, 48, PAGE_W - MARGIN_R, 48, [148, 163, 184], 0.85);
      drawText(footer, 'F1', 8.2, MARGIN_L, 33, `SmartPaste Pro v${version}  |  100% Local Privacy Report`, [71, 85, 105]);
      const pageLabel = `Page ${pageNum} of ${totalPages}`;
      const plWidth = approxTextWidth(pageLabel, 8.5, false);
      drawText(footer, 'F2', 8.5, PAGE_W - MARGIN_R - plWidth, 33, pageLabel, [15, 23, 42]);

      return [...header, ...bodyCmds, ...footer].join('\n');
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
