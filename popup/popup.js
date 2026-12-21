'use strict';

// ─── DOM Helpers ──────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const $$ = (sel) => document.querySelectorAll(sel);

function streamBG(data, onChunk) {
  return new Promise((resolve) => {
    try {
      const port = chrome.runtime.connect({ name: 'gemini-stream' });
      let settled = false;
      port.onMessage.addListener((msg) => {
        if (msg.type === 'chunk' && msg.text && onChunk) {
          onChunk(msg.text, msg.model);
        } else if (msg.type === 'done' && !settled) {
          settled = true;
          try { port.disconnect(); } catch {}
          resolve(msg);
        }
      });
      port.onDisconnect.addListener(() => {
        if (!settled) {
          settled = true;
          sendBG('generateAI', data).then(resolve).catch((err) => {
            resolve({ success: false, error: err?.message || 'Connection closed' });
          });
        }
      });
      port.postMessage({ action: 'streamAI', ...data });
    } catch {
      sendBG('generateAI', data).then(resolve).catch((err) => {
        resolve({ success: false, error: err?.message || 'Background error' });
      });
    }
  });
}

function sendBG(action, data = {}) {
  return chrome.runtime.sendMessage({ action, ...data });
}

const TOP_FRAME_ACTIONS = new Set(['scanPage', 'extractQuestions', 'ping', 'getSelectedText', 'toggleHUD']);

async function sendContent(tabId, payload, options = undefined) {
  const sendOpts = options || (TOP_FRAME_ACTIONS.has(payload?.action) ? { frameId: 0 } : undefined);
  try {
    return sendOpts
      ? await chrome.tabs.sendMessage(tabId, payload, sendOpts)
      : await chrome.tabs.sendMessage(tabId, payload);
  } catch (err) {
    const errMsg = (err && err.message) ? err.message : String(err);
    if (errMsg.includes('Receiving end does not exist') || errMsg.includes('Could not establish connection')) {
      try {
        await chrome.scripting.executeScript({
          target: sendOpts?.frameId === 0 ? { tabId, frameIds: [0] } : { tabId, allFrames: true },
          files: ['content/content-main.js']
        });
        await new Promise((resolve) => setTimeout(resolve, 90));
        return sendOpts
          ? await chrome.tabs.sendMessage(tabId, payload, sendOpts)
          : await chrome.tabs.sendMessage(tabId, payload);
      } catch (injectErr) {
        const iMsg = (injectErr && injectErr.message) ? injectErr.message : '';
        if (iMsg.includes('chrome://') || iMsg.includes('Cannot access a chrome') || iMsg.includes('webstore')) {
          throw new Error('Chrome blocks extensions on internal chrome:// pages and Web Store. Open any normal website or test page.');
        }
        throw new Error(iMsg || errMsg);
      }
    }
    throw err;
  }
}

let toastTimer = null;
function showToast(message, type = 'info', duration = 2500) {
  const toast = $('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.className = `toast toast--${type}`;
  toast.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.style.display = 'none';
  }, duration);
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return (
    d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) +
    ' ' +
    d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  );
}

function truncate(str, max = 65) {
  if (!str) return '';
  return str.length > max ? str.substring(0, max) + '…' : str;
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function downloadJSON(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadText(text, filename) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadPDFReport(data, filename) {
  if (!window.SmartPastePDF || typeof window.SmartPastePDF.generateReportPDF !== 'function') {
    throw new Error('PDF generator not loaded.');
  }
  const pdfBytes = window.SmartPastePDF.generateReportPDF(data);
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    return true;
  }
}

function showConfirmDialog({ title = 'Confirm', message = 'Are you sure?', confirmText = 'Confirm', danger = true } = {}) {
  return new Promise((resolve) => {
    const overlay = $('confirmModal');
    const titleEl = $('confirmModalTitle');
    const msgEl = $('confirmModalMessage');
    const acceptBtn = $('acceptConfirmModal');
    const cancelBtn = $('cancelConfirmModal');
    const closeBtn = $('closeConfirmModal');
    if (!overlay || !acceptBtn) return resolve(false);

    if (titleEl) titleEl.textContent = title;
    if (msgEl) msgEl.textContent = message;
    acceptBtn.textContent = confirmText;
    acceptBtn.className = danger ? 'btn btn--danger' : 'btn btn--primary';
    overlay.style.display = 'flex';

    const finish = (result) => {
      overlay.style.display = 'none';
      acceptBtn.removeEventListener('click', onAccept);
      cancelBtn?.removeEventListener('click', onCancel);
      closeBtn?.removeEventListener('click', onCancel);
      overlay.removeEventListener('click', onBackdrop);
      document.removeEventListener('keydown', onKey);
      resolve(result);
    };
    const onAccept = () => finish(true);
    const onCancel = () => finish(false);
    const onBackdrop = (e) => { if (e.target === overlay) finish(false); };
    const onKey = (e) => { if (e.key === 'Escape') finish(false); };

    acceptBtn.addEventListener('click', onAccept);
    cancelBtn?.addEventListener('click', onCancel);
    closeBtn?.addEventListener('click', onCancel);
    overlay.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKey);
    acceptBtn.focus();
  });
}

function showEditClipDialog(item) {
  return new Promise((resolve) => {
    const overlay = $('editClipModal');
    const labelEl = $('editClipLabel');
    const textEl = $('editClipText');
    const saveBtn = $('saveEditClipModal');
    const cancelBtn = $('cancelEditClipModal');
    const closeBtn = $('closeEditClipModal');
    if (!overlay || !textEl || !saveBtn) return resolve(null);

    if (labelEl) labelEl.value = item.label || '';
    textEl.value = item.text || '';
    overlay.style.display = 'flex';

    const finish = (result) => {
      overlay.style.display = 'none';
      saveBtn.removeEventListener('click', onSave);
      cancelBtn?.removeEventListener('click', onCancel);
      closeBtn?.removeEventListener('click', onCancel);
      overlay.removeEventListener('click', onBackdrop);
      document.removeEventListener('keydown', onKey);
      resolve(result);
    };
    const onSave = () => {
      const updatedText = textEl.value.trim();
      if (!updatedText) {
        showToast('Content cannot be empty.', 'warning');
        return;
      }
      finish({ text: updatedText, label: labelEl ? labelEl.value.trim() : '' });
    };
    const onCancel = () => finish(null);
    const onBackdrop = (e) => { if (e.target === overlay) finish(null); };
    const onKey = (e) => { if (e.key === 'Escape') finish(null); };

    saveBtn.addEventListener('click', onSave);
    cancelBtn?.addEventListener('click', onCancel);
    closeBtn?.addEventListener('click', onCancel);
    overlay.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKey);
    setTimeout(() => textEl.focus(), 40);
  });
}

// ─── Theme Management ─────────────────────────────────────────────────────────
let themeToggledByUser = false;

function applyPopupSize(size) {
  const valid = ['standard', 'medium', 'wide'].includes(size) ? size : 'standard';
  if (valid === 'standard') {
    document.documentElement.removeAttribute('data-size');
  } else {
    document.documentElement.setAttribute('data-size', valid);
  }
  localStorage.setItem('spp-popup-size', valid);
  const sel = $('settingPopupSize');
  if (sel && sel.value !== valid) sel.value = valid;
  const sizeBtn = $('headerSizeBtn');
  if (sizeBtn) {
    sizeBtn.title = valid === 'wide' ? 'Switch to Sleek Wide Size (530px)' : 'Switch to Expanded Size (660px)';
    sizeBtn.classList.toggle('active', valid === 'wide');
  }
}

function initTheme() {
  const saved = localStorage.getItem('spp-theme') || 'dark';
  applyTheme(saved);
  const savedSize = localStorage.getItem('spp-popup-size') || 'standard';
  applyPopupSize(savedSize);

  // Sync with extension storage settings only if user hasn't toggled manually during startup
  sendBG('getSettings').then((res) => {
    if (!themeToggledByUser) {
      const storedTheme = res?.settings?.theme;
      if (storedTheme && storedTheme !== document.documentElement.getAttribute('data-theme')) {
        applyTheme(storedTheme);
      }
    }
    const storedSize = res?.settings?.popupSize;
    if (storedSize && storedSize !== (localStorage.getItem('spp-popup-size') || 'standard')) {
      applyPopupSize(storedSize);
    }
  }).catch(() => {});

  $('headerSizeBtn')?.addEventListener('click', () => {
    const cur = localStorage.getItem('spp-popup-size') || 'standard';
    const next = cur === 'wide' ? 'standard' : 'wide';
    applyPopupSize(next);
    sendBG('saveSettings', { settings: { popupSize: next } }).catch(() => {});
    showToast(next === 'wide' ? 'Expanded Mode (660 x 440)' : 'Sleek Wide Mode (530 x 320)', 'info', 1400);
  });

  const themeToggle = $('themeToggle');
  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      themeToggledByUser = true;
      const current = document.documentElement.getAttribute('data-theme') || 'dark';
      const next = current === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      sendBG('saveSettings', { settings: { theme: next } }).catch(() => { });
    });
  }
}

function applyTheme(theme) {
  const normalized = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', normalized);
  localStorage.setItem('spp-theme', normalized);
  const moonIcon = document.querySelector('.icon-moon');
  const sunIcon = document.querySelector('.icon-sun');
  const themeToggle = $('themeToggle');
  if (moonIcon && sunIcon) {
    if (normalized === 'dark') {
      moonIcon.style.display = 'none';
      sunIcon.style.display = '';
      if (themeToggle) themeToggle.title = 'Switch to Light Mode';
    } else {
      moonIcon.style.display = '';
      sunIcon.style.display = 'none';
      if (themeToggle) themeToggle.title = 'Switch to Dark Mode';
    }
  }
  const settingTheme = $('settingTheme');
  if (settingTheme && settingTheme.value !== normalized) {
    settingTheme.value = normalized;
  }
}

// ─── Navigation ───────────────────────────────────────────────────────────────
let currentSection = 'dashboard';

function initNavigation() {
  $$('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const section = btn.dataset.section;
      navigateTo(section);
    });
  });
}

function navigateTo(section) {
  currentSection = section;
  $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.section === section));
  $$('.section').forEach((s) => s.classList.toggle('active', s.id === `section-${section}`));

  if (section === 'dashboard') loadDashboard();
  if (section === 'clipboard') loadClipboard();
  if (section === 'history') loadHistory();
  if (section === 'questions') loadQuestions();
  if (section === 'settings') loadSettings();
  if (section === 'typing') loadTypingDefaults();
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
async function loadDashboard() {
  try {
    const result = await sendBG('getStats');
    if (result && result.success && result.stats) {
      const { stats } = result;
      if ($('stat-saved')) $('stat-saved').textContent = stats.totalSaved || 0;
      if ($('stat-scanned')) $('stat-scanned').textContent = stats.totalScanned || 0;
      if ($('stat-questions')) $('stat-questions').textContent = stats.questionsExtracted || 0;
      if ($('stat-typing')) $('stat-typing').textContent = stats.typingSessions || 0;
      if ($('lastActivity')) {
        $('lastActivity').textContent = stats.lastActivity
          ? 'Active: ' + formatDate(stats.lastActivity)
          : 'Ready';
      }
    }

    const clipResult = await sendBG('getClipboardHistory', { filters: { limit: 1 } });
    const list = $('activityList');
    if (list) {
      if (clipResult && clipResult.success && clipResult.items && clipResult.items.length > 0) {
        list.innerHTML = clipResult.items
          .map(
            (item) => `
          <div class="recent-clip-pill" data-clip-text="${escapeHtml(item.text)}" title="Click to auto-type this clip">
            <div class="recent-clip-body">
              <span class="recent-clip-text">${escapeHtml(truncate(item.text, 55))}</span>
              <span class="recent-clip-meta">${formatDate(item.timestamp)}</span>
            </div>
            <button type="button" class="recent-clip-load-btn" title="Load into Typer">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                <polygon points="5 3 19 12 5 21 5 3"/>
              </svg>
            </button>
          </div>`
          )
          .join('');
      } else {
        list.innerHTML = '<div class="empty-state">No clips yet. Text you copy on web pages will appear here.</div>';
      }
    }
  } catch (err) {
    console.error('Error loading dashboard:', err);
  }
}

function initDashboard() {
  $('activityList')?.addEventListener('click', (e) => {
    const pill = e.target.closest('.recent-clip-pill');
    if (pill && pill.dataset.clipText) {
      const input = $('easyTextInput');
      if (input) {
        input.value = pill.dataset.clipText;
        if (typeof updateEasyEditorStats === 'function') updateEasyEditorStats();
        input.focus();
        showToast('Clip loaded into Auto-Typer! Click START AUTO-TYPING', 'success');
      }
    }
  });

  $('qa-captureClipboard')?.addEventListener('click', captureClipboard);
  $('qa-scanPage')?.addEventListener('click', () => {
    navigateTo('scanner');
    setTimeout(scanPage, 150);
  });
  $('qa-extractQuestions')?.addEventListener('click', () => {
    navigateTo('questions');
    setTimeout(extractFromPage, 150);
  });
  $('qa-openTyping')?.addEventListener('click', () => navigateTo('typing'));
  initEasyFlow();
}

// ─── 1-Click Magic Workflow (Easy Flow) ──────────────────────────────────────
let easySpeed = 2500;
let easyMode = 'character';
let easyStartDelay = 0;
let easyDelayTimer = null;
let easyLastAIResponse = '';
let easyUndoText = '';
let easySyncInterval = null;

function stripCodeComments(code) {
  if (!code) return '';
  const isPythonLike = /^\s*(def |class |import |from .+ import |if __name__|print\()/m.test(code);
  let out = '';
  let i = 0;
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;

  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1] || '';

    if (inSingle) {
      out += ch;
      if (ch === '\\' && next) { out += next; i += 2; continue; }
      if (ch === "'") inSingle = false;
      i++; continue;
    }
    if (inDouble) {
      out += ch;
      if (ch === '\\' && next) { out += next; i += 2; continue; }
      if (ch === '"') inDouble = false;
      i++; continue;
    }
    if (inBacktick) {
      out += ch;
      if (ch === '\\' && next) { out += next; i += 2; continue; }
      if (ch === '`') inBacktick = false;
      i++; continue;
    }

    if (ch === "'") { inSingle = true; out += ch; i++; continue; }
    if (ch === '"') { inDouble = true; out += ch; i++; continue; }
    if (ch === '`') { inBacktick = true; out += ch; i++; continue; }

    // Block comment /* ... */
    if (!isPythonLike && ch === '/' && next === '*') {
      i += 2;
      while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    // Single-line comment // ...
    if (!isPythonLike && ch === '/' && next === '/') {
      while (i < code.length && code[i] !== '\n') i++;
      continue;
    }
    // Python # comment (ignore #include / C preprocessor)
    if (isPythonLike && ch === '#') {
      while (i < code.length && code[i] !== '\n') i++;
      continue;
    }

    out += ch;
    i++;
  }

  return out
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeCodeIndent(text) {
  return (text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\t/g, '  ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function setEasyInputText(val) {
  const input = $('easyTextInput');
  if (!input) return;
  input.value = val;
  updateEasyEditorStats();
  if (val) {
    chrome.storage.local.set({ easyDraftText: val }).catch(() => {});
  } else {
    chrome.storage.local.remove('easyDraftText').catch(() => {});
  }
}

function updateEasyEditorStats(isTyping = false) {
  const input = $('easyTextInput');
  const val = input ? input.value : '';
  const charCount = val.length;
  const wordCount = val.trim() ? val.trim().split(/\s+/).filter(Boolean).length : 0;
  if ($('easyCharCount')) {
    $('easyCharCount').textContent = `${wordCount}w · ${charCount} chars`;
  }
  if ($('easyClearBtn')) {
    $('easyClearBtn').style.display = charCount > 0 ? 'inline-flex' : 'none';
  }
  const dot = $('easyStatusDot');
  const statusText = $('easyStatusText');
  if (dot && statusText) {
    dot.classList.remove('status-dot--idle', 'status-dot--ready', 'status-dot--typing');
    if (isTyping) {
      dot.classList.add('status-dot--typing');
      statusText.textContent = 'Typing...';
    } else if (charCount > 0) {
      dot.classList.add('status-dot--ready');
      statusText.textContent = 'Ready';
    } else {
      dot.classList.add('status-dot--idle');
      statusText.textContent = 'Empty';
    }
  }
}

function initEasyFlow() {
  // Sync state immediately on popup open
  syncEasyTypingState();

  // Auto-restore draft text if textarea is empty
  chrome.storage.local.get(['easyDraftText'], (data) => {
    if (data && data.easyDraftText && $('easyTextInput') && !$('easyTextInput').value) {
      $('easyTextInput').value = data.easyDraftText;
      updateEasyEditorStats();
    }
  });

  // Auto-save draft text whenever user types or pastes
  $('easyTextInput')?.addEventListener('input', () => {
    const val = $('easyTextInput').value;
    updateEasyEditorStats();
    chrome.storage.local.set({ easyDraftText: val }).catch(() => {});
  });

  // Clear button
  $('easyClearBtn')?.addEventListener('click', () => {
    if ($('easyTextInput')) {
      easyUndoText = $('easyTextInput').value;
      if (easyUndoText && $('easyUndoBtn')) $('easyUndoBtn').style.display = 'inline-flex';
      setEasyInputText('');
      $('easyTextInput').focus();
    }
  });

  // Step 1: Quick Code Transform Buttons
  $('easyStripCommentsBtn')?.addEventListener('click', () => {
    const val = $('easyTextInput')?.value || '';
    if (!val.trim()) return showToast('Enter code in Step 1 first.', 'info');
    easyUndoText = val;
    if ($('easyUndoBtn')) $('easyUndoBtn').style.display = 'inline-flex';
    setEasyInputText(stripCodeComments(val));
    showToast('Comments stripped cleanly!', 'success');
  });

  $('easyNormalizeBtn')?.addEventListener('click', () => {
    const val = $('easyTextInput')?.value || '';
    if (!val.trim()) return showToast('Enter text or code in Step 1 first.', 'info');
    easyUndoText = val;
    if ($('easyUndoBtn')) $('easyUndoBtn').style.display = 'inline-flex';
    setEasyInputText(normalizeCodeIndent(val));
    showToast('Indentation & spacing cleaned!', 'success');
  });

  $('easyUndoBtn')?.addEventListener('click', () => {
    if (!easyUndoText) return;
    setEasyInputText(easyUndoText);
    easyUndoText = '';
    if ($('easyUndoBtn')) $('easyUndoBtn').style.display = 'none';
    showToast('Previous text restored.', 'info');
  });

  // Step 1: Grab text from webpage
  $('easyGrabBtn')?.addEventListener('click', async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) return showToast('No active webpage found', 'error');

      // Try selected text first
      const selRes = await sendContent(tab.id, { action: 'getSelectedText' }).catch(() => null);
      if (selRes && selRes.success && selRes.text && selRes.text.trim()) {
        setEasyInputText(selRes.text.trim());
        showToast('Selected text grabbed from page!', 'success');
        return;
      }

      // If no text was selected, scan for questions or main content
      const scanRes = await sendContent(tab.id, { action: 'scanPage' }).catch(() => null);
      if (scanRes && scanRes.success && scanRes.data) {
        if (scanRes.data.questions && scanRes.data.questions.length > 0) {
          const q = scanRes.data.questions[0];
          let qText = q.text || '';
          if (q.options && q.options.length > 0) {
            qText += '\n' + q.options.map((o) => `${o.letter}. ${o.text}`).join('\n');
          }
          setEasyInputText(qText);
          showToast('Question grabbed from page!', 'success');
          return;
        } else if (scanRes.data.codeBlocks && scanRes.data.codeBlocks.length > 0) {
          setEasyInputText(scanRes.data.codeBlocks[0].code);
          showToast('Code block grabbed from page!', 'success');
          return;
        }
      }

      showToast('No text selected on page. Highlight some text and try again!', 'info');
    } catch (err) {
      showToast('Could not grab from page: ' + err.message, 'error');
    }
  });

  // Step 1: Paste clipboard (with fallback to latest saved clip)
  $('easyPasteClipBtn')?.addEventListener('click', async () => {
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {
      text = '';
    }
    if (!text || !text.trim()) {
      const hist = await sendBG('getClipboardHistory', { filters: { limit: 1 } }).catch(() => null);
      if (hist && hist.success && hist.items && hist.items.length > 0) {
        text = hist.items[0].text || '';
      }
    }
    if (text && text.trim()) {
      setEasyInputText(text.trim());
      showToast('Clipboard text loaded!', 'success');
    } else {
      showToast('Clipboard is empty', 'info');
    }
  });

  // Step 2: Collapsible Toggle for Gemini AI Section
  const aiStepCard = $('easyStepAI');
  const aiToggleBtn = $('easyAiToggleBtn');
  const aiBody = $('easyAiBody');
  const aiChevron = $('easyAiChevron');
  const aiStatusPill = $('easyAiStatusPill');

  function setAiSectionOpen(open) {
    if (!aiBody) return;
    if (open) {
      const studioCard = $('aiAssistantCard');
      if (studioCard) studioCard.classList.remove('visible');
      $('headerAIBtn')?.classList.remove('active');
      aiBody.style.display = 'block';
      if (aiStepCard) aiStepCard.classList.add('open');
      if (aiChevron) aiChevron.classList.add('open');
      if (aiStatusPill) {
        aiStatusPill.textContent = 'GEMINI';
        aiStatusPill.classList.add('active');
      }
      checkInlineKey();
    } else {
      aiBody.style.display = 'none';
      if (aiStepCard) aiStepCard.classList.remove('open');
      if (aiChevron) aiChevron.classList.remove('open');
      if (aiStatusPill) {
        aiStatusPill.textContent = 'Gemini AI';
        aiStatusPill.classList.remove('active');
      }
    }
  }

  aiToggleBtn?.addEventListener('click', () => {
    const isCurrentlyOpen = aiBody && aiBody.style.display !== 'none';
    setAiSectionOpen(!isCurrentlyOpen);
  });

  // Step 2: Gemini Key check & default sync
  async function checkInlineKey() {
    const settingsRes = await sendBG('getSettings').catch(() => null);
    const s = settingsRes?.settings || {};
    const key = s.apiKeys?.gemini || '';
    const keyBox = $('easyAiKeyInline');
    if (!key && keyBox) {
      keyBox.style.display = 'flex';
    } else if (keyBox) {
      keyBox.style.display = 'none';
    }
    if ($('easyAiLang') && s.aiLanguage && $('easyAiLang').value === 'auto') {
      $('easyAiLang').value = s.aiLanguage;
    }
    if ($('easyAiModel') && s.geminiModel && $('easyAiModel').value === 'auto') {
      $('easyAiModel').value = s.geminiModel;
    }
  }

  // Save inline key button
  $('easySaveInlineKeyBtn')?.addEventListener('click', async () => {
    const val = $('easyInlineKeyInput')?.value.trim();
    if (!val) {
      showToast('Please enter your Gemini API key!', 'info');
      return;
    }
    await sendBG('saveSettings', { settings: { apiKeys: { gemini: val } } });
    showToast('Gemini API key saved successfully!', 'success');
    if ($('easyAiKeyInline')) $('easyAiKeyInline').style.display = 'none';
    if ($('easyInlineKeyInput')) $('easyInlineKeyInput').value = '';
    if ($('keyGemini')) $('keyGemini').value = val;
  });

  checkInlineKey();

  async function runEasyGemini(mode = 'solve') {
    const text = $('easyTextInput')?.value.trim();
    if (!text) {
      showToast('Please paste or grab text in Step 1 first!', 'info');
      $('easyTextInput')?.focus();
      return;
    }

    const resultBox = $('easyAiResultBox');
    const resultText = $('easyAiResultText');
    const solveBtn = $('easyAiSolveBtn');
    const fixBtn = $('easyAiFixBtn');
    const useBtn = $('easyUseAiResultBtn');
    const copyBtn = $('easyCopyAiBtn');
    const saveBtn = $('easySaveAiBtn');
    const tag = $('easyAiProviderTag');

    easyLastAIResponse = '';
    if (useBtn) useBtn.style.display = 'none';
    if (copyBtn) copyBtn.style.display = 'none';
    if (saveBtn) saveBtn.style.display = 'none';
    if (resultBox) resultBox.style.display = 'block';
    if (tag) tag.textContent = 'Gemini';
    if (resultText) {
      resultText.classList.remove('ai-response-content--error');
      resultText.textContent = mode === 'fix'
        ? 'Debugging and optimizing with Gemini AI...'
        : 'Solving with Gemini AI...';
    }
    if (solveBtn) solveBtn.disabled = true;
    if (fixBtn) fixBtn.disabled = true;

    const language = $('easyAiLang')?.value || 'auto';
    const model = $('easyAiModel')?.value || 'auto';
    const prompt = mode === 'fix'
      ? `Find and fix all bugs, edge cases, and syntax issues in this code, and return the clean working version:\n\n${text}`
      : `Solve this question or write the complete, clean, working code for the following:\n\n${text}`;
    const t0 = Date.now();

    try {
      const res = await streamBG(
        {
          provider: 'gemini',
          prompt,
          language,
          model,
          task: mode
        },
        (partialText, activeModel) => {
          easyLastAIResponse = partialText;
          if (tag) tag.textContent = activeModel ? `Gemini · ${activeModel}` : 'Gemini';
          if (resultText) resultText.textContent = partialText;
        }
      );

      if (res && res.success && res.text) {
        const sec = ((res.elapsedMs || (Date.now() - t0)) / 1000).toFixed(2);
        easyLastAIResponse = res.text;
        if (tag) tag.textContent = res.model ? `Gemini · ${res.model} · ${sec}s` : `Gemini · ${sec}s`;
        if (resultText) resultText.textContent = res.text;
        if (useBtn) useBtn.style.display = '';
        if (copyBtn) copyBtn.style.display = '';
        if (saveBtn) saveBtn.style.display = '';
        if (typeof saveRecentGeminiOutput === 'function') {
          saveRecentGeminiOutput(text, res.text, res.model || 'gemini');
        }
        showToast(`Gemini solved in ${sec}s!`, 'success');
      } else {
        const errMsg = res?.error || 'Gemini generation failed. Check API key in Settings or click Open Web.';
        if (resultText) {
          resultText.classList.add('ai-response-content--error');
          resultText.textContent = `Error: ${errMsg}`;
        }
        if (errMsg.toLowerCase().includes('api key') && $('easyAiKeyInline')) {
          $('easyAiKeyInline').style.display = 'flex';
        }
        showToast(errMsg, 'error');
      }
    } catch (err) {
      if (resultText) {
        resultText.classList.add('ai-response-content--error');
        resultText.textContent = `Error: ${err.message}`;
      }
      showToast(err.message, 'error');
    } finally {
      if (solveBtn) solveBtn.disabled = false;
      if (fixBtn) fixBtn.disabled = false;
    }
  }

  // Step 2: Ask Gemini to solve / fix code
  $('easyAiSolveBtn')?.addEventListener('click', () => runEasyGemini('solve'));
  $('easyAiFixBtn')?.addEventListener('click', () => runEasyGemini('fix'));

  // Step 2: Open Gemini Web
  $('easyAiWebBtn')?.addEventListener('click', () => {
    const query = $('easyTextInput')?.value.trim();
    sendBG('openAIWeb', { provider: 'gemini', text: query }).catch(() => {});
    showToast('Opening Gemini in browser...', 'info');
  });

  // Step 2: Use AI result for typing
  $('easyUseAiResultBtn')?.addEventListener('click', () => {
    const text = easyLastAIResponse.trim();
    if (!text) {
      showToast('No valid Gemini solution to load yet.', 'warning');
      return;
    }
    const cleaned = text.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*\n]+)\*/g, '$1').replace(/^#{1,6}\s+/gm, '');
    easyUndoText = $('easyTextInput')?.value || '';
    if (easyUndoText && $('easyUndoBtn')) $('easyUndoBtn').style.display = 'inline-flex';
    setEasyInputText(cleaned);
    setAiSectionOpen(false);
    showToast('Loaded Gemini code into Auto-Typer! Click START AUTO-TYPING below.', 'success');
    $('easyStartTypingBtn')?.focus();
  });

  // Step 2: Copy AI result
  $('easyCopyAiBtn')?.addEventListener('click', async () => {
    const text = easyLastAIResponse.trim();
    if (!text) {
      showToast('No valid Gemini solution to copy yet.', 'warning');
      return;
    }
    const cleaned = text.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*\n]+)\*/g, '$1').replace(/^#{1,6}\s+/gm, '');
    await copyToClipboard(cleaned.trim());
    showToast('Gemini solution copied to clipboard!', 'success');
  });

  // Step 2: Save AI result to clipboard history
  $('easySaveAiBtn')?.addEventListener('click', async () => {
    const text = easyLastAIResponse.trim();
    if (!text) return;
    const res = await sendBG('saveClipboardItem', {
      item: { text, category: 'answer', label: 'Gemini AI Solution', savedFrom: 'gemini_solver' }
    });
    if (res && res.success) {
      showToast('Saved Gemini solution to clipboard!', 'success');
      loadDashboard();
    }
  });

  // Step 3: Pick Target on Page
  $('easyPickTargetBtn')?.addEventListener('click', async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) return showToast('No active webpage found', 'error');

      await sendContent(tab.id, { action: 'startTargetPicker' });
      showToast('Target picker active! Click any box on your page.', 'info');
      setTimeout(() => window.close(), 600);
    } catch (err) {
      showToast('Target picker error: ' + err.message, 'error');
    }
  });

  // Step 3: Speed & Start Delay selection
  $$('.easy-speed-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('.easy-speed-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const spd = btn.dataset.speed;
      easyMode = btn.dataset.mode;
      easySpeed = spd === 'instant' ? 2500 : parseInt(spd, 10);
    });
  });

  $$('.easy-delay-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('.easy-delay-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      easyStartDelay = parseInt(btn.dataset.delay || '0', 10);
    });
  });

  async function executeEasyTypingNow(text) {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) return showToast('No active tab found', 'error');

      const isInstant = easyMode === 'instant';
      const isUltra = easySpeed >= 2000;

      const config = {
        text,
        mode: easyMode,
        speed: easySpeed,
        fixedSpeed: isUltra || isInstant,
        minDelay: isInstant ? 0 : (isUltra ? 0 : Math.max(1, Math.round(60000 / (easySpeed * 6)))),
        maxDelay: isInstant ? 0 : (isUltra ? 1 : Math.max(2, Math.round(60000 / (easySpeed * 4)))),
        pauseDuration: isUltra ? 20 : 150
      };

      const res = await sendContent(tab.id, { action: 'startTyping', config });

      if (res && res.success) {
        if ($('easyStartTypingBtn')) $('easyStartTypingBtn').style.display = 'none';
        if ($('easyStopTypingBtn')) $('easyStopTypingBtn').style.display = 'inline-flex';
        if ($('easyProgressWrap')) $('easyProgressWrap').style.display = 'block';
        if ($('easyProgressBar')) $('easyProgressBar').style.width = '10%';
        if ($('easyProgressPercent')) $('easyProgressPercent').textContent = 'Typing...';
        updateEasyEditorStats(true);
        startEasyPolling();
      } else {
        resetEasyTypingUI();
        showToast(res?.error || 'Could not start typing. Click into your code editor on the page first!', 'error');
      }
    } catch (err) {
      resetEasyTypingUI();
      showToast('Typing error: ' + err.message, 'error');
    }
  }

  // Step 3: Start Auto-Typing (supports 0s / 3s / 5s prep countdown)
  $('easyStartTypingBtn')?.addEventListener('click', async () => {
    const text = $('easyTextInput')?.value;
    if (!text || !text.trim()) {
      showToast('Please enter or paste text to type!', 'info');
      $('easyTextInput')?.focus();
      return;
    }

    chrome.storage.local.set({ easyDraftText: text }).catch(() => {});

    if (easyStartDelay <= 0) {
      await executeEasyTypingNow(text);
      return;
    }

    let remaining = easyStartDelay;
    if ($('easyStartTypingBtn')) $('easyStartTypingBtn').style.display = 'none';
    if ($('easyStopTypingBtn')) $('easyStopTypingBtn').style.display = 'inline-flex';
    if ($('easyProgressWrap')) $('easyProgressWrap').style.display = 'block';
    if ($('easyProgressBar')) $('easyProgressBar').style.width = '0%';
    if ($('easyProgressStatus')) $('easyProgressStatus').textContent = `Click target box — starting in ${remaining}s...`;
    if ($('easyProgressPercent')) $('easyProgressPercent').textContent = `${remaining}s`;

    clearInterval(easyDelayTimer);
    easyDelayTimer = setInterval(async () => {
      remaining--;
      if (remaining > 0) {
        if ($('easyProgressStatus')) $('easyProgressStatus').textContent = `Click target box — starting in ${remaining}s...`;
        if ($('easyProgressPercent')) $('easyProgressPercent').textContent = `${remaining}s`;
      } else {
        clearInterval(easyDelayTimer);
        easyDelayTimer = null;
        await executeEasyTypingNow(text);
      }
    }, 1000);
  });

  // Step 3: Stop Auto-Typing
  $('easyStopTypingBtn')?.addEventListener('click', async () => {
    if (easyDelayTimer) {
      clearInterval(easyDelayTimer);
      easyDelayTimer = null;
      resetEasyTypingUI();
      showToast('Countdown cancelled.', 'info');
      return;
    }
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab) {
        await sendContent(tab.id, { action: 'stopTyping' });
      }
    } catch (e) {}

    stopEasyPolling();
    resetEasyTypingUI();
    showToast('Typing stopped.', 'info');
  });

  // Progress message handler
  chrome.runtime.onMessage.addListener((message) => {
    if (message.action === 'typingProgress') {
      const { status, total, typed } = message;
      const bar = $('easyProgressBar');
      const pct = $('easyProgressPercent');
      const st = $('easyProgressStatus');

      if (total && typed !== undefined) {
        const percent = Math.min(100, Math.round((typed / total) * 100));
        if (bar) bar.style.width = `${percent}%`;
        if (pct) pct.textContent = `${percent}%`;
        if (st) st.textContent = `Typed ${typed} / ${total} chars`;
      }

      if (status === 'completed') {
        stopEasyPolling();
        if (bar) bar.style.width = '100%';
        if (pct) pct.textContent = '100%';
        if (st) st.textContent = 'Typing finished!';
        showToast('Auto-typing complete!', 'success');
        setTimeout(resetEasyTypingUI, 1200);
      } else if (status === 'stopped') {
        stopEasyPolling();
        resetEasyTypingUI();
      }
    }
  });
}

async function syncEasyTypingState() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;

    const status = await sendContent(tab.id, { action: 'getTypingStatus' }).catch(() => null);
    if (status && status.success && status.typingActive) {
      if ($('easyStartTypingBtn')) $('easyStartTypingBtn').style.display = 'none';
      if ($('easyStopTypingBtn')) $('easyStopTypingBtn').style.display = 'inline-flex';
      if ($('easyProgressWrap')) $('easyProgressWrap').style.display = 'block';
      if ($('easyTextInput') && status.text) $('easyTextInput').value = status.text;

      const total = status.total || (status.text ? status.text.length : 1);
      const percent = Math.min(100, Math.round((status.charsTyped / total) * 100));
      if ($('easyProgressBar')) $('easyProgressBar').style.width = `${percent}%`;
      if ($('easyProgressPercent')) $('easyProgressPercent').textContent = `${percent}%`;
      if ($('easyProgressStatus')) $('easyProgressStatus').textContent = `Typed ${status.charsTyped} / ${total} chars`;

      startEasyPolling();
    }
  } catch (e) {}
}

function startEasyPolling() {
  clearInterval(easySyncInterval);
  easySyncInterval = setInterval(async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) return;
      const status = await sendContent(tab.id, { action: 'getTypingStatus' }).catch(() => null);
      if (status && status.success && status.typingActive) {
        const total = status.total || 1;
        const percent = Math.min(100, Math.round((status.charsTyped / total) * 100));
        if ($('easyProgressBar')) $('easyProgressBar').style.width = `${percent}%`;
        if ($('easyProgressPercent')) $('easyProgressPercent').textContent = `${percent}%`;
        if ($('easyProgressStatus')) $('easyProgressStatus').textContent = `Typed ${status.charsTyped} / ${total} chars`;
      } else if (status && !status.typingActive) {
        stopEasyPolling();
        resetEasyTypingUI();
      }
    } catch (e) {
      stopEasyPolling();
    }
  }, 400);
}

function stopEasyPolling() {
  clearInterval(easySyncInterval);
}

function resetEasyTypingUI() {
  if ($('easyStartTypingBtn')) $('easyStartTypingBtn').style.display = 'inline-flex';
  if ($('easyStopTypingBtn')) $('easyStopTypingBtn').style.display = 'none';
  if ($('easyProgressWrap')) $('easyProgressWrap').style.display = 'none';
  if ($('easyProgressBar')) $('easyProgressBar').style.width = '0%';
  updateEasyEditorStats(false);
}

// ─── Gemini AI Studio ─────────────────────────────────────────────────────────
let lastAIResponse = '';
let lastAIPrompt = '';
let recentGeminiOutputs = [];

async function saveRecentGeminiOutput(prompt, reply, model) {
  recentGeminiOutputs.unshift({
    id: String(Date.now()),
    prompt: truncate(prompt, 55),
    reply,
    model,
    time: new Date().toISOString()
  });
  if (recentGeminiOutputs.length > 5) recentGeminiOutputs = recentGeminiOutputs.slice(0, 5);
  chrome.storage.local.set({ gemini_recent_outputs: recentGeminiOutputs }).catch(() => {});
  renderRecentGeminiOutputs();
}

function renderRecentGeminiOutputs() {
  const wrap = $('aiHistoryWrap');
  const list = $('aiHistoryList');
  if (!wrap || !list) return;
  if (!recentGeminiOutputs.length) {
    wrap.style.display = 'none';
    return;
  }
  wrap.style.display = 'block';
  list.innerHTML = recentGeminiOutputs
    .map(
      (item) => `
      <button type="button" class="ai-history-pill" data-ai-hist-id="${escapeHtml(item.id)}" title="Click to reload this output">
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;">${escapeHtml(item.prompt)}</span>
        <span class="badge badge--code">${escapeHtml(item.model || 'gemini')}</span>
      </button>`
    )
    .join('');

  list.querySelectorAll('[data-ai-hist-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const found = recentGeminiOutputs.find((x) => x.id === btn.dataset.aiHistId);
      if (!found) return;
      lastAIResponse = found.reply;
      if ($('aiResponseWrap')) $('aiResponseWrap').style.display = 'block';
      if ($('aiProviderBadge')) $('aiProviderBadge').textContent = `GEMINI · ${found.model || 'saved'}`;
      if ($('aiResponseContent')) {
        $('aiResponseContent').classList.remove('ai-response-content--error');
        $('aiResponseContent').textContent = found.reply;
      }
      if ($('aiResponseActions')) $('aiResponseActions').style.display = 'flex';
    });
  });
}

function openGeminiStudioWithPrompt(promptText, autoRun = true) {
  navigateTo('dashboard');
  const aiCard = $('aiAssistantCard');
  const headerBtn = $('headerAIBtn');
  if (aiCard) {
    aiCard.classList.add('visible');
    if (headerBtn) headerBtn.classList.add('active');
    if ($('aiPrompt')) $('aiPrompt').value = promptText;
    setTimeout(() => {
      aiCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (autoRun) $('aiRunBtn')?.click();
    }, 100);
  }
}

function initAI() {
  chrome.storage.local.get(['gemini_recent_outputs'], (data) => {
    if (data && Array.isArray(data.gemini_recent_outputs)) {
      recentGeminiOutputs = data.gemini_recent_outputs;
      renderRecentGeminiOutputs();
    }
  });

  async function syncAndCheckGeminiKey() {
    const settingsRes = await sendBG('getSettings').catch(() => null);
    const s = settingsRes?.settings || {};
    const key = s.apiKeys?.gemini || '';
    const keyBox = $('aiHubKeyInline');
    if (!key && keyBox) {
      keyBox.style.display = 'flex';
    } else if (keyBox) {
      keyBox.style.display = 'none';
    }
    if ($('aiLangSelect') && s.aiLanguage) $('aiLangSelect').value = s.aiLanguage;
    if ($('aiModelSelect') && s.geminiModel) $('aiModelSelect').value = s.geminiModel;
    if ($('aiStyleSelect') && s.aiStyle) $('aiStyleSelect').value = s.aiStyle;
  }

  $('aiHubSaveInlineKeyBtn')?.addEventListener('click', async () => {
    const val = $('aiHubInlineKeyInput')?.value.trim();
    if (!val) {
      showToast('Please enter a Gemini API key!', 'info');
      return;
    }
    const res = await sendBG('saveSettings', {
      settings: { apiKeys: { gemini: val } }
    });
    if (res && res.success) {
      showToast('Gemini API key saved successfully!', 'success');
      if ($('aiHubKeyInline')) $('aiHubKeyInline').style.display = 'none';
      if ($('aiHubInlineKeyInput')) $('aiHubInlineKeyInput').value = '';
      if ($('keyGemini')) $('keyGemini').value = val;
    } else {
      showToast('Failed to save API key.', 'error');
    }
  });

  const toggleAiHub = (forceState) => {
    const aiCard = $('aiAssistantCard');
    const headerBtn = $('headerAIBtn');
    if (!aiCard) return;
    const isVisible = aiCard.classList.contains('visible');
    const nextVisible = typeof forceState === 'boolean' ? forceState : !isVisible;
    aiCard.classList.toggle('visible', nextVisible);
    if (headerBtn) headerBtn.classList.toggle('active', nextVisible);
    if (nextVisible) {
      const easyStep = $('easyStepAI');
      if (easyStep?.classList.contains('open')) $('easyAiToggleBtn')?.click();
      syncAndCheckGeminiKey();
      sendBG('warmupAI').catch(() => {});
      setTimeout(() => {
        aiCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        $('aiPrompt')?.focus();
      }, 80);
    }
  };

  $('headerAIBtn')?.addEventListener('click', () => {
    navigateTo('dashboard');
    toggleAiHub();
  });

  $('closeAiHubBtn')?.addEventListener('click', () => {
    toggleAiHub(false);
  });

  // Quick Task Prompt Chips
  $$('.ai-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const task = chip.dataset.aiTask;
      const promptTa = $('aiPrompt');
      if (!promptTa) return;
      const cur = promptTa.value.trim();

      if (task === 'strip_comments' && cur) {
        promptTa.value = stripCodeComments(cur);
        showToast('Removed comments from prompt code!', 'success');
        promptTa.focus();
        return;
      }

      const prefixes = {
        solve: 'Solve this question step-by-step or provide the complete working code:\n\n',
        debug: 'Find and fix all bugs in this code and output the clean working code:\n\n',
        optimize: 'Optimize this code for best time and space complexity and output the clean code:\n\n',
        explain: 'Explain this code clearly, point out any edge cases, and show the clean improved version:\n\n',
        mcq: 'Select the exact correct MCQ option and give a 1-line explanation:\n\n',
        summarize: 'Summarize the following content into clear, concise bullet points:\n\n',
        humanize: 'Rewrite and polish this text to sound natural, professional, and clear:\n\n',
        strip_comments: 'Clean this code and remove all comments without changing logic:\n\n'
      };

      if (!cur) {
        promptTa.value = prefixes[task] || '';
      } else {
        promptTa.value = (prefixes[task] || '') + cur;
      }
      promptTa.focus();
    });
  });

  // Load Latest Clipboard (with fallback to saved clipboard history)
  $('aiLoadClipBtn')?.addEventListener('click', async () => {
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {
      text = '';
    }
    if (!text || !text.trim()) {
      const hist = await sendBG('getClipboardHistory', { filters: { limit: 1 } }).catch(() => null);
      if (hist && hist.success && hist.items && hist.items.length > 0) {
        text = hist.items[0].text || '';
      }
    }
    if (text && text.trim()) {
      const promptTa = $('aiPrompt');
      if (promptTa) {
        promptTa.value = text.trim();
        showToast('Loaded clipboard into Gemini prompt.', 'info');
      }
    } else {
      showToast('Clipboard is empty.', 'warning');
    }
  });

  // Open Gemini Web
  $('aiWebBtn')?.addEventListener('click', async () => {
    await sendBG('openAIWeb', { provider: 'gemini' });
  });

  async function runGeminiStudioPrompt(promptOverride = null, skipCache = false) {
    let prompt = (promptOverride !== null ? promptOverride : $('aiPrompt')?.value || '').trim();
    const chipPrefixOnly = /^(Solve this question step-by-step or provide the complete working code:|Find and fix all bugs in this code and output the clean working code:|Optimize this code for best time and space complexity and output the clean code:|Explain this code clearly, point out any edge cases, and show the clean improved version:|Select the exact correct MCQ option and give a 1-line explanation:|Summarize the following content into clear, concise bullet points:|Rewrite and polish this text to sound natural, professional, and clear:|Clean this code and remove all comments without changing logic:)$/i.test(prompt);

    if (chipPrefixOnly) {
      const sourceDraft = $('easyTextInput')?.value?.trim();
      if (sourceDraft) {
        prompt = `${prompt}\n\n${sourceDraft}`;
        if ($('aiPrompt')) $('aiPrompt').value = prompt;
      } else {
        showToast('Paste or enter your actual question after the prompt first!', 'warning');
        $('aiPrompt')?.focus();
        return;
      }
    }

    if (!prompt) {
      showToast('Please enter a question or prompt for Gemini.', 'warning');
      return;
    }
    lastAIPrompt = prompt;

    const runBtn = $('aiRunBtn');
    const retryBtn = $('aiRetryBtn');
    if (runBtn) {
      runBtn.disabled = true;
      runBtn.textContent = 'Generating…';
    }
    if (retryBtn) retryBtn.disabled = true;

    lastAIResponse = '';
    const wrap = $('aiResponseWrap');
    const content = $('aiResponseContent');
    const badge = $('aiProviderBadge');
    const actions = $('aiResponseActions');
    if (actions) actions.style.display = 'none';
    if (wrap) wrap.style.display = 'block';
    if (badge) badge.textContent = 'GEMINI Connecting';
    if (content) {
      content.classList.remove('ai-response-content--error');
      content.textContent = 'Connecting to Gemini AI…';
    }

    const language = $('aiLangSelect')?.value || 'auto';
    const model = $('aiModelSelect')?.value || 'auto';
    const style = $('aiStyleSelect')?.value || 'code-only';
    const t0 = Date.now();

    try {
      const res = await streamBG(
        {
          provider: 'gemini',
          prompt,
          language,
          model,
          style,
          skipCache
        },
        (partialText, activeModel) => {
          lastAIResponse = partialText;
          if (badge) badge.textContent = activeModel ? `GEMINI · ${activeModel}` : 'GEMINI Streaming';
          if (content) {
            content.classList.remove('ai-response-content--error');
            content.textContent = partialText;
          }
        }
      );
      if (res && res.success && res.reply) {
        const sec = ((res.elapsedMs || (Date.now() - t0)) / 1000).toFixed(2);
        lastAIResponse = res.reply;
        if (badge) {
          badge.textContent = res.model ? `GEMINI · ${res.model} · ${sec}s` : `GEMINI · ${sec}s`;
        }
        if (content) {
          content.classList.remove('ai-response-content--error');
          content.textContent = res.reply;
        }
        if (actions) actions.style.display = 'flex';
        if (retryBtn) retryBtn.style.display = 'inline-flex';
        saveRecentGeminiOutput(prompt, res.reply, res.model || 'gemini');
        showToast(`Solved in ${sec}s!`, 'success');
      } else {
        const errMsg = res?.error || 'Generation failed.';
        if (badge) badge.textContent = 'GEMINI Error';
        if (content) {
          content.classList.add('ai-response-content--error');
          content.textContent = `Error: ${errMsg}`;
        }
        if (retryBtn) retryBtn.style.display = 'inline-flex';
        if (errMsg.toLowerCase().includes('api key')) {
          syncAndCheckGeminiKey();
        }
        showToast(errMsg, 'error');
      }
    } catch (err) {
      if (badge) badge.textContent = 'GEMINI Error';
      if (content) {
        content.classList.add('ai-response-content--error');
        content.textContent = `Error: ${err.message}`;
      }
      if (retryBtn) retryBtn.style.display = 'inline-flex';
      showToast(err.message, 'error');
    } finally {
      if (runBtn) {
        runBtn.disabled = false;
        runBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg> Generate';
      }
      if (retryBtn) retryBtn.disabled = false;
    }
  }

  // Run & Retry AI Generation
  $('aiRunBtn')?.addEventListener('click', () => runGeminiStudioPrompt());
  $('aiRetryBtn')?.addEventListener('click', () => runGeminiStudioPrompt(lastAIPrompt || null, true));

  // AI Response Actions
  $('aiCopyBtn')?.addEventListener('click', async () => {
    if (!lastAIResponse) return;
    await copyToClipboard(cleanForTyping(lastAIResponse));
    showToast('Gemini response copied!', 'success');
  });

  function cleanForTyping(text) {
    if (!text) return '';
    let cleaned = text.trim();
    const codeBlockMatch = cleaned.match(/^```(?:[a-zA-Z0-9_#+-]+)?\s*([\s\S]*?)```$/);
    if (codeBlockMatch) {
      cleaned = codeBlockMatch[1].trim();
    }
    cleaned = cleaned.replace(/\*\*([^*]+)\*\*/g, '$1');
    cleaned = cleaned.replace(/\*([^*\n]+)\*/g, '$1');
    cleaned = cleaned.replace(/^#{1,6}\s+/gm, '');
    return cleaned.trim();
  }

  $('aiSendToDashboardBtn')?.addEventListener('click', () => {
    if (!lastAIResponse) return;
    const cleanOutput = cleanForTyping(lastAIResponse);
    setEasyInputText(cleanOutput);
    toggleAiHub(false);
    showToast('Loaded into Dashboard Auto-Typer!', 'success');
    $('easyStartTypingBtn')?.focus();
  });

  $('aiSendToTypingBtn')?.addEventListener('click', () => {
    if (!lastAIResponse) return;
    const cleanOutput = cleanForTyping(lastAIResponse);
    navigateTo('typing');
    setTimeout(() => {
      const ta = $('typingText');
      if (ta) {
        ta.value = cleanOutput;
        updateTypingCharCount();
      }
      showToast('Loaded Gemini response into Typing Engine!', 'success');
    }, 120);
  });

  $('aiSaveClipBtn')?.addEventListener('click', async () => {
    if (!lastAIResponse) return;
    const res = await sendBG('saveClipboardItem', {
      item: { text: lastAIResponse, category: 'answer', label: 'Gemini AI Response' }
    });
    if (res && res.success) {
      showToast('Saved to clipboard history!', 'success');
      loadDashboard();
    }
  });
}

// ─── Smart Clipboard ──────────────────────────────────────────────────────────
let clipboardItems = [];

async function captureClipboard() {
  try {
    const text = await navigator.clipboard.readText();
    if (!text || !text.trim()) {
      showToast('Clipboard is empty or contains non-text data.', 'warning');
      return;
    }

    const tabResult = await sendBG('getActiveTab');
    const tab = (tabResult && tabResult.success) ? tabResult.tab : {};

    const result = await sendBG('saveClipboardItem', {
      item: {
        text: text.trim(),
        sourceUrl: tab.url || '',
        sourceTitle: tab.title || '',
        savedFrom: 'manual_clipboard'
      }
    });

    if (result && result.success) {
      if (result.duplicate) {
        showToast('Item already exists in history.', 'warning');
      } else {
        showToast('Captured from clipboard!', 'success');
        if (currentSection === 'clipboard') loadClipboard();
        loadDashboard();
      }
    } else {
      showToast(result?.error || 'Failed to capture clipboard.', 'error');
    }
  } catch (err) {
    showToast('Clipboard access denied or unavailable.', 'error');
  }
}

async function loadClipboard() {
  const searchInput = $('clipboardSearch');
  const categoryFilter = $('categoryFilter');
  const search = searchInput ? searchInput.value.trim() : '';
  const category = categoryFilter ? categoryFilter.value : 'all';

  try {
    const result = await sendBG('getClipboardHistory', { filters: { search, category } });
    if (!result || !result.success) {
      showToast('Failed to load clipboard items.', 'error');
      return;
    }
    clipboardItems = result.items || [];
    renderClipboard(clipboardItems);
  } catch (err) {
    console.error('Failed to load clipboard:', err);
  }
}

function renderClipboard(items) {
  const list = $('clipboardList');
  if (!list) return;

  if (!items || !items.length) {
    list.innerHTML = '<div class="empty-state">No saved items found. Capture text or add manually!</div>';
    return;
  }

  list.innerHTML = items
    .map(
      (item) => `
    <div class="clipboard-item" data-id="${escapeHtml(item.id)}">
      <div class="clipboard-item-header">
        ${item.pinned ? '<span class="badge badge--pinned">Pinned</span>' : ''}
        <span class="badge badge--${escapeHtml(item.category)}">${escapeHtml(item.category)}</span>
        ${item.label ? `<span style="font-size:10px;color:var(--text-muted);font-weight:600;">${escapeHtml(item.label)}</span>` : ''}
        <span style="margin-left:auto;font-size:10px;color:var(--text-muted);">${item.wordCount || 0} words</span>
      </div>
      <div class="clipboard-item-text">${escapeHtml(item.text)}</div>
      <div class="clipboard-item-meta">
        <span>${formatDate(item.timestamp)}</span>
        ${item.sourceTitle ? `<span>· ${escapeHtml(truncate(item.sourceTitle, 25))}</span>` : ''}
        <span>· ${item.charCount || item.text.length} chars</span>
      </div>
      <div class="clipboard-item-actions">
        <button class="clip-btn clip-btn--primary" data-action="copy" data-id="${escapeHtml(item.id)}">Copy</button>
        <button class="clip-btn" data-action="ask-gemini" data-id="${escapeHtml(item.id)}">Ask Gemini</button>
        <button class="clip-btn" data-action="send-typing" data-id="${escapeHtml(item.id)}">&#8594; Typing</button>
        <button class="clip-btn ${item.pinned ? 'clip-btn--pinned' : ''}" data-action="pin" data-id="${escapeHtml(item.id)}">${item.pinned ? 'Unpin' : 'Pin'}</button>
        <button class="clip-btn" data-action="edit" data-id="${escapeHtml(item.id)}">Edit</button>
        <button class="clip-btn clip-btn--danger" data-action="delete" data-id="${escapeHtml(item.id)}">Delete</button>
      </div>
    </div>`
    )
    .join('');

  list.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', handleClipboardAction);
  });
}

async function handleClipboardAction(e) {
  const { action, id } = e.currentTarget.dataset;
  const item = clipboardItems.find((i) => i.id === id);
  if (!item) return;

  if (action === 'copy') {
    await copyToClipboard(item.text);
    showToast('Copied to clipboard!', 'success');
  } else if (action === 'ask-gemini') {
    openGeminiStudioWithPrompt(item.text, true);
  } else if (action === 'pin') {
    const res = await sendBG('updateClipboardItem', {
      id,
      updates: { pinned: !item.pinned }
    });
    if (res && res.success) {
      showToast(!item.pinned ? 'Clip pinned to top!' : 'Clip unpinned.', 'info');
      loadClipboard();
      loadDashboard();
    }
  } else if (action === 'send-typing') {
    navigateTo('typing');
    setTimeout(() => {
      const ta = $('typingText');
      if (ta) {
        ta.value = item.text;
        updateTypingCharCount();
      }
      showToast('Loaded into Typing Engine!', 'success');
    }, 120);
  } else if (action === 'edit') {
    const edited = await showEditClipDialog(item);
    if (edited && edited.text) {
      const res = await sendBG('updateClipboardItem', {
        id,
        updates: {
          text: edited.text,
          label: edited.label,
          charCount: edited.text.length,
          wordCount: edited.text.split(/\s+/).filter(Boolean).length
        }
      });
      if (res && res.success) {
        showToast('Updated successfully!', 'success');
        loadClipboard();
      }
    }
  } else if (action === 'delete') {
    if (await showConfirmDialog({ title: 'Delete Clip', message: 'Remove this saved item from clipboard history?', confirmText: 'Delete' })) {
      const res = await sendBG('deleteClipboardItem', { id });
      if (res && res.success) {
        showToast('Deleted.', 'info');
        loadClipboard();
        loadDashboard();
      }
    }
  }
}

function initClipboard() {
  let searchTimer = null;
  $('clipboardSearch')?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadClipboard, 250);
  });

  $('categoryFilter')?.addEventListener('change', loadClipboard);
  $('captureClipboardBtn')?.addEventListener('click', captureClipboard);

  $('clearClipboardBtn')?.addEventListener('click', async () => {
    if (await showConfirmDialog({ title: 'Clear Clipboard', message: 'Are you sure you want to clear your entire clipboard history?', confirmText: 'Clear All' })) {
      const res = await sendBG('clearClipboardHistory');
      if (res && res.success) {
        showToast('Clipboard history cleared.', 'info');
        loadClipboard();
        loadDashboard();
      }
    }
  });

  $('addManualClipboard')?.addEventListener('click', () => {
    const modal = $('manualAddModal');
    if (modal) {
      modal.style.display = 'flex';
      $('manualText')?.focus();
    }
  });

  $('closeManualModal')?.addEventListener('click', () => {
    $('manualAddModal').style.display = 'none';
  });
  $('cancelManualModal')?.addEventListener('click', () => {
    $('manualAddModal').style.display = 'none';
  });

  $('saveManualModal')?.addEventListener('click', async () => {
    const text = $('manualText')?.value.trim();
    if (!text) {
      showToast('Please enter some text.', 'warning');
      return;
    }
    const label = $('manualLabel')?.value.trim() || '';
    const category = $('manualCategory')?.value || 'general';

    const res = await sendBG('saveClipboardItem', {
      item: { text, label, category, savedFrom: 'manual_input' }
    });

    if (res && res.success) {
      $('manualAddModal').style.display = 'none';
      if ($('manualText')) $('manualText').value = '';
      if ($('manualLabel')) $('manualLabel').value = '';
      showToast('Saved to clipboard!', 'success');
      loadClipboard();
      loadDashboard();
    } else {
      showToast(res?.error || 'Failed to save item.', 'error');
    }
  });
}

// ─── Smart Paste Engine ───────────────────────────────────────────────────────
let currentPasteText = '';

function analyzePaste(text) {
  currentPasteText = text;
  const analysisCard = $('pasteAnalysisCard');
  if (!text || !text.trim()) {
    if (analysisCard) analysisCard.style.display = 'none';
    return;
  }

  const chars = text.length;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const lines = text.split('\n').length;
  const paragraphs = text.split(/\n\s*\n+/).filter((p) => p.trim()).length || 1;

  // Category detection
  let category = 'general';
  const trimmed = text.trim();
  if (/^(function|class|const|let|var|def |import |#include|public |private |interface )/.test(trimmed) ||
    (/[{}();]/.test(trimmed) && lines > 3)) {
    category = 'code';
  } else if (/^\d+[\.\)]\s/m.test(trimmed) || /\?(\s|$)/.test(trimmed)) {
    category = 'question';
  } else if (paragraphs > 2 && chars > 400) {
    category = 'article';
  } else if (lines > 3 || chars > 150) {
    category = 'paragraph';
  }

  $('pasteCharCount').textContent = `${chars} chars`;
  $('pasteWordCount').textContent = `${words} words`;
  $('pasteLineCount').textContent = `${lines} lines`;
  $('pasteParagraphCount').textContent = `${paragraphs} paragraphs`;

  const catBadge = $('pasteCategory');
  if (catBadge) {
    catBadge.textContent = category;
    catBadge.className = `badge badge--${category}`;
  }

  const preview = $('pastePreview');
  if (preview) {
    preview.textContent = text.length > 300 ? text.substring(0, 300) + '…' : text;
  }

  if (analysisCard) analysisCard.style.display = 'block';
}

function cleanText(text) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/[ \u00A0]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatText(text) {
  return text
    .split(/\n\s*\n/)
    .map((p) =>
      p
        .trim()
        .split('\n')
        .map((l) => l.trim())
        .join('\n')
    )
    .filter(Boolean)
    .join('\n\n');
}

function extractQuestionsFromText(text) {
  const questions = [];
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const seen = new Set();

  const numberedRegex = /^(?:Q?\.?\s*)?(\d+)[\.\):\-]\s+(.+)$/;
  const optionRegex = /^([A-Da-d])[\.\):\-]\s+(.+)$/;
  const standaloneRegex = /^.{8,250}\?$/;

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const match = line.match(numberedRegex);
    if (match) {
      const qNum = parseInt(match[1]);
      let qText = match[2].trim();
      const options = [];
      let j = i + 1;
      while (j < lines.length) {
        const optMatch = lines[j].match(optionRegex);
        if (optMatch) {
          options.push({ letter: optMatch[1].toUpperCase(), text: optMatch[2].trim() });
          j++;
        } else if (lines[j].match(numberedRegex)) {
          break;
        } else if (options.length === 0 && lines[j].length > 3 && !lines[j].match(/^\d+[\.\)]/)) {
          qText += ' ' + lines[j];
          j++;
        } else {
          break;
        }
      }
      const key = qText.substring(0, 45);
      if (!seen.has(key)) {
        seen.add(key);
        questions.push({
          number: qNum,
          text: qText,
          options,
          type: options.length > 0 ? 'mcq' : 'open',
          confidence: options.length > 0 ? 0.95 : 0.82
        });
      }
      i = j;
    } else if (standaloneRegex.test(line)) {
      const key = line.substring(0, 45);
      if (!seen.has(key)) {
        seen.add(key);
        questions.push({
          number: questions.length + 1,
          text: line,
          options: [],
          type: 'open',
          confidence: 0.70
        });
      }
      i++;
    } else {
      i++;
    }
  }
  return questions;
}

function extractParagraphsFromText(text) {
  return text
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 25);
}

function renderPasteQuestions(questions) {
  const card = $('pasteQuestionsCard');
  const countBadge = $('extractedQCount');
  const list = $('pasteQuestionsList');
  if (!card || !list) return;

  if (!questions || !questions.length) {
    card.style.display = 'none';
    return;
  }

  if (countBadge) countBadge.textContent = questions.length;
  list.innerHTML = questions.map((q) => renderQuestionCard(q)).join('');
  attachQuestionCardEvents(list);
  card.style.display = 'block';
}

function initPaste() {
  const pasteInput = $('pasteInput');
  pasteInput?.addEventListener('input', (e) => {
    analyzePaste(e.target.value);
  });

  $('analyzeBtn')?.addEventListener('click', () => {
    analyzePaste(pasteInput.value);
  });

  $('cleanTextBtn')?.addEventListener('click', () => {
    if (!pasteInput.value.trim()) return;
    const cleaned = cleanText(pasteInput.value);
    pasteInput.value = cleaned;
    analyzePaste(cleaned);
    showToast('Text cleaned & normalized!', 'success');
  });

  $('formatTextBtn')?.addEventListener('click', () => {
    if (!pasteInput.value.trim()) return;
    const formatted = formatText(pasteInput.value);
    pasteInput.value = formatted;
    analyzePaste(formatted);
    showToast('Text formatted!', 'success');
  });

  $('extractQBtn')?.addEventListener('click', () => {
    const text = pasteInput.value;
    if (!text.trim()) {
      showToast('Enter or paste text to extract questions.', 'warning');
      return;
    }
    const questions = extractQuestionsFromText(text);
    if (!questions.length) {
      showToast('No questions detected in the text.', 'warning');
      return;
    }
    renderPasteQuestions(questions);
    showToast(`${questions.length} question(s) extracted!`, 'success');
  });

  $('extractParasBtn')?.addEventListener('click', () => {
    const text = pasteInput.value;
    if (!text.trim()) {
      showToast('Enter or paste text first.', 'warning');
      return;
    }
    const paras = extractParagraphsFromText(text);
    if (!paras.length) {
      showToast('No structured paragraphs detected.', 'warning');
      return;
    }
    renderPasteQuestions(
      paras.map((p, idx) => ({
        number: idx + 1,
        text: p,
        options: [],
        type: 'paragraph',
        confidence: 1.0
      }))
    );
    showToast(`${paras.length} paragraph(s) extracted!`, 'success');
  });

  $('savePasteBtn')?.addEventListener('click', async () => {
    const text = pasteInput.value.trim();
    if (!text) {
      showToast('Nothing to save.', 'warning');
      return;
    }
    const res = await sendBG('saveClipboardItem', {
      item: { text, savedFrom: 'smart_paste_editor' }
    });
    if (res && res.success) {
      showToast('Saved to clipboard history!', 'success');
      loadDashboard();
    } else {
      showToast(res?.error || 'Failed to save.', 'error');
    }
  });

  $('copyPasteBtn')?.addEventListener('click', async () => {
    const text = pasteInput.value.trim();
    if (!text) {
      showToast('Nothing to copy.', 'warning');
      return;
    }
    await copyToClipboard(text);
    showToast('Copied to clipboard!', 'success');
  });

  $('exportPasteBtn')?.addEventListener('click', () => {
    const text = pasteInput.value.trim();
    if (!text) {
      showToast('Nothing to export.', 'warning');
      return;
    }
    downloadText(text, `smartpaste-content-${Date.now()}.txt`);
    showToast('Content exported!', 'success');
  });

  $('sendToTypingBtn')?.addEventListener('click', () => {
    const text = pasteInput.value.trim();
    if (!text) {
      showToast('No content to send.', 'warning');
      return;
    }
    navigateTo('typing');
    setTimeout(() => {
      const ta = $('typingText');
      if (ta) {
        ta.value = text;
        updateTypingCharCount();
      }
      showToast('Sent to Typing Engine!', 'success');
    }, 120);
  });
}

// ─── Website Intelligence Scanner ─────────────────────────────────────────────
let lastScanResult = null;

async function scanPage() {
  const scanBtn = $('scanPageBtn');
  const status = $('scanStatus');
  if (scanBtn) scanBtn.disabled = true;
  if (status) status.textContent = 'Scanning webpage structure…';

  try {
    const tabResult = await sendBG('getActiveTab');
    if (!tabResult || !tabResult.success) {
      throw new Error('Could not access active tab.');
    }
    const { tab } = tabResult;
    if (
      tab.url.startsWith('chrome://') ||
      tab.url.startsWith('chrome-extension://') ||
      tab.url.startsWith('edge://') ||
      tab.url.startsWith('about:')
    ) {
      throw new Error('Chrome extensions cannot scan internal browser pages.');
    }

    // Ping top frame; inject cleanly if not yet loaded
    let isReady = false;
    try {
      const ping = await sendContent(tab.id, { action: 'ping' }, { frameId: 0 });
      isReady = ping && ping.success;
    } catch { }

    if (!isReady) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id, frameIds: [0] },
          files: ['content/content-main.js']
        });
        await new Promise((r) => setTimeout(r, 80));
      } catch (err) {
        throw new Error('Please refresh the target webpage and try again.');
      }
    }

    const tStart = performance.now();
    const response = await sendContent(tab.id, { action: 'scanPage' }, { frameId: 0 });
    if (!response || !response.success || !response.data) {
      throw new Error(response?.error || 'Page scan failed.');
    }

    // Also pull text from any cross-origin sub-frames (embedded quizzes/editors) cleanly in parallel
    try {
      const frameDrops = await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        func: () => {
          if (window === window.top) return null;
          if (window.location.href === 'about:blank' || !document.body) return null;
          const t = (document.body.innerText || '').trim();
          return t.length > 40 ? t : null;
        }
      });
      const base = response.data.mainContent || '';
      const extraTexts = (frameDrops || [])
        .map((f) => f?.result)
        .filter((t) => t && !base.includes(t.slice(0, 80)));
      if (extraTexts.length > 0) {
        response.data.mainContent = [base, ...extraTexts].filter(Boolean).join('\n\n').substring(0, 100000);
        response.data.wordCount = response.data.mainContent.split(/\s+/).filter(Boolean).length;
        response.data.charCount = response.data.mainContent.length;
      }
    } catch { /* ignore cross-frame restriction if any */ }

    if (!response.data.title) response.data.title = tab.title || '';
    if (!response.data.domain && tab.url) {
      try { response.data.domain = new URL(tab.url).hostname; } catch { }
    }

    lastScanResult = response.data;
    renderScanResults(response.data);
    const secs = ((performance.now() - tStart) / 1000).toFixed(2);
    if (status) {
      status.textContent = `Completed in ${secs}s! ${response.data.wordCount?.toLocaleString() || 0} words extracted.`;
    }
    $('scanResults').style.display = 'block';
    showToast('Page scanned successfully!', 'success');
    loadDashboard();
  } catch (err) {
    if (status) status.textContent = `Error: ${err.message}`;
    showToast(err.message, 'error');
  } finally {
    if (scanBtn) scanBtn.disabled = false;
  }
}

function renderScanResults(data) {
  if ($('scanTitle')) $('scanTitle').textContent = data.title || '–';
  if ($('scanDomain')) $('scanDomain').textContent = data.domain || '–';
  if ($('scanWordCount')) $('scanWordCount').textContent = data.wordCount?.toLocaleString() || '–';
  if ($('scanHeadingsCount')) $('scanHeadingsCount').textContent = data.headings?.length || 0;
  if ($('scanQuestionsCount')) $('scanQuestionsCount').textContent = data.questions?.length || 0;

  const fullPreview = $('scanFullPreview');
  if (fullPreview) {
    const content = (data.mainContent || '').trim();
    fullPreview.textContent = content ? truncate(content, 2400) : 'No page text extracted.';
  }

  // Headings
  const headList = $('headingsList');
  if (headList) {
    if (data.headings && data.headings.length) {
      headList.innerHTML = data.headings
        .map(
          (h) => `
        <div class="result-item">
          <span style="flex:1;"><strong style="color:var(--primary);">H${h.level}</strong> ${escapeHtml(h.text)}</span>
          <button class="result-copy" data-text="${escapeHtml(h.text)}">Copy</button>
        </div>`
        )
        .join('');
      headList.querySelectorAll('.result-copy').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await copyToClipboard(btn.dataset.text);
          showToast('Heading copied!', 'success');
        });
      });
    } else {
      headList.innerHTML = '<div class="empty-state">No headings detected.</div>';
    }
  }

  // Paragraphs
  const paraList = $('paragraphsList');
  if (paraList) {
    if (data.paragraphs && data.paragraphs.length) {
      paraList.innerHTML = data.paragraphs
        .slice(0, 25)
        .map(
          (p) => `
        <div class="result-item">
          <span style="flex:1;line-height:1.4;">${escapeHtml(truncate(p, 110))}</span>
          <button class="result-copy" data-text="${escapeHtml(p)}">Copy</button>
        </div>`
        )
        .join('');
      paraList.querySelectorAll('.result-copy').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await copyToClipboard(btn.dataset.text);
          showToast('Paragraph copied!', 'success');
        });
      });
    } else {
      paraList.innerHTML = '<div class="empty-state">No paragraphs detected.</div>';
    }
  }

  // Code Blocks
  const codeList = $('codeBlocksList');
  if (codeList) {
    if (data.codeBlocks && data.codeBlocks.length) {
      codeList.innerHTML = data.codeBlocks
        .map(
          (b) => `
        <div class="result-item" style="flex-direction:column;align-items:flex-start;">
          ${b.language ? `<span class="badge badge--code" style="margin-bottom:4px;">${escapeHtml(b.language)}</span>` : ''}
          <code class="scan-code-preview">${escapeHtml(truncate(b.code, 1200))}</code>
          <button class="result-copy" style="margin-top:6px;" data-text="${escapeHtml(b.code)}">Copy Snippet (${b.code.length} chars)</button>
        </div>`
        )
        .join('');
      codeList.querySelectorAll('.result-copy').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await copyToClipboard(btn.dataset.text);
          showToast('Code snippet copied!', 'success');
        });
      });
    } else {
      codeList.innerHTML = '<div class="empty-state">No code blocks detected.</div>';
    }
  }

  if (data.questions && data.questions.length) {
    currentExtractedQuestions = data.questions;
  }
}

function initScanner() {
  $('scanPageBtn')?.addEventListener('click', scanPage);

  $('copyFullScanBtn')?.addEventListener('click', async () => {
    if (!lastScanResult?.mainContent) {
      showToast('No page content to copy.', 'warning');
      return;
    }
    await copyToClipboard(lastScanResult.mainContent);
    showToast('Full page content copied!', 'success');
  });

  $('scanToTyperBtn')?.addEventListener('click', () => {
    const content = lastScanResult?.mainContent;
    if (!content) {
      showToast('Scan a page first.', 'warning');
      return;
    }
    const easyInput = $('easyTextInput');
    if (easyInput) {
      easyInput.value = content;
      if (typeof updateEasyEditorStats === 'function') updateEasyEditorStats();
    }
    navigateTo('dashboard');
    showToast('Full scanned page loaded into Auto-Typer!', 'success');
  });

  $('scanAskGeminiBtn')?.addEventListener('click', () => {
    const content = lastScanResult?.mainContent;
    if (!content) {
      showToast('Scan a page first.', 'warning');
      return;
    }
    navigateTo('dashboard');
    const easyInput = $('easyTextInput');
    if (easyInput) {
      easyInput.value = content;
      if (typeof updateEasyEditorStats === 'function') updateEasyEditorStats();
    }
    const promptTa = $('aiPrompt');
    if (promptTa) promptTa.value = content;
    $('headerAIBtn')?.click();
    showToast('Scanned page sent to Gemini AI Studio!', 'info');
  });

  $('saveScanBtn')?.addEventListener('click', async () => {
    if (!lastScanResult) {
      showToast('No scan result available to save.', 'warning');
      return;
    }
    const res = await sendBG('saveScannedPage', { page: lastScanResult });
    if (res && res.success) {
      showToast('Scan saved to history!', 'success');
      loadDashboard();
    } else {
      showToast('Failed to save scan.', 'error');
    }
  });

  $('exportScanBtn')?.addEventListener('click', () => {
    if (!lastScanResult) {
      showToast('No scan data to export.', 'warning');
      return;
    }
    downloadJSON(lastScanResult, `web-scan-${Date.now()}.json`);
    showToast('Scan exported as JSON!', 'success');
  });

  $('copyHeadingsBtn')?.addEventListener('click', async () => {
    if (!lastScanResult?.headings?.length) {
      showToast('No headings to copy.', 'warning');
      return;
    }
    const text = lastScanResult.headings.map((h) => `${'#'.repeat(h.level)} ${h.text}`).join('\n');
    await copyToClipboard(text);
    showToast('All headings copied!', 'success');
  });

  $('copyParagraphsBtn')?.addEventListener('click', async () => {
    if (!lastScanResult?.paragraphs?.length) {
      showToast('No paragraphs to copy.', 'warning');
      return;
    }
    await copyToClipboard(lastScanResult.paragraphs.join('\n\n'));
    showToast('All paragraphs copied!', 'success');
  });

  $('copyCodeBtn')?.addEventListener('click', async () => {
    if (!lastScanResult?.codeBlocks?.length) {
      showToast('No code snippets to copy.', 'warning');
      return;
    }
    const code = lastScanResult.codeBlocks.map((b) => b.code).join('\n\n/* ────────────────── */\n\n');
    await copyToClipboard(code);
    showToast('All code snippets copied!', 'success');
  });
}

// ─── Question Extractor ───────────────────────────────────────────────────────
let currentExtractedQuestions = [];

function renderQuestionCard(q) {
  const optionsHtml =
    q.options && q.options.length
      ? `<div class="question-options">
          ${q.options
        .map(
          (o) => `
            <div class="question-option">
              <span class="option-letter">${escapeHtml(o.letter)}.</span>
              <span>${escapeHtml(o.text)}</span>
            </div>`
        )
        .join('')}
        </div>`
      : '';

  const confidencePct = Math.round((q.confidence || 0.8) * 100);
  const typeBadge = q.type === 'mcq' ? 'MCQ' : q.type === 'paragraph' ? 'Para' : 'Open';

  return `
    <div class="question-card" data-num="${q.number}" data-id="${escapeHtml(q.id || String(q.number))}">
      <div class="question-header">
        <div class="question-num">${q.number}</div>
        <div class="question-text">${escapeHtml(q.text)}</div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:2px;flex-shrink:0;">
          <span class="badge ${q.type === 'mcq' ? 'badge--question' : ''}">${typeBadge}</span>
          <span class="question-confidence">${confidencePct}%</span>
        </div>
      </div>
      ${optionsHtml}
      <div class="question-actions">
        <button class="clip-btn clip-btn--primary" data-q-action="copy" data-num="${q.number}">Copy</button>
        <button class="clip-btn" data-q-action="ask-gemini" data-num="${q.number}">Ask Gemini</button>
        <button class="clip-btn" data-q-action="save" data-num="${q.number}">Save</button>
        <button class="clip-btn" data-q-action="type" data-num="${q.number}">&#8594; Typing</button>
        ${q.id ? `<button class="clip-btn clip-btn--danger" data-q-action="delete" data-id="${escapeHtml(q.id)}">Delete</button>` : ''}
      </div>
    </div>`;
}

function attachQuestionCardEvents(container) {
  container.querySelectorAll('[data-q-action]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const action = btn.dataset.qAction;
      const num = parseInt(btn.dataset.num);
      const id = btn.dataset.id;
      const q = currentExtractedQuestions.find((item) => item.number === num || item.id === id);
      if (!q && !id) return;

      let formattedText = q ? `${q.number}. ${q.text}` : '';
      if (q && q.options && q.options.length) {
        formattedText += '\n' + q.options.map((o) => `   ${o.letter}. ${o.text}`).join('\n');
      }

      if (action === 'copy') {
        await copyToClipboard(formattedText);
        showToast('Question copied!', 'success');
      } else if (action === 'ask-gemini') {
        openGeminiStudioWithPrompt(formattedText, true);
      } else if (action === 'save') {
        const res = await sendBG('saveClipboardItem', {
          item: { text: formattedText, category: 'question', savedFrom: 'question_extractor' }
        });
        if (res && res.success) {
          showToast('Question saved to clipboard!', 'success');
          loadDashboard();
        }
      } else if (action === 'type') {
        navigateTo('typing');
        setTimeout(() => {
          const ta = $('typingText');
          if (ta) {
            ta.value = formattedText;
            updateTypingCharCount();
          }
          showToast('Loaded into Typing Engine!', 'success');
        }, 120);
      } else if (action === 'delete') {
        const res = await sendBG('deleteExtractedQuestion', { id });
        if (res && res.success) {
          showToast('Deleted from history.', 'info');
          loadQuestions();
          loadDashboard();
        }
      }
    });
  });
}

async function loadQuestions() {
  try {
    const searchVal = $('questionSearch') ? $('questionSearch').value.toLowerCase().trim() : '';
    const res = await sendBG('getExtractedQuestions', { filters: {} });
    const container = $('questionsContainer');
    if (!container) return;

    if (!res || !res.success || !res.questions || !res.questions.length) {
      if (!currentExtractedQuestions.length) {
        container.innerHTML = '<div class="empty-state">No questions found. Click "Extract from Page" or scan a webpage!</div>';
        return;
      }
    } else {
      currentExtractedQuestions = res.questions;
    }

    let questions = currentExtractedQuestions;
    if (searchVal) {
      questions = questions.filter(
        (q) =>
          q.text.toLowerCase().includes(searchVal) ||
          (q.options && q.options.some((o) => o.text.toLowerCase().includes(searchVal)))
      );
    }

    if (!questions.length) {
      container.innerHTML = '<div class="empty-state">No questions match your search.</div>';
      return;
    }

    container.innerHTML = questions.map((q) => renderQuestionCard(q)).join('');
    attachQuestionCardEvents(container);
  } catch (err) {
    console.error('Failed to load questions:', err);
  }
}

async function extractFromPage() {
  const container = $('questionsContainer');
  if (container) {
    container.innerHTML = '<div class="empty-state">Scanning active page for questions and MCQ options…</div>';
  }

  try {
    const tabResult = await sendBG('getActiveTab');
    if (!tabResult || !tabResult.success) throw new Error('No active tab available.');
    const { tab } = tabResult;

    if (
      tab.url.startsWith('chrome://') ||
      tab.url.startsWith('chrome-extension://') ||
      tab.url.startsWith('about:')
    ) {
      throw new Error('Cannot extract from internal browser pages.');
    }

    // Ping / inject content script
    let isReady = false;
    try {
      const ping = await sendContent(tab.id, { action: 'ping' });
      isReady = ping && ping.success;
    } catch { }

    if (!isReady) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id, frameIds: [0] },
          files: ['content/content-main.js']
        });
        await new Promise((r) => setTimeout(r, 80));
      } catch (e) {
        throw new Error('Could not inject into page. Please reload the webpage.');
      }
    }

    const res = await sendContent(tab.id, { action: 'extractQuestions' });
    if (!res || !res.success) throw new Error(res?.error || 'Extraction failed.');

    const questions = res.questions || [];
    if (!questions.length) {
      if (container) {
        container.innerHTML = '<div class="empty-state">No questions or quiz elements found on this page.</div>';
      }
      showToast('No questions detected.', 'warning');
      return;
    }

    // Save to storage
    const sourceId = `page-${Date.now()}`;
    await sendBG('saveExtractedQuestions', { questions, sourceId });

    currentExtractedQuestions = questions;
    loadQuestions();
    showToast(`${questions.length} question(s) successfully extracted!`, 'success');
    loadDashboard();
  } catch (err) {
    if (container) {
      container.innerHTML = `<div class="empty-state">Error: ${escapeHtml(err.message)}</div>`;
    }
    showToast(err.message, 'error');
  }
}

function initQuestions() {
  let searchTimer = null;
  $('questionSearch')?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadQuestions, 250);
  });

  $('extractFromPageBtn')?.addEventListener('click', extractFromPage);

  $('copyAllQuestionsBtn')?.addEventListener('click', async () => {
    if (!currentExtractedQuestions.length) {
      showToast('No questions to copy.', 'warning');
      return;
    }
    const text = currentExtractedQuestions
      .map((q) => {
        let block = `${q.number}. ${q.text}`;
        if (q.options && q.options.length) {
          block += '\n' + q.options.map((o) => `   ${o.letter}. ${o.text}`).join('\n');
        }
        return block;
      })
      .join('\n\n');
    await copyToClipboard(text);
    showToast(`Copied ${currentExtractedQuestions.length} questions!`, 'success');
  });

  $('saveAllQuestionsBtn')?.addEventListener('click', async () => {
    if (!currentExtractedQuestions.length) {
      showToast('No questions to save.', 'warning');
      return;
    }
    for (const q of currentExtractedQuestions) {
      let block = `${q.number}. ${q.text}`;
      if (q.options && q.options.length) {
        block += '\n' + q.options.map((o) => `   ${o.letter}. ${o.text}`).join('\n');
      }
      await sendBG('saveClipboardItem', {
        item: { text: block, category: 'question', savedFrom: 'batch_save' }
      });
    }
    showToast(`Saved ${currentExtractedQuestions.length} questions to clipboard!`, 'success');
    loadDashboard();
  });

  $('exportQuestionsBtn')?.addEventListener('click', () => {
    if (!currentExtractedQuestions.length) {
      showToast('No questions to export.', 'warning');
      return;
    }
    const text = currentExtractedQuestions
      .map((q) => {
        let block = `${q.number}. ${q.text}`;
        if (q.options && q.options.length) {
          block += '\n' + q.options.map((o) => `   ${o.letter}. ${o.text}`).join('\n');
        }
        return block;
      })
      .join('\n\n');
    downloadText(text, `questions-export-${Date.now()}.txt`);
    showToast('Questions exported!', 'success');
  });
}

// ─── Human-Like Controlled Typing Engine ──────────────────────────────────────
let selectedFieldIndex = null;
let typingState = { active: false, paused: false };

function updateTypingCharCount() {
  const ta = $('typingText');
  const text = ta ? ta.value : '';
  if ($('typingCharCount')) $('typingCharCount').textContent = text.length;
  if ($('typingClearBtn')) $('typingClearBtn').style.display = text.length > 0 ? 'inline-flex' : 'none';
  if ($('typingWordCountDisplay')) {
    const words = text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0;
    $('typingWordCountDisplay').textContent = `${words}w`;
  }
}

function renderCustomClipPickerList(items, filter = '') {
  const listEl = $('clipPickerList');
  if (!listEl) return;
  const filtered = filter
    ? items.filter((i) => (i.text || '').toLowerCase().includes(filter.toLowerCase()) || (i.category || '').toLowerCase().includes(filter.toLowerCase()))
    : items;
  if (!filtered || filtered.length === 0) {
    listEl.innerHTML = '<div class="clip-picker-empty">No matching clips found</div>';
    return;
  }
  listEl.innerHTML = filtered
    .map(
      (item) => `
    <div class="clip-picker-item" data-id="${escapeHtml(item.id)}">
      <div class="clip-picker-item-left">
        <span class="clip-picker-badge badge-${escapeHtml(item.category || 'text')}">${escapeHtml((item.category || 'text').toUpperCase())}</span>
        <span class="clip-picker-item-text">${escapeHtml(truncate(item.text, 44))}</span>
      </div>
      <div class="clip-picker-item-meta">${item.wordCount || 0}w</div>
    </div>`
    )
    .join('');
}

function loadTypingDefaults() {
  loadSavedItemsIntoTypingSelector();
  sendBG('getSettings').then((res) => {
    if (!res || !res.success || !res.settings) return;
    const s = res.settings;
    const modeRadio = document.querySelector(
      `input[name="typingMode"][value="${s.typingMode || 'character'}"]`
    );
    if (modeRadio) modeRadio.checked = true;

    const speed = s.typingSpeed || 60;
    const mode = s.typingMode || 'character';
    if ($('typingSpeedSlider')) $('typingSpeedSlider').value = speed;
    if ($('typingSpeedValue')) $('typingSpeedValue').textContent = speed;
    if ($('speedTag')) $('speedTag').textContent = mode === 'instant' ? 'Instant (0 ms)' : `${speed} WPM`;
    if ($('minDelay')) $('minDelay').value = s.minDelay !== undefined ? s.minDelay : 30;
    if ($('maxDelay')) $('maxDelay').value = s.maxDelay !== undefined ? s.maxDelay : 120;
    if ($('fixedSpeed')) $('fixedSpeed').checked = s.fixedSpeed === true;
    if ($('pauseDuration')) $('pauseDuration').value = s.pauseDuration || 500;
    const speedPresetMap = { 60: 'normal', 200: 'wpm200', 500: 'ultra', 1000: 'extreme', 2500: 'turbo', 5000: 'sonic', 10000: 'god' };
    const matchedPreset = mode === 'instant' ? 'instant' : (speedPresetMap[speed] || '');
    $$('.preset-btn').forEach((b) => b.classList.toggle('active', b.dataset.preset === matchedPreset));
    updateTypingCharCount();
  });
}

async function loadSavedItemsIntoTypingSelector() {
  const sel = $('savedClipSelector');
  try {
    const res = await sendBG('getClipboardHistory', { filters: {} });
    if (!res || !res.success || !res.items) return;
    clipboardItems = res.items;

    if (sel) {
      sel.innerHTML = '<option value="">Load from Saved Clipboard Items...</option>' +
        res.items.map(item => `
          <option value="${escapeHtml(item.id)}">
            [${escapeHtml(item.category)}] ${escapeHtml(truncate(item.text, 40))} (${item.wordCount || 0}w)
          </option>
        `).join('');
    }

    renderCustomClipPickerList(clipboardItems);
  } catch (err) {
    console.error('Failed to populate saved items selector:', err);
  }
}

async function detectFields() {
  const btn = $('detectFieldsBtn');
  const list = $('fieldsList');
  if (btn) btn.disabled = true;
  if (list) list.innerHTML = '<div class="empty-state">Scanning webpage for editable inputs...</div>';

  try {
    const tabResult = await sendBG('getActiveTab');
    if (!tabResult || !tabResult.success) throw new Error('No active tab found.');
    const { tab } = tabResult;

    if (
      tab.url.startsWith('chrome://') ||
      tab.url.startsWith('chrome-extension://') ||
      tab.url.startsWith('about:')
    ) {
      throw new Error('Cannot type into internal browser pages.');
    }

    let isReady = false;
    try {
      const ping = await sendContent(tab.id, { action: 'ping' });
      isReady = ping && ping.success;
    } catch { }

    if (!isReady) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content/content-main.js']
        });
        await new Promise((r) => setTimeout(r, 350));
      } catch (err) {
        throw new Error('Could not inject content script into this page.');
      }
    }

    const res = await sendContent(tab.id, { action: 'detectInputFields' });
    if (!res || !res.success) throw new Error(res?.error || 'Field detection failed.');

    selectedFieldIndex = null;
    if (list) list.style.display = 'flex';
    renderFieldsList(res.fields || [], tab.id);
  } catch (err) {
    if (list) list.innerHTML = `<div class="empty-state">Error: ${escapeHtml(err.message)}</div>`;
    showToast(err.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function renderFieldsList(fields, tabId) {
  const list = $('fieldsList');
  if (!list) return;

  if (!fields.length) {
    list.innerHTML =
      '<div class="empty-state">No editable input fields, textareas, or rich-text editors detected.</div>';
    return;
  }

  list.innerHTML = fields
    .map(
      (f) => `
    <div class="field-item" data-index="${f.index}" data-tabid="${tabId}">
      <span class="field-tag">${escapeHtml(f.tag)}</span>
      <span style="flex:1;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
        ${f.placeholder ? `"${escapeHtml(truncate(f.placeholder, 35))}"` : f.id ? `#${escapeHtml(f.id)}` : f.name ? `[name="${escapeHtml(f.name)}"]` : 'Text input'}
      </span>
      <span style="font-size:10px;color:var(--text-muted);">${f.rect?.width || 0}×${f.rect?.height || 0}</span>
    </div>`
    )
    .join('');

  list.querySelectorAll('.field-item').forEach((item) => {
    item.addEventListener('click', async () => {
      list.querySelectorAll('.field-item').forEach((el) => el.classList.remove('selected'));
      item.classList.add('selected');
      selectedFieldIndex = parseInt(item.dataset.index);
      const tId = parseInt(item.dataset.tabid);

      try {
        await sendContent(tId, { action: 'highlightField', fieldIndex: selectedFieldIndex });
      } catch { }

      updateTypingConfirm(item);
      $('typingConfirmCard').style.display = 'block';
    });
  });
}

function updateTypingConfirm(fieldItem) {
  const mode = document.querySelector('input[name="typingMode"]:checked')?.value || 'character';
  const speed = $('typingSpeedSlider')?.value || 60;
  const text = $('typingText')?.value || '';
  const label =
    fieldItem.querySelector('span:nth-child(2)')?.textContent.trim() || 'Selected element';

  if ($('confirmTarget')) $('confirmTarget').textContent = label;
  if ($('confirmMode')) $('confirmMode').textContent = mode.charAt(0).toUpperCase() + mode.slice(1);
  if ($('confirmSpeed')) $('confirmSpeed').textContent = `${speed} WPM`;
  if ($('confirmChars')) $('confirmChars').textContent = text.length;
}

async function startTyping() {
  const text = $('typingText')?.value;
  if (!text || !text.trim()) {
    showToast('Please enter text to type.', 'warning');
    $('typingText')?.focus();
    return;
  }

  const tabResult = await sendBG('getActiveTab');
  if (!tabResult || !tabResult.success) {
    showToast('No active tab available.', 'error');
    return;
  }

  const mode = document.querySelector('input[name="typingMode"]:checked')?.value || 'character';
  const speed = parseInt($('typingSpeedSlider')?.value || 60, 10);
  const config = {
    text,
    mode,
    speed,
    minDelay: parseInt($('minDelay')?.value || 30, 10),
    maxDelay: parseInt($('maxDelay')?.value || 120, 10),
    fixedSpeed: $('fixedSpeed')?.checked === true,
    targetIndex: selectedFieldIndex !== null ? selectedFieldIndex : undefined,
    pauseDuration: parseInt($('pauseDuration')?.value || 500, 10)
  };

  typingState.active = true;
  typingState.paused = false;

  if ($('typingProgressCard')) $('typingProgressCard').style.display = 'block';
  $('typingProgressBar').style.width = '0%';
  $('typingProgressPct').textContent = '0%';
  $('liveCharsTyped').textContent = '0';
  $('liveWordsTyped').textContent = '0';
  $('liveSpeed').textContent = mode === 'instant' ? 'Instant' : `${config.speed}`;
  $('liveETA').textContent = 'Estimating…';
  $('typingStatusBadge').textContent = 'Typing…';

  $('pauseTypingBtn').disabled = false;
  $('stopTypingBtn').disabled = false;
  $('resumeTypingBtn').disabled = true;
  $('restartTypingBtn').disabled = true;

  let completed = false;
  try {
    const res = await sendContent(tabResult.tab.id, { action: 'startTyping', config });
    if (res && res.success) {
      completed = !!res.completed;
    } else {
      showToast(res?.error || 'Click inside an editor on the page or use Pick Box first.', 'error');
    }
  } catch (err) {
    showToast(`Typing error: ${err.message}`, 'error');
  }

  // Record typing session in history
  if (completed) {
    await sendBG('saveTypingSession', {
      session: {
        textLength: text.length,
        mode: config.mode,
        speed: config.speed,
        completed: true
      }
    });
  }

  typingState.active = false;
  if ($('pauseTypingBtn')) $('pauseTypingBtn').disabled = true;
  if ($('stopTypingBtn')) $('stopTypingBtn').disabled = true;
  if ($('resumeTypingBtn')) $('resumeTypingBtn').disabled = true;
  if ($('restartTypingBtn')) $('restartTypingBtn').disabled = false;
  if ($('typingStatusBadge')) $('typingStatusBadge').textContent = completed ? 'Completed' : 'Stopped';
  loadDashboard();
}

function syncTypingConfirmSummary() {
  if (selectedFieldIndex === null) return;
  const mode = document.querySelector('input[name="typingMode"]:checked')?.value || 'character';
  const speed = $('typingSpeedSlider')?.value || 60;
  const text = $('typingText')?.value || '';
  if ($('confirmMode')) $('confirmMode').textContent = mode.charAt(0).toUpperCase() + mode.slice(1);
  if ($('confirmSpeed')) $('confirmSpeed').textContent = mode === 'instant' ? 'Instant (0 ms)' : `${speed} WPM`;
  if ($('confirmChars')) $('confirmChars').textContent = text.length;
}

function initTyping() {
  $('typingText')?.addEventListener('input', () => {
    updateTypingCharCount();
    syncTypingConfirmSummary();
  });

  $('typingPasteBtn')?.addEventListener('click', async () => {
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch {
      text = '';
    }
    if (!text || !text.trim()) {
      const hist = await sendBG('getClipboardHistory', { filters: { limit: 1 } }).catch(() => null);
      if (hist && hist.success && hist.items && hist.items.length > 0) text = hist.items[0].text || '';
    }
    if (text && text.trim()) {
      if ($('typingText')) {
        $('typingText').value = text.trim();
        updateTypingCharCount();
        syncTypingConfirmSummary();
      }
      showToast('Clipboard pasted!', 'success');
    } else {
      showToast('Clipboard is empty.', 'info');
    }
  });

  $('typingClearBtn')?.addEventListener('click', () => {
    if ($('typingText')) {
      $('typingText').value = '';
      updateTypingCharCount();
      syncTypingConfirmSummary();
      $('typingText').focus();
    }
  });

  $('typingFineTuneToggle')?.addEventListener('click', () => {
    const body = $('typingFineTuneBody');
    const btn = $('typingFineTuneToggle');
    if (!body || !btn) return;
    const isOpen = body.style.display !== 'none';
    body.style.display = isOpen ? 'none' : 'block';
    btn.innerHTML = isOpen ? 'Fine Tune &#9662;' : 'Fine Tune &#9652;';
  });

  $('typingPickBoxBtn')?.addEventListener('click', async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) return showToast('No active webpage found', 'error');
      await sendContent(tab.id, { action: 'startTargetPicker' });
      showToast('Target picker active! Click any box on the page.', 'info');
      setTimeout(() => window.close(), 500);
    } catch (err) {
      showToast('Target picker error: ' + err.message, 'error');
    }
  });

  // Speed Presets
  const presets = {
    normal: { speed: 60, min: 30, max: 120, mode: 'character', tag: 'Normal 60 WPM' },
    wpm100: { speed: 100, min: 20, max: 60, mode: 'character', tag: '100 WPM' },
    wpm200: { speed: 200, min: 10, max: 30, mode: 'character', tag: '200 WPM' },
    fast: { speed: 180, min: 10, max: 40, mode: 'character', tag: 'Fast 180 WPM' },
    ultra: { speed: 500, min: 2, max: 10, mode: 'character', tag: 'Ultra 500 WPM' },
    extreme: { speed: 1000, min: 0, max: 3, mode: 'character', tag: 'Extreme 1000 WPM' },
    turbo: { speed: 2500, min: 0, max: 1, mode: 'character', tag: 'Turbo 2500 WPM' },
    sonic: { speed: 5000, min: 0, max: 0, mode: 'character', tag: 'Sonic 5000 WPM' },
    hyper: { speed: 7500, min: 0, max: 0, mode: 'character', tag: 'Hyper 7500 WPM' },
    god: { speed: 10000, min: 0, max: 0, mode: 'character', tag: 'God 10000 WPM' },
    max: { speed: 15000, min: 0, max: 0, mode: 'character', tag: 'Max 15000 WPM' },
    instant: { speed: 15000, min: 0, max: 0, mode: 'instant', tag: 'Instant (0 ms)' }
  };

  $$('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = presets[btn.dataset.preset];
      if (!p) return;
      $$('.preset-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');

      if ($('typingSpeedSlider')) $('typingSpeedSlider').value = p.speed;
      if ($('typingSpeedValue')) $('typingSpeedValue').textContent = p.speed;
      if ($('minDelay')) $('minDelay').value = p.min;
      if ($('maxDelay')) $('maxDelay').value = p.max;
      if ($('speedTag')) $('speedTag').textContent = p.tag;

      const radio = document.querySelector(`input[name="typingMode"][value="${p.mode}"]`);
      if (radio) radio.checked = true;

      syncTypingConfirmSummary();
      showToast(`Speed: ${p.tag}`, 'info');
    });
  });

  $$('input[name="typingMode"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      if (radio.checked) {
        if (radio.value === 'instant') {
          if ($('minDelay')) $('minDelay').value = 0;
          if ($('maxDelay')) $('maxDelay').value = 0;
          if ($('speedTag')) $('speedTag').textContent = 'Instant (0 ms)';
        } else {
          const wpm = parseInt($('typingSpeedSlider')?.value || 60, 10);
          if ($('speedTag')) $('speedTag').textContent = `${wpm} WPM`;
        }
        syncTypingConfirmSummary();
      }
    });
  });

  // Custom Luxury Clip Picker Events
  const pickerTrigger = $('clipPickerTrigger');
  const pickerDropdown = $('clipPickerDropdown');
  const pickerSearch = $('clipPickerSearch');
  const pickerList = $('clipPickerList');

  pickerTrigger?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = pickerDropdown && pickerDropdown.style.display !== 'none';
    if (pickerDropdown) pickerDropdown.style.display = isOpen ? 'none' : 'block';
    pickerTrigger.classList.toggle('open', !isOpen);
    if (!isOpen && pickerSearch) {
      pickerSearch.value = '';
      renderCustomClipPickerList(clipboardItems);
      setTimeout(() => pickerSearch.focus(), 50);
    }
  });

  pickerSearch?.addEventListener('input', (e) => {
    renderCustomClipPickerList(clipboardItems, e.target.value.trim());
  });

  pickerList?.addEventListener('click', (e) => {
    const itemEl = e.target.closest('.clip-picker-item');
    if (!itemEl) return;
    const chosenId = itemEl.dataset.id;
    const item = clipboardItems.find((i) => i.id === chosenId);
    if (item) {
      if ($('typingText')) {
        $('typingText').value = item.text;
        updateTypingCharCount();
      }
      if ($('clipPickerSelectedText')) {
        $('clipPickerSelectedText').textContent = truncate(item.text, 36);
      }
      if ($('savedClipSelector')) {
        $('savedClipSelector').value = item.id;
      }
      if (pickerDropdown) pickerDropdown.style.display = 'none';
      pickerTrigger?.classList.remove('open');
      showToast('Loaded saved clip into Typing Engine!', 'success');
    }
  });

  // Close custom picker on outside click
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#customClipPicker')) {
      if (pickerDropdown) pickerDropdown.style.display = 'none';
      pickerTrigger?.classList.remove('open');
    }
  });

  // Saved Clipboard Item loader (native fallback)
  $('savedClipSelector')?.addEventListener('change', (e) => {
    const chosenId = e.target.value;
    if (!chosenId) return;
    const item = clipboardItems.find((i) => i.id === chosenId);
    if (item) {
      if ($('typingText')) {
        $('typingText').value = item.text;
        updateTypingCharCount();
      }
      if ($('clipPickerSelectedText')) {
        $('clipPickerSelectedText').textContent = truncate(item.text, 36);
      }
      showToast('Loaded saved text into editor.', 'info');
    }
  });

  $('typingSpeedSlider')?.addEventListener('input', (e) => {
    const wpm = parseInt(e.target.value, 10) || 60;
    if ($('typingSpeedValue')) $('typingSpeedValue').textContent = wpm;
    $$('.preset-btn').forEach((b) => b.classList.remove('active'));
    if ($('speedTag')) $('speedTag').textContent = `${wpm} WPM`;

    // Keep min/max human delay aligned with the chosen WPM
    const avgMs = Math.round(60000 / Math.max(10, wpm * 5));
    const nextMin = wpm >= 2500 ? 0 : Math.max(0, Math.round(avgMs * 0.45));
    const nextMax = wpm >= 5000 ? 0 : (wpm >= 2500 ? 1 : Math.max(1, Math.round(avgMs * 1.45)));
    if ($('minDelay')) $('minDelay').value = nextMin;
    if ($('maxDelay')) $('maxDelay').value = nextMax;

    const currentMode = document.querySelector('input[name="typingMode"]:checked')?.value;
    if (currentMode === 'instant') {
      const charRadio = document.querySelector('input[name="typingMode"][value="character"]');
      if (charRadio) charRadio.checked = true;
    }
    syncTypingConfirmSummary();
  });

  $('detectFieldsBtn')?.addEventListener('click', detectFields);
  $('startTypingBtn')?.addEventListener('click', startTyping);

  $('pauseTypingBtn')?.addEventListener('click', async () => {
    const tabResult = await sendBG('getActiveTab');
    if (!tabResult || !tabResult.success) return;
    await sendContent(tabResult.tab.id, { action: 'pauseTyping' });
    typingState.paused = true;
    $('pauseTypingBtn').disabled = true;
    $('resumeTypingBtn').disabled = false;
    $('typingStatusBadge').textContent = 'Paused';
    showToast('Typing paused.', 'info');
  });

  $('resumeTypingBtn')?.addEventListener('click', async () => {
    const tabResult = await sendBG('getActiveTab');
    if (!tabResult || !tabResult.success) return;
    await sendContent(tabResult.tab.id, { action: 'resumeTyping' });
    typingState.paused = false;
    $('pauseTypingBtn').disabled = false;
    $('resumeTypingBtn').disabled = true;
    $('typingStatusBadge').textContent = 'Typing…';
    showToast('Typing resumed.', 'info');
  });

  $('stopTypingBtn')?.addEventListener('click', async () => {
    const tabResult = await sendBG('getActiveTab');
    if (!tabResult || !tabResult.success) return;
    await sendContent(tabResult.tab.id, { action: 'stopTyping' });
    typingState.active = false;
    $('pauseTypingBtn').disabled = true;
    $('stopTypingBtn').disabled = true;
    $('resumeTypingBtn').disabled = true;
    $('restartTypingBtn').disabled = false;
    $('typingStatusBadge').textContent = 'Stopped';
    showToast('Typing stopped.', 'warning');
  });

  $('restartTypingBtn')?.addEventListener('click', () => {
    $('typingProgressCard').style.display = 'none';
    if ($('typingConfirmCard')) $('typingConfirmCard').style.display = 'block';
    typingState.active = false;
  });
}

// Listen for typing progress events from content-script
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === 'typingProgress') {
    const { status, total, typed } = message;
    const pct = total ? Math.min(100, Math.round((typed / total) * 100)) : 0;
    if ($('typingProgressBar')) $('typingProgressBar').style.width = `${pct}%`;
    if ($('typingProgressPct')) $('typingProgressPct').textContent = `${pct}%`;
    if ($('liveCharsTyped')) $('liveCharsTyped').textContent = typed || 0;
    if ($('liveWordsTyped')) {
      const text = $('typingText')?.value || '';
      const sub = text.substring(0, typed || 0);
      $('liveWordsTyped').textContent = sub.trim().split(/\s+/).filter(Boolean).length;
    }
    if (status && $('typingStatusBadge')) {
      $('typingStatusBadge').textContent = status.charAt(0).toUpperCase() + status.slice(1);
    }
  }
});

// ─── History ──────────────────────────────────────────────────────────────────
async function loadHistory() {
  const activeTab = document.querySelector('.history-tab.active')?.dataset.tab || 'clipboard-history';
  loadHistoryTab(activeTab);
}

async function loadHistoryTab(tab) {
  if (tab === 'clipboard-history') {
    const res = await sendBG('getClipboardHistory', { filters: {} });
    const list = $('historyClipboardList');
    if (!list) return;
    if (!res || !res.success || !res.items.length) {
      list.innerHTML = '<div class="empty-state">No clipboard history items recorded yet.</div>';
      return;
    }
    list.innerHTML = res.items
      .map(
        (item) => `
      <div class="clipboard-item">
        <div class="clipboard-item-header">
          <span class="badge badge--${escapeHtml(item.category)}">${escapeHtml(item.category)}</span>
          <span style="margin-left:auto;font-size:10px;color:var(--text-muted);">${formatDate(item.timestamp)}</span>
        </div>
        <div class="clipboard-item-text">${escapeHtml(item.text)}</div>
        <div class="clipboard-item-actions">
          <button class="clip-btn clip-btn--primary" data-copy-text="${escapeHtml(item.text)}">Copy</button>
          <button class="clip-btn clip-btn--danger" data-del-clip="${escapeHtml(item.id)}">Delete</button>
        </div>
      </div>`
      )
      .join('');

    list.querySelectorAll('[data-copy-text]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await copyToClipboard(btn.dataset.copyText);
        showToast('Copied to clipboard!', 'success');
      });
    });

    list.querySelectorAll('[data-del-clip]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (await showConfirmDialog({ title: 'Delete Clip', message: 'Delete this item from history?', confirmText: 'Delete' })) {
          await sendBG('deleteClipboardItem', { id: btn.dataset.delClip });
          loadHistoryTab('clipboard-history');
          loadDashboard();
        }
      });
    });
  } else if (tab === 'scanned-history') {
    const res = await sendBG('getScannedPages');
    const list = $('historyScannedList');
    if (!list) return;
    if (!res || !res.success || !res.pages.length) {
      list.innerHTML = '<div class="empty-state">No scanned pages saved yet.</div>';
      return;
    }
    list.innerHTML = res.pages
      .map(
        (p) => `
      <div class="clipboard-item">
        <div class="clipboard-item-header">
          <strong style="font-size:12px;">${escapeHtml(truncate(p.title, 45))}</strong>
        </div>
        <div class="clipboard-item-meta">
          <span>${escapeHtml(p.domain || '')}</span>
          <span>·</span>
          <span>${p.wordCount?.toLocaleString() || 0} words</span>
          <span>·</span>
          <span>${formatDate(p.timestamp)}</span>
        </div>
        <div class="clipboard-item-actions">
          <button class="clip-btn clip-btn--danger" data-del-page="${escapeHtml(p.id)}">Delete</button>
        </div>
      </div>`
      )
      .join('');

    list.querySelectorAll('[data-del-page]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (await showConfirmDialog({ title: 'Delete Scan', message: 'Delete this saved page scan?', confirmText: 'Delete' })) {
          await sendBG('deleteScannedPage', { id: btn.dataset.delPage });
          loadHistoryTab('scanned-history');
          loadDashboard();
        }
      });
    });
  } else if (tab === 'questions-history') {
    const res = await sendBG('getExtractedQuestions', { filters: {} });
    const list = $('historyQuestionsList');
    if (!list) return;
    if (!res || !res.success || !res.questions.length) {
      list.innerHTML = '<div class="empty-state">No extracted questions saved yet.</div>';
      return;
    }
    currentExtractedQuestions = res.questions;
    list.innerHTML = res.questions.slice(0, 50).map((q) => renderQuestionCard(q)).join('');
    attachQuestionCardEvents(list);
  } else if (tab === 'typing-history') {
    const res = await sendBG('getTypingSessions');
    const list = $('historyTypingList');
    if (!list) return;
    if (!res || !res.success || !res.sessions.length) {
      list.innerHTML = '<div class="empty-state">No typing sessions recorded yet.</div>';
      return;
    }
    list.innerHTML = res.sessions
      .map(
        (s) => `
      <div class="clipboard-item">
        <div class="clipboard-item-header">
          <span class="badge">${escapeHtml(s.mode || 'character')}</span>
          <span style="margin-left:auto;font-size:10px;color:var(--text-muted);">${formatDate(s.timestamp)}</span>
        </div>
        <div class="clipboard-item-meta">
          <span>${s.textLength} chars typed</span>
          <span>·</span>
          <span>${s.speed} WPM target</span>
          <span>·</span>
          <span>${s.completed ? 'Completed' : 'Partial'}</span>
        </div>
      </div>`
      )
      .join('');
  }
}

function initHistory() {
  $$('.history-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      $$('.history-tab').forEach((t) => t.classList.remove('active'));
      $$('.history-panel').forEach((p) => p.classList.remove('active'));
      tab.classList.add('active');
      const targetPanel = $(`tab-${tab.dataset.tab}`);
      if (targetPanel) targetPanel.classList.add('active');
      loadHistoryTab(tab.dataset.tab);
    });
  });

  $('exportHistoryPdfBtn')?.addEventListener('click', async () => {
    const res = await sendBG('exportData', { types: ['all'] });
    if (res && res.success) {
      downloadPDFReport(res.data, `smartpaste-report-${Date.now()}.pdf`);
      showToast('Neat PDF report exported!', 'success');
    }
  });

  $('exportHistoryBtn')?.addEventListener('click', async () => {
    const res = await sendBG('exportData', { types: ['all'] });
    if (res && res.success) {
      downloadJSON(res.data, `smartpaste-backup-${Date.now()}.json`);
      showToast('All data exported as JSON!', 'success');
    }
  });

  $('clearAllBtn')?.addEventListener('click', async () => {
    if (await showConfirmDialog({ title: 'Clear History', message: 'Clear all history records? This action cannot be reversed.', confirmText: 'Clear All' })) {
      await sendBG('clearAllData');
      showToast('All history cleared.', 'info');
      loadHistory();
      loadDashboard();
    }
  });
}

// ─── Settings ─────────────────────────────────────────────────────────────────
async function loadSettings() {
  try {
    const res = await sendBG('getSettings');
    if (res && res.success && res.settings) {
      const s = res.settings;
      const activeTheme = document.documentElement.getAttribute('data-theme') || s.theme || 'dark';
      if ($('settingTheme')) $('settingTheme').value = activeTheme;
      const activeSize = localStorage.getItem('spp-popup-size') || s.popupSize || 'standard';
      if ($('settingPopupSize')) $('settingPopupSize').value = activeSize;
      if ($('settingMaxItems')) $('settingMaxItems').value = s.maxClipboardItems || 200;
      if ($('settingAutoDetect')) $('settingAutoDetect').checked = s.autoDetectQuestions !== false;
      if ($('settingTypingSpeed')) $('settingTypingSpeed').value = s.typingSpeed || 60;
      if ($('settingTypingMode')) $('settingTypingMode').value = s.typingMode || 'character';
      if ($('settingPauseParagraph')) $('settingPauseParagraph').checked = s.pauseAfterParagraph !== false;

      if (s.apiKeys) {
        if ($('keyGemini')) $('keyGemini').value = s.apiKeys.gemini || '';
      }
      if ($('settingGeminiModel')) $('settingGeminiModel').value = s.geminiModel || 'auto';
      if ($('settingAiLanguage')) $('settingAiLanguage').value = s.aiLanguage || 'auto';
      if ($('settingAiStyle')) $('settingAiStyle').value = s.aiStyle || 'code-only';
    }

    const usage = await sendBG('getStorageUsage');
    if (usage && usage.success) {
      const pct = usage.bytesUsed > 0
        ? Math.max(1.5, Math.min(100, (usage.bytesUsed / usage.bytesTotal) * 100))
        : 0;
      if ($('storageBar')) $('storageBar').style.width = `${pct}%`;
      const kb = Math.round(usage.bytesUsed / 1024);
      const totalKb = Math.round(usage.bytesTotal / 1024);
      if ($('storageLabel')) $('storageLabel').textContent = `${kb} KB of ${totalKb} KB used`;
    }
  } catch (err) {
    console.error('Failed to load settings:', err);
  }
}

function initSettings() {
  const autoSaveField = (updates, toastMsg = 'Preference updated') => {
    sendBG('saveSettings', { settings: updates }).then((res) => {
      if (res && res.success) showToast(toastMsg, 'success', 1500);
    }).catch(() => {});
  };

  $('settingTheme')?.addEventListener('change', (e) => {
    themeToggledByUser = true;
    const next = e.target.value === 'light' ? 'light' : 'dark';
    applyTheme(next);
    autoSaveField({ theme: next }, `Theme: ${next}`);
  });

  $('settingPopupSize')?.addEventListener('change', (e) => {
    const next = e.target.value || 'standard';
    applyPopupSize(next);
    autoSaveField({ popupSize: next }, `Popup size: ${next}`);
  });

  $('settingGeminiModel')?.addEventListener('change', (e) => {
    const val = e.target.value || 'auto';
    if ($('easyAiModel')) $('easyAiModel').value = val;
    if ($('aiModelSelect')) $('aiModelSelect').value = val;
    autoSaveField({ geminiModel: val }, 'Gemini model saved');
  });

  $('settingAiLanguage')?.addEventListener('change', (e) => {
    const val = e.target.value || 'auto';
    if ($('easyAiLang')) $('easyAiLang').value = val;
    if ($('aiLangSelect')) $('aiLangSelect').value = val;
    autoSaveField({ aiLanguage: val }, `Language: ${val}`);
  });

  $('settingAiStyle')?.addEventListener('change', (e) => {
    const val = e.target.value || 'code-only';
    if ($('aiStyleSelect')) $('aiStyleSelect').value = val;
    autoSaveField({ aiStyle: val }, 'AI output style saved');
  });

  $('settingAutoDetect')?.addEventListener('change', (e) => {
    autoSaveField({ autoDetectQuestions: e.target.checked === true });
  });

  $('settingTypingMode')?.addEventListener('change', (e) => {
    autoSaveField({ typingMode: e.target.value || 'character' });
  });

  $('settingPauseParagraph')?.addEventListener('change', (e) => {
    autoSaveField({ pauseAfterParagraph: e.target.checked === true });
  });

  $('settingMaxItems')?.addEventListener('change', (e) => {
    const val = Math.max(10, Math.min(1000, parseInt(e.target.value, 10) || 200));
    e.target.value = val;
    autoSaveField({ maxClipboardItems: val });
  });

  $('settingTypingSpeed')?.addEventListener('change', (e) => {
    const val = Math.max(10, Math.min(15000, parseInt(e.target.value, 10) || 60));
    e.target.value = val;
    autoSaveField({ typingSpeed: val });
  });

  $('toggleGeminiKeyBtn')?.addEventListener('click', () => {
    const inp = $('keyGemini');
    const btn = $('toggleGeminiKeyBtn');
    if (!inp || !btn) return;
    const isHidden = inp.type === 'password';
    inp.type = isHidden ? 'text' : 'password';
    btn.textContent = isHidden ? 'Hide' : 'Show';
  });

  $('testGeminiKeyBtn')?.addEventListener('click', async () => {
    const statusEl = $('geminiKeyTestStatus');
    const btn = $('testGeminiKeyBtn');
    const key = $('keyGemini')?.value.trim() || '';
    if (btn) btn.disabled = true;
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.className = 'gemini-test-status';
      statusEl.textContent = 'Testing Gemini API key...';
    }
    try {
      const res = await sendBG('testGeminiKey', { apiKey: key });
      if (res && res.success) {
        if (key) {
          await sendBG('saveSettings', { settings: { apiKeys: { gemini: key } } });
        }
        if (statusEl) {
          statusEl.className = 'gemini-test-status gemini-test-status--ok';
          statusEl.textContent = `Key valid & saved! ${res.modelCount} text/code models available (Top: ${res.topModel}).`;
        }
        showToast('Gemini key verified & saved!', 'success');
      } else {
        if (statusEl) {
          statusEl.className = 'gemini-test-status gemini-test-status--err';
          statusEl.textContent = `Error: ${res?.error || 'Invalid key'}`;
        }
        showToast(res?.error || 'Gemini key check failed.', 'error');
      }
    } catch (err) {
      if (statusEl) {
        statusEl.className = 'gemini-test-status gemini-test-status--err';
        statusEl.textContent = `Error: ${err.message}`;
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $('saveSettingsBtn')?.addEventListener('click', async () => {
    const maxItems = Math.min(1000, Math.max(10, parseInt($('settingMaxItems')?.value || 200, 10)));
    const typingSpeed = Math.min(15000, Math.max(10, parseInt($('settingTypingSpeed')?.value || 60, 10)));
    if ($('settingMaxItems')) $('settingMaxItems').value = maxItems;
    if ($('settingTypingSpeed')) $('settingTypingSpeed').value = typingSpeed;

    const newSettings = {
      theme: $('settingTheme')?.value || 'dark',
      popupSize: $('settingPopupSize')?.value || 'standard',
      maxClipboardItems: maxItems,
      autoDetectQuestions: $('settingAutoDetect')?.checked === true,
      typingSpeed,
      typingMode: $('settingTypingMode')?.value || 'character',
      pauseAfterParagraph: $('settingPauseParagraph')?.checked === true,
      geminiModel: $('settingGeminiModel')?.value || 'auto',
      aiLanguage: $('settingAiLanguage')?.value || 'auto',
      aiStyle: $('settingAiStyle')?.value || 'code-only',
      apiKeys: {
        gemini: $('keyGemini')?.value.trim() || ''
      }
    };

    const res = await sendBG('saveSettings', { settings: newSettings });
    if (res && res.success) {
      themeToggledByUser = true;
      applyTheme(newSettings.theme);
      showToast('Settings saved successfully!', 'success');
    } else {
      showToast('Failed to save settings.', 'error');
    }
  });

  $('exportPdfBtn')?.addEventListener('click', async () => {
    const res = await sendBG('exportData', { types: ['all'] });
    if (res && res.success) {
      downloadPDFReport(res.data, `smartpaste-pro-report-${Date.now()}.pdf`);
      showToast('PDF report exported with header & footer!', 'success');
    }
  });

  $('exportDataBtn')?.addEventListener('click', async () => {
    const res = await sendBG('exportData', { types: ['all'] });
    if (res && res.success) {
      downloadJSON(res.data, `smartpaste-data-export-${Date.now()}.json`);
      showToast('JSON backup exported!', 'success');
    }
  });

  $('importDataBtn')?.addEventListener('click', () => {
    $('importFileInput')?.click();
  });

  $('importFileInput')?.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const content = await file.text();
      const parsed = JSON.parse(content);
      if (!parsed.version) throw new Error('Unrecognized backup format.');
      if (await showConfirmDialog({ title: 'Import Backup', message: 'Import data? This will merge with your existing clipboard and history records.', confirmText: 'Import', danger: false })) {
        const res = await sendBG('importData', { data: parsed });
        if (res && res.success) {
          showToast('Data imported successfully!', 'success');
          loadSettings();
          loadDashboard();
        }
      }
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 'error');
    }
    e.target.value = '';
  });

  $('clearAllDataBtn')?.addEventListener('click', async () => {
    if (await showConfirmDialog({ title: 'Erase All Data', message: 'Erase all saved clipboard, scans, questions, and sessions? (Settings preserved)', confirmText: 'Erase Data' })) {
      await sendBG('clearAllData');
      showToast('All data erased.', 'info');
      loadDashboard();
      loadSettings();
    }
  });
}

const WELCOME_TOUR_VERSION = '2.0.0';

function openWelcomeTour() {
  const modal = $('welcomeTourModal');
  if (modal) modal.style.display = 'flex';
}

function closeWelcomeTour(markSeen = true) {
  const modal = $('welcomeTourModal');
  if (modal) modal.style.display = 'none';
  if (markSeen) {
    chrome.storage.local.set({ spp_whats_new_version: WELCOME_TOUR_VERSION }).catch(() => {});
  }
}

function initWelcomeTour() {
  $('headerGuideBtn')?.addEventListener('click', openWelcomeTour);
  $('openFeatureGuideBtn')?.addEventListener('click', openWelcomeTour);
  $('closeWelcomeTourModal')?.addEventListener('click', () => closeWelcomeTour(true));
  $('startUsingTourBtn')?.addEventListener('click', () => closeWelcomeTour(true));

  $('welcomeTourModal')?.addEventListener('click', (e) => {
    if (e.target === $('welcomeTourModal')) closeWelcomeTour(true);
  });

  document.addEventListener('keydown', (e) => {
    const modal = $('welcomeTourModal');
    if (e.key === 'Escape' && modal && modal.style.display !== 'none') {
      closeWelcomeTour(true);
    }
  });

  $$('[data-tour-nav]').forEach((item) => {
    item.addEventListener('click', () => {
      const target = item.dataset.tourNav;
      closeWelcomeTour(true);
      if (target === 'gemini') {
        navigateTo('dashboard');
        const aiCard = $('aiAssistantCard');
        if (aiCard) {
          aiCard.classList.add('visible');
          $('headerAIBtn')?.classList.add('active');
          setTimeout(() => {
            aiCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
            $('aiPrompt')?.focus();
          }, 80);
        }
      } else if (target) {
        navigateTo(target);
      }
    });
  });

  chrome.storage.local.get(['spp_whats_new_version'], (data) => {
    if (!data || data.spp_whats_new_version !== WELCOME_TOUR_VERSION) {
      openWelcomeTour();
    }
  });
}

// ─── Entry Point ──────────────────────────────────────────────────────────────
async function init() {
  initTheme();
  initNavigation();
  initDashboard();
  initAI();
  initClipboard();
  initPaste();
  initScanner();
  initQuestions();
  initTyping();
  initHistory();
  initSettings();
  initWelcomeTour();
  sendBG('warmupAI').catch(() => {});
  await loadDashboard();
}

document.addEventListener('DOMContentLoaded', init);

