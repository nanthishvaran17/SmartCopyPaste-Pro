'use strict';

// ─── Storage Keys ────────────────────────────────────────────────────────────
const STORAGE_KEYS = {
  CLIPBOARD_HISTORY: 'clipboard_history',
  SCANNED_PAGES: 'scanned_pages',
  EXTRACTED_QUESTIONS: 'extracted_questions',
  TYPING_SESSIONS: 'typing_sessions',
  SETTINGS: 'settings',
  STATS: 'stats'
};

// ─── Default Settings ─────────────────────────────────────────────────────────
const DEFAULT_SETTINGS = {
  theme: 'dark',
  typingMode: 'character',
  typingSpeed: 60,
  minDelay: 30,
  maxDelay: 120,
  fixedSpeed: false,
  pauseAfterParagraph: true,
  pauseDuration: 500,
  maxClipboardItems: 200,
  autoDetectQuestions: true,
  showNotifications: true,
  apiKeys: {
    gemini: ''
  },
  aiProvider: 'gemini',
  geminiModel: 'auto',
  aiLanguage: 'auto',
  aiStyle: 'code-only'
};

const DEFAULT_STATS = {
  totalSaved: 0,
  totalScanned: 0,
  questionsExtracted: 0,
  typingSessions: 0,
  lastActivity: null
};

// ─── Initialization ───────────────────────────────────────────────────────────
chrome.runtime.onInstalled.addListener(async (details) => {
  // Initialize storage with defaults
  const existing = await chrome.storage.local.get([STORAGE_KEYS.SETTINGS, STORAGE_KEYS.STATS]);
  
  if (!existing[STORAGE_KEYS.SETTINGS]) {
    await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: DEFAULT_SETTINGS });
  }
  if (!existing[STORAGE_KEYS.STATS]) {
    await chrome.storage.local.set({ [STORAGE_KEYS.STATS]: DEFAULT_STATS });
  }

  // Setup context menu
  chrome.contextMenus && setupContextMenus();

  // Inject content script into all currently open tabs so user doesn't need to refresh tabs
  injectContentScriptToAllTabs();
});

// Auto-inject on browser startup
if (chrome.runtime.onStartup) {
  chrome.runtime.onStartup.addListener(() => {
    injectContentScriptToAllTabs();
  });
}

// Automatically ensure content script on any page that completes navigation
if (chrome.tabs && chrome.tabs.onUpdated) {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete' && tab && tab.url && !isRestrictedUrl(tab.url)) {
      chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        files: ['content/content-main.js']
      }).catch(() => {});
    }
  });
}

function isRestrictedUrl(url) {
  if (!url) return true;
  return url.startsWith('chrome://') ||
    url.startsWith('edge://') ||
    url.startsWith('about:') ||
    url.startsWith('chrome-extension://') ||
    url.startsWith('view-source:') ||
    url.includes('chrome.google.com/webstore') ||
    url.includes('chromewebstore.google.com');
}

async function injectContentScriptToAllTabs() {
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (!tab.id || !tab.url || isRestrictedUrl(tab.url)) continue;
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id, allFrames: true },
          files: ['content/content-main.js']
        });
      } catch (e) {
        // Tab might be discarded or sandboxed
      }
    }
  } catch (err) {
    // Ignore query error
  }
}

function setupContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'saveSelectedText',
      title: 'Save to SmartPaste Pro',
      contexts: ['selection']
    });
    chrome.contextMenus.create({
      id: 'scanPageContent',
      title: 'Scan Page with SmartPaste Pro',
      contexts: ['page']
    });
  });
}

// ─── Context Menu Handler ─────────────────────────────────────────────────────
if (chrome.contextMenus) {
  chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId === 'saveSelectedText' && info.selectionText) {
      await saveClipboardItem({
        text: info.selectionText,
        sourceUrl: tab.url,
        sourceTitle: tab.title,
        category: 'general',
        label: '',
        savedFrom: 'context_menu'
      });
      showNotification('Text saved to SmartPaste Pro!');
    } else if (info.menuItemId === 'scanPageContent') {
      chrome.tabs.sendMessage(tab.id, { action: 'scanPage' });
    }
  });
}

// ─── Message Handler ──────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender).then(sendResponse).catch(err => {
    console.error('[SmartPaste SW] Error:', err);
    sendResponse({ success: false, error: err.message });
  });
  return true; // Keep message channel open for async
});

async function handleMessage(message, sender) {
  const { action } = message;

  switch (action) {
    case 'getSettings':
      return getSettings();
    case 'saveSettings':
      return saveSettings(message.settings);
    case 'getStats':
      return getStats();
    case 'updateStats':
      return updateStats(message.updates);
    case 'getClipboardHistory':
      return getClipboardHistory(message.filters);
    case 'saveClipboardItem':
      return saveClipboardItem(message.item);
    case 'updateClipboardItem':
      return updateClipboardItem(message.id, message.updates);
    case 'deleteClipboardItem':
      return deleteClipboardItem(message.id);
    case 'clearClipboardHistory':
      return clearClipboardHistory();
    case 'getScannedPages':
      return getScannedPages();
    case 'saveScannedPage':
      return saveScannedPage(message.page);
    case 'deleteScannedPage':
      return deleteScannedPage(message.id);
    case 'getExtractedQuestions':
      return getExtractedQuestions(message.filters);
    case 'saveExtractedQuestions':
      return saveExtractedQuestions(message.questions, message.sourceId);
    case 'deleteExtractedQuestion':
      return deleteExtractedQuestion(message.id);
    case 'getTypingSessions':
      return getTypingSessions();
    case 'saveTypingSession':
      return saveTypingSession(message.session);
    case 'sendToContentScript':
      return sendToContentScript(message.tabId, message.payload);
    case 'getActiveTab':
      return getActiveTab();
    case 'exportData':
      return exportData(message.types);
    case 'importData':
      return importData(message.data);
    case 'clearAllData':
      return clearAllData();
    case 'getStorageUsage':
      return getStorageUsage();
    case 'generateAI':
    case 'callAI': {
      const res = await handleAICall(
        message.provider || 'gemini',
        message.prompt,
        message.systemPrompt,
        {
          model: message.model,
          language: message.language,
          style: message.style,
          task: message.task
        }
      );
      if (res && res.reply && !res.text) res.text = res.reply;
      return res;
    }
    case 'testGeminiKey':
      return testGeminiKey(message.apiKey);
    case 'openAIWeb':
      return openAIWeb(message.provider || 'gemini', message.text);
    case 'toggleHUDInTab': {
      const tabId = sender.tab ? sender.tab.id : null;
      if (tabId) {
        chrome.tabs.sendMessage(tabId, { action: 'toggleHUD' }, { frameId: 0 }).catch(() => {});
      }
      return { success: true };
    }
    case 'mainWorldAction':
      return handleMainWorldAction(message, sender);
    default:
      throw new Error(`Unknown action: ${action}`);
  }
}

// ─── Main World Scripting Bridge (Bypasses Page CSP for Pristine Code Injection) ─
async function safeExecuteMainScript(tabId, func, args = []) {
  try {
    return await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      world: 'MAIN',
      func,
      args
    });
  } catch (err) {
    try {
      return await chrome.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func,
        args
      });
    } catch (e) {
      return null;
    }
  }
}

async function handleMainWorldAction(message, sender) {
  const tabId = message.tabId || (sender && sender.tab ? sender.tab.id : null);
  if (!tabId) return { success: false, error: 'No active tab ID available' };

  try {
    const { subAction, code, chunk } = message;

    if (subAction === 'pasteCode') {
      const results = await safeExecuteMainScript(tabId, (cleanCode) => {
        let injected = false;
        // 1. Ace Editor (Skillrack, Examly, Mercer Mettl, HackerEarth, etc.)
        try {
          if (window.ace) {
            const aceList = Array.from(document.querySelectorAll('.ace_editor'));
            if (aceList.length > 0) {
              const activeAce = aceList.find(el => el.contains(document.activeElement));
              const targets = activeAce ? [activeAce] : aceList;
              targets.forEach(el => {
                try {
                  const ed = el.env?.editor || (window.ace.edit && window.ace.edit(el));
                  if (ed && typeof ed.setValue === 'function') {
                    ed.setValue(cleanCode, 1);
                    ed.clearSelection();
                    injected = true;
                  }
                } catch(e) {}
              });
              if (injected) return true;
            }
          }
        } catch(e) {}

        // 2. CodeMirror 5 & CodeMirror 6
        try {
          if (window.CodeMirror) {
            const cmList = Array.from(document.querySelectorAll('.CodeMirror'));
            if (cmList.length > 0) {
              const activeCm = cmList.find(el => el.contains(document.activeElement));
              const targets = activeCm ? [activeCm] : cmList;
              targets.forEach(el => {
                try {
                  if (el.CodeMirror && typeof el.CodeMirror.setValue === 'function') {
                    el.CodeMirror.setValue(cleanCode);
                    injected = true;
                  }
                } catch(e) {}
              });
              if (injected) return true;
            }
          }
        } catch(e) {}

        try {
          const cm6List = Array.from(document.querySelectorAll('.cm-editor .cm-content'));
          for (const contentEl of cm6List) {
            const view = contentEl.cmView?.view || contentEl.closest('.cm-editor')?.cmView?.view;
            if (view && typeof view.dispatch === 'function' && view.state?.doc) {
              view.dispatch({
                changes: { from: 0, to: view.state.doc.length, insert: cleanCode }
              });
              return true;
            }
          }
        } catch(e) {}

        // 3. Monaco Editor
        try {
          if (window.monaco && window.monaco.editor) {
            const models = window.monaco.editor.getModels();
            if (models && models.length > 0) {
              models[0].setValue(cleanCode);
              return true;
            }
          }
        } catch(e) {}

        // 4. Any active textarea
        try {
          const active = document.activeElement;
          if (active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT')) {
            active.value = cleanCode;
            active.dispatchEvent(new Event('input', { bubbles: true }));
            active.dispatchEvent(new Event('change', { bubbles: true }));
            return true;
          }
        } catch(e) {}

        return injected;
      }, [code]);
      return { success: true, results };
    }

    if (subAction === 'insertChunk') {
      const results = await safeExecuteMainScript(tabId, (textChunk) => {
        let done = false;
        try {
          if (window.ace) {
            const aceList = document.querySelectorAll('.ace_editor');
            aceList.forEach(el => {
              try {
                const ed = el.env?.editor || (window.ace.edit && window.ace.edit(el));
                if (ed && typeof ed.insert === 'function') {
                  ed.insert(textChunk);
                  done = true;
                }
              } catch(e) {}
            });
            if (done) return true;
          }
        } catch(e) {}

        try {
          if (window.CodeMirror) {
            const cmList = document.querySelectorAll('.CodeMirror');
            cmList.forEach(el => {
              try {
                if (el.CodeMirror && typeof el.CodeMirror.replaceSelection === 'function') {
                  el.CodeMirror.replaceSelection(textChunk);
                  done = true;
                }
              } catch(e) {}
            });
            if (done) return true;
          }
        } catch(e) {}

        return done;
      }, [chunk]);
      return { success: true, results };
    }

    if (subAction === 'clearEditor') {
      const results = await safeExecuteMainScript(tabId, () => {
        try {
          if (window.ace) {
            document.querySelectorAll('.ace_editor').forEach(el => {
              try {
                const ed = el.env?.editor || (window.ace.edit && window.ace.edit(el));
                if (ed) {
                  ed.setValue('', 1);
                  ed.setBehavioursEnabled(false);
                  ed.setOption('behavioursEnabled', false);
                  ed.setOption('wrapBehavioursEnabled', false);
                  ed.setOption('enableAutoIndent', false);
                  ed.setOption('enableBasicAutocompletion', false);
                  ed.setOption('enableLiveAutocompletion', false);
                }
              } catch(e) {}
            });
          }
        } catch(e) {}
        try {
          if (window.CodeMirror) {
            document.querySelectorAll('.CodeMirror').forEach(el => {
              try {
                if (el.CodeMirror) {
                  el.CodeMirror.setValue('');
                  el.CodeMirror.setOption('autoCloseBrackets', false);
                }
              } catch(e) {}
            });
          }
        } catch(e) {}
        return true;
      });
      return { success: true, results };
    }

    if (subAction === 'disableAutoPairing') {
      const results = await safeExecuteMainScript(tabId, () => {
        try {
          if (window.ace) {
            document.querySelectorAll('.ace_editor').forEach(el => {
              try {
                const ed = el.env?.editor || (window.ace.edit && window.ace.edit(el));
                if (ed) {
                  ed.setBehavioursEnabled(false);
                  ed.setOption('behavioursEnabled', false);
                  ed.setOption('wrapBehavioursEnabled', false);
                  ed.setOption('enableAutoIndent', false);
                  ed.setOption('enableBasicAutocompletion', false);
                  ed.setOption('enableLiveAutocompletion', false);
                  ed.setOption('enableSnippets', false);
                }
              } catch(e) {}
            });
          }
        } catch(e) {}
        try {
          if (window.CodeMirror) {
            document.querySelectorAll('.CodeMirror').forEach(el => {
              try {
                if (el.CodeMirror) {
                  el.CodeMirror.setOption('autoCloseBrackets', false);
                  el.CodeMirror.setOption('matchBrackets', false);
                }
              } catch(e) {}
            });
          }
        } catch(e) {}
        return true;
      });
      return { success: true, results };
    }

    if (subAction === 'restoreAutoPairing') {
      const results = await safeExecuteMainScript(tabId, () => {
        try {
          if (window.ace) {
            document.querySelectorAll('.ace_editor').forEach(el => {
              try {
                const ed = el.env?.editor || (window.ace.edit && window.ace.edit(el));
                if (ed) {
                  ed.setBehavioursEnabled(true);
                  ed.setOption('behavioursEnabled', true);
                  ed.setOption('enableAutoIndent', true);
                }
              } catch(e) {}
            });
          }
        } catch(e) {}
        return true;
      });
      return { success: true, results };
    }

    return { success: false, error: 'Unknown subAction' };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ─── Settings ─────────────────────────────────────────────────────────────────
async function getSettings() {
  const result = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  const settings = result[STORAGE_KEYS.SETTINGS] || { ...DEFAULT_SETTINGS };
  if (!settings.apiKeys) {
    settings.apiKeys = { ...DEFAULT_SETTINGS.apiKeys };
  }
  return { success: true, settings };
}

async function saveSettings(settings) {
  const current = (await chrome.storage.local.get(STORAGE_KEYS.SETTINGS))[STORAGE_KEYS.SETTINGS] || DEFAULT_SETTINGS;
  const incoming = settings || {};
  const merged = {
    ...DEFAULT_SETTINGS,
    ...current,
    ...incoming,
    apiKeys: {
      ...DEFAULT_SETTINGS.apiKeys,
      ...(current.apiKeys || {}),
      ...(incoming.apiKeys || {})
    }
  };
  await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: merged });
  return { success: true, settings: merged };
}

// ─── Stats ────────────────────────────────────────────────────────────────────
async function getStats() {
  const result = await chrome.storage.local.get(STORAGE_KEYS.STATS);
  return { success: true, stats: result[STORAGE_KEYS.STATS] || DEFAULT_STATS };
}

async function updateStats(updates) {
  const current = (await chrome.storage.local.get(STORAGE_KEYS.STATS))[STORAGE_KEYS.STATS] || DEFAULT_STATS;
  const merged = { ...current, ...updates, lastActivity: new Date().toISOString() };
  await chrome.storage.local.set({ [STORAGE_KEYS.STATS]: merged });
  return { success: true, stats: merged };
}

// ─── Clipboard History ────────────────────────────────────────────────────────
async function getClipboardHistory(filters = {}) {
  const result = await chrome.storage.local.get(STORAGE_KEYS.CLIPBOARD_HISTORY);
  let history = result[STORAGE_KEYS.CLIPBOARD_HISTORY] || [];
  
  // Validate and recover from invalid records
  history = history.filter(item => item && item.id && item.text);

  // Keep pinned clips at the top while preserving order
  history.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));

  if (filters.category && filters.category !== 'all') {
    history = history.filter(item => item.category === filters.category);
  }
  if (filters.search) {
    const q = filters.search.toLowerCase();
    history = history.filter(item => 
      item.text.toLowerCase().includes(q) || 
      (item.label && item.label.toLowerCase().includes(q))
    );
  }
  if (filters.limit) {
    history = history.slice(0, filters.limit);
  }
  
  return { success: true, items: history };
}

async function saveClipboardItem(item) {
  // Security: never save passwords or sensitive data
  if (isSensitiveContent(item.text)) {
    return { success: false, error: 'Sensitive content detected. Not saved for security.' };
  }
  
  const settings = (await getSettings()).settings;
  const result = await chrome.storage.local.get(STORAGE_KEYS.CLIPBOARD_HISTORY);
  let history = result[STORAGE_KEYS.CLIPBOARD_HISTORY] || [];
  
  const newItem = {
    id: generateId(),
    text: item.text,
    label: item.label || '',
    category: item.category || detectCategory(item.text),
    sourceUrl: item.sourceUrl || '',
    sourceTitle: item.sourceTitle || '',
    savedFrom: item.savedFrom || 'manual',
    timestamp: new Date().toISOString(),
    charCount: item.text.length,
    wordCount: item.text.trim().split(/\s+/).filter(Boolean).length
  };
  
  // Deduplicate recent identical text
  const recentDupe = history.slice(0, 5).find(h => h.text === item.text);
  if (recentDupe) {
    return { success: true, item: recentDupe, duplicate: true };
  }
  
  history.unshift(newItem);
  
  // Enforce max items limit
  if (history.length > settings.maxClipboardItems) {
    history = history.slice(0, settings.maxClipboardItems);
  }
  
  await chrome.storage.local.set({ [STORAGE_KEYS.CLIPBOARD_HISTORY]: history });
  
  // Update stats
  const statsResult = await chrome.storage.local.get(STORAGE_KEYS.STATS);
  const stats = statsResult[STORAGE_KEYS.STATS] || DEFAULT_STATS;
  await chrome.storage.local.set({ 
    [STORAGE_KEYS.STATS]: { ...stats, totalSaved: (stats.totalSaved || 0) + 1, lastActivity: new Date().toISOString() }
  });
  
  return { success: true, item: newItem };
}

async function updateClipboardItem(id, updates) {
  const result = await chrome.storage.local.get(STORAGE_KEYS.CLIPBOARD_HISTORY);
  let history = result[STORAGE_KEYS.CLIPBOARD_HISTORY] || [];
  const idx = history.findIndex(item => item.id === id);
  if (idx === -1) return { success: false, error: 'Item not found' };
  history[idx] = { ...history[idx], ...updates, updatedAt: new Date().toISOString() };
  await chrome.storage.local.set({ [STORAGE_KEYS.CLIPBOARD_HISTORY]: history });
  return { success: true, item: history[idx] };
}

async function deleteClipboardItem(id) {
  const result = await chrome.storage.local.get(STORAGE_KEYS.CLIPBOARD_HISTORY);
  let history = result[STORAGE_KEYS.CLIPBOARD_HISTORY] || [];
  history = history.filter(item => item.id !== id);
  await chrome.storage.local.set({ [STORAGE_KEYS.CLIPBOARD_HISTORY]: history });
  return { success: true };
}

async function clearClipboardHistory() {
  await chrome.storage.local.set({ [STORAGE_KEYS.CLIPBOARD_HISTORY]: [] });
  return { success: true };
}

// ─── Scanned Pages ────────────────────────────────────────────────────────────
async function getScannedPages() {
  const result = await chrome.storage.local.get(STORAGE_KEYS.SCANNED_PAGES);
  return { success: true, pages: result[STORAGE_KEYS.SCANNED_PAGES] || [] };
}

async function saveScannedPage(page) {
  const result = await chrome.storage.local.get(STORAGE_KEYS.SCANNED_PAGES);
  let pages = result[STORAGE_KEYS.SCANNED_PAGES] || [];
  
  const newPage = {
    id: generateId(),
    ...page,
    timestamp: new Date().toISOString()
  };
  
  pages.unshift(newPage);
  if (pages.length > 100) pages = pages.slice(0, 100);
  
  await chrome.storage.local.set({ [STORAGE_KEYS.SCANNED_PAGES]: pages });
  
  const statsResult = await chrome.storage.local.get(STORAGE_KEYS.STATS);
  const stats = statsResult[STORAGE_KEYS.STATS] || DEFAULT_STATS;
  await chrome.storage.local.set({
    [STORAGE_KEYS.STATS]: { ...stats, totalScanned: (stats.totalScanned || 0) + 1, lastActivity: new Date().toISOString() }
  });
  
  return { success: true, page: newPage };
}

async function deleteScannedPage(id) {
  const result = await chrome.storage.local.get(STORAGE_KEYS.SCANNED_PAGES);
  let pages = (result[STORAGE_KEYS.SCANNED_PAGES] || []).filter(p => p.id !== id);
  await chrome.storage.local.set({ [STORAGE_KEYS.SCANNED_PAGES]: pages });
  return { success: true };
}

// ─── Extracted Questions ──────────────────────────────────────────────────────
async function getExtractedQuestions(filters = {}) {
  const result = await chrome.storage.local.get(STORAGE_KEYS.EXTRACTED_QUESTIONS);
  let questions = result[STORAGE_KEYS.EXTRACTED_QUESTIONS] || [];
  if (filters.sourceId) {
    questions = questions.filter(q => q.sourceId === filters.sourceId);
  }
  return { success: true, questions };
}

async function saveExtractedQuestions(questions, sourceId) {
  const result = await chrome.storage.local.get(STORAGE_KEYS.EXTRACTED_QUESTIONS);
  let existing = result[STORAGE_KEYS.EXTRACTED_QUESTIONS] || [];
  
  const newQuestions = questions.map(q => ({
    id: generateId(),
    sourceId,
    ...q,
    timestamp: new Date().toISOString()
  }));
  
  existing = [...newQuestions, ...existing];
  if (existing.length > 2000) existing = existing.slice(0, 2000);
  
  await chrome.storage.local.set({ [STORAGE_KEYS.EXTRACTED_QUESTIONS]: existing });
  
  const statsResult = await chrome.storage.local.get(STORAGE_KEYS.STATS);
  const stats = statsResult[STORAGE_KEYS.STATS] || DEFAULT_STATS;
  await chrome.storage.local.set({
    [STORAGE_KEYS.STATS]: { ...stats, questionsExtracted: (stats.questionsExtracted || 0) + questions.length, lastActivity: new Date().toISOString() }
  });
  
  return { success: true, questions: newQuestions };
}

async function deleteExtractedQuestion(id) {
  const result = await chrome.storage.local.get(STORAGE_KEYS.EXTRACTED_QUESTIONS);
  let questions = (result[STORAGE_KEYS.EXTRACTED_QUESTIONS] || []).filter(q => q.id !== id);
  await chrome.storage.local.set({ [STORAGE_KEYS.EXTRACTED_QUESTIONS]: questions });
  return { success: true };
}

// ─── Typing Sessions ──────────────────────────────────────────────────────────
async function getTypingSessions() {
  const result = await chrome.storage.local.get(STORAGE_KEYS.TYPING_SESSIONS);
  return { success: true, sessions: result[STORAGE_KEYS.TYPING_SESSIONS] || [] };
}

async function saveTypingSession(session) {
  const result = await chrome.storage.local.get(STORAGE_KEYS.TYPING_SESSIONS);
  let sessions = result[STORAGE_KEYS.TYPING_SESSIONS] || [];
  const newSession = { id: generateId(), ...session, timestamp: new Date().toISOString() };
  sessions.unshift(newSession);
  if (sessions.length > 50) sessions = sessions.slice(0, 50);
  await chrome.storage.local.set({ [STORAGE_KEYS.TYPING_SESSIONS]: sessions });
  
  const statsResult = await chrome.storage.local.get(STORAGE_KEYS.STATS);
  const stats = statsResult[STORAGE_KEYS.STATS] || DEFAULT_STATS;
  await chrome.storage.local.set({
    [STORAGE_KEYS.STATS]: { ...stats, typingSessions: (stats.typingSessions || 0) + 1, lastActivity: new Date().toISOString() }
  });
  
  return { success: true, session: newSession };
}

// ─── Tab Management ───────────────────────────────────────────────────────────
async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tabs.length) return { success: false, error: 'No active tab' };
  return { success: true, tab: { id: tabs[0].id, url: tabs[0].url, title: tabs[0].title } };
}

async function sendToContentScript(tabId, payload) {
  try {
    const response = await chrome.tabs.sendMessage(tabId, payload);
    return { success: true, response };
  } catch (err) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        files: ['content/content-main.js']
      });
      await new Promise(r => setTimeout(r, 80));
      const response = await chrome.tabs.sendMessage(tabId, payload);
      return { success: true, response };
    } catch (retryErr) {
      return { success: false, error: retryErr.message || err.message };
    }
  }
}

async function ensureContentScript(tabId) {
  if (!tabId) return { success: false, error: 'No tabId provided' };
  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ['content/content-main.js']
    });
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ─── Data Export / Import ─────────────────────────────────────────────────────
async function exportData(types = ['all']) {
  const keys = [];
  if (types.includes('all') || types.includes('clipboard')) keys.push(STORAGE_KEYS.CLIPBOARD_HISTORY);
  if (types.includes('all') || types.includes('pages')) keys.push(STORAGE_KEYS.SCANNED_PAGES);
  if (types.includes('all') || types.includes('questions')) keys.push(STORAGE_KEYS.EXTRACTED_QUESTIONS);
  if (types.includes('all') || types.includes('sessions')) keys.push(STORAGE_KEYS.TYPING_SESSIONS);
  if (types.includes('all') || types.includes('settings')) keys.push(STORAGE_KEYS.SETTINGS);
  
  const data = await chrome.storage.local.get(keys);
  return {
    success: true,
    data: {
      exportedAt: new Date().toISOString(),
      version: '1.0.0',
      ...data
    }
  };
}

async function importData(importedData) {
  const allowed = [
    STORAGE_KEYS.CLIPBOARD_HISTORY,
    STORAGE_KEYS.SCANNED_PAGES,
    STORAGE_KEYS.EXTRACTED_QUESTIONS,
    STORAGE_KEYS.TYPING_SESSIONS,
    STORAGE_KEYS.SETTINGS
  ];
  const toStore = {};
  for (const key of allowed) {
    if (importedData[key] !== undefined) toStore[key] = importedData[key];
  }
  await chrome.storage.local.set(toStore);
  return { success: true };
}

async function clearAllData() {
  await chrome.storage.local.set({
    [STORAGE_KEYS.CLIPBOARD_HISTORY]: [],
    [STORAGE_KEYS.SCANNED_PAGES]: [],
    [STORAGE_KEYS.EXTRACTED_QUESTIONS]: [],
    [STORAGE_KEYS.TYPING_SESSIONS]: [],
    [STORAGE_KEYS.STATS]: DEFAULT_STATS
  });
  return { success: true };
}

async function getStorageUsage() {
  return new Promise(resolve => {
    chrome.storage.local.getBytesInUse(null, (bytes) => {
      resolve({ success: true, bytesUsed: bytes, bytesTotal: 10 * 1024 * 1024 }); // 10MB limit
    });
  });
}

// ─── Helper Functions ─────────────────────────────────────────────────────────
function generateId() {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

function isSensitiveContent(text) {
  if (!text) return false;
  const sensitivePatterns = [
    /password\s*[:=]\s*\S+/i,
    /token\s*[:=]\s*[A-Za-z0-9+/]{20,}/i,
    /api[_-]?key\s*[:=]\s*\S+/i,
    /secret\s*[:=]\s*\S+/i,
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z]{2,}\b.*\b(?:password|passwd|pwd)\b/i
  ];
  return sensitivePatterns.some(p => p.test(text));
}

function detectCategory(text) {
  if (!text) return 'general';
  const trimmed = text.trim();
  
  // Code detection
  if (/^(function|class|const|let|var|def |import |#include|public |private )/.test(trimmed) ||
      /[{}();]/.test(trimmed) && trimmed.split('\n').length > 2) {
    return 'code';
  }
  
  // Question detection
  if (/\?$/.test(trimmed) || /^\d+[\.\)]\s/.test(trimmed)) {
    return 'question';
  }
  
  // Multi-paragraph article
  if (trimmed.split('\n\n').length > 2 && trimmed.length > 500) {
    return 'article';
  }
  
  // Paragraph
  if (trimmed.split('\n').length > 3 || trimmed.length > 200) {
    return 'paragraph';
  }
  
  return 'general';
}

function showNotification(message) {
  // Notifications require additional permission - use console for now
  console.log('[SmartPaste Pro]', message);
}

// ─── AI Integration: Google Gemini Studio Engine ──────────────────────────────
function formatProfessionalOutput(text) {
  if (!text) return '';
  let cleaned = text.trim();

  // If the output is enclosed in a markdown code fence, extract the code cleanly
  const codeBlockMatch = cleaned.match(/^```(?:[a-zA-Z0-9_#+-]+)?\s*([\s\S]*?)```$/);
  if (codeBlockMatch) {
    cleaned = codeBlockMatch[1].trim();
  }

  // Remove markdown bold and italic formatting asterisks: **text** -> text, *text* -> text
  cleaned = cleaned.replace(/\*\*([^*]+)\*\*/g, '$1');
  cleaned = cleaned.replace(/\*([^*\n]+)\*/g, '$1');

  // Remove markdown header hashes: ### Heading -> Heading
  cleaned = cleaned.replace(/^#{1,6}\s+/gm, '');

  return cleaned.trim();
}

async function safeParseJson(response) {
  const rawText = await response.text();
  if (!rawText) return {};
  try {
    return JSON.parse(rawText);
  } catch {
    return { error: { message: rawText.slice(0, 300) } };
  }
}

function isFatalAuthError(status, message = '') {
  if (status === 401 || status === 403) return true;
  if (status === 400) {
    const lower = String(message).toLowerCase();
    return lower.includes('api key') || lower.includes('api_key') || lower.includes('invalid key') || lower.includes('permission');
  }
  return false;
}

function rankEligibleGeminiModels(data) {
  const models = Array.isArray(data?.models) ? data.models : [];
  const eligible = models
    .filter((m) => {
      const name = (m.name || '').replace(/^models\//, '');
      const methods = m.supportedGenerationMethods || [];
      if (!methods.includes('generateContent')) return false;
      if (!name.startsWith('gemini-')) return false;
      return !/(embedding|imagen|veo|tts|audio|dialog|robotics|computer-use|image-generation|image-preview|live|deep-research)/i.test(name);
    })
    .map((m) => m.name.replace(/^models\//, ''));

  // Prefer stable, fast Flash text/code models first, then Pro models
  eligible.sort((a, b) => {
    const score = (n) => {
      let s = 0;
      if (n === 'gemini-2.5-flash') s += 30;
      if (n === 'gemini-2.0-flash') s += 26;
      if (n === 'gemini-2.5-flash-lite') s += 24;
      if (n.includes('flash')) s += 20;
      if (n.includes('lite')) s += 6;
      if (n.includes('2.5')) s += 8;
      if (n.includes('2.0')) s += 6;
      if (n.includes('1.5')) s += 4;
      if (/(exp|preview|latest|-\d{3}$)/i.test(n)) s -= 6;
      return s;
    };
    return score(b) - score(a);
  });
  return eligible;
}

async function discoverGeminiModels(apiKey) {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
    if (!res.ok) return [];
    const data = await safeParseJson(res);
    return rankEligibleGeminiModels(data);
  } catch {
    return [];
  }
}

async function testGeminiKey(overrideKey = '') {
  const settingsResult = await getSettings();
  const key = (overrideKey || settingsResult?.settings?.apiKeys?.gemini || '').trim();
  if (!key) {
    return { success: false, error: 'Enter a Gemini API key first.' };
  }
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
    const data = await safeParseJson(res);
    if (!res.ok) {
      return {
        success: false,
        error: data?.error?.message || `Key check failed (HTTP ${res.status})`
      };
    }
    const eligible = rankEligibleGeminiModels(data);
    return {
      success: true,
      modelCount: eligible.length,
      topModel: eligible[0] || 'gemini-2.5-flash'
    };
  } catch (err) {
    return { success: false, error: err.message || 'Network error while testing Gemini key.' };
  }
}

async function callGeminiModel(model, apiKey, fullPrompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: fullPrompt }] }]
    })
  });
  const data = await safeParseJson(response);
  const text = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('')
    .trim();

  if (response.ok && text) {
    return { ok: true, text };
  }

  const finishReason = data?.candidates?.[0]?.finishReason;
  const apiMessage = data?.error?.message || (finishReason ? `Gemini stopped (${finishReason}).` : `Gemini error: HTTP ${response.status}`);
  return { ok: false, status: response.status, message: apiMessage };
}

function buildGeminiSystemPrompt(settings, options = {}) {
  const language = options.language && options.language !== 'auto'
    ? options.language
    : (settings.aiLanguage && settings.aiLanguage !== 'auto' ? settings.aiLanguage : '');
  const style = options.style || settings.aiStyle || 'code-only';

  const parts = [
    'You are Gemini AI inside SmartPaste Pro, a precision coding assistant and problem solver for an auto-typer.'
  ];

  if (language) {
    parts.push(`Target language/format: ${language}. When writing code, write strictly in ${language}.`);
  }

  if (style === 'code-only') {
    parts.push('When solving code tasks, output ONLY clean, complete, executable code with NO comments, NO markdown fences, and NO conversational filler.');
  } else if (style === 'clean-comments') {
    parts.push('When solving code tasks, output clean executable code with brief, helpful inline comments and no conversational filler.');
  } else if (style === 'concise') {
    parts.push('Give the exact, direct answer or solution concisely with zero fluff or greetings.');
  } else if (style === 'detailed') {
    parts.push('Provide a clear, structured solution with brief explanation and clean final code.');
  }

  parts.push('Never use Markdown formatting asterisks (**bold** or *italic*) or Markdown headings (#).');
  return parts.join(' ');
}

async function handleAICall(provider, prompt, systemPrompt = '', options = {}) {
  const settingsResult = await getSettings();
  const settings = settingsResult.settings || {};
  const apiKeys = settings.apiKeys || {};

  if (!prompt || !prompt.trim()) {
    return { success: false, error: 'Prompt cannot be empty.' };
  }

  const key = (apiKeys.gemini || '').trim();
  if (!key) {
    return {
      success: false,
      error: 'Google Gemini API key missing. Paste your Gemini key in Step 2, Gemini Hub, or Settings.'
    };
  }

  const effectiveSystemPrompt = systemPrompt || buildGeminiSystemPrompt(settings, options);
  const preferredModel = (options.model && options.model !== 'auto')
    ? options.model
    : (settings.geminiModel && settings.geminiModel !== 'auto' ? settings.geminiModel : '');

  const staticCandidates = [...new Set([
    preferredModel,
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-2.0-flash',
    'gemini-2.0-flash-lite',
    'gemini-flash-latest',
    'gemini-1.5-flash',
    'gemini-1.5-flash-latest',
    'gemini-2.5-pro',
    'gemini-1.5-pro'
  ].filter(Boolean))];

  const fullPrompt = `${effectiveSystemPrompt}\n\nTask:\n${prompt}`;
  const tried = new Set();
  let lastError = 'All Gemini model endpoints failed.';
  let sawTransient = false;

  const tryModels = async (models) => {
    for (const model of models) {
      if (tried.has(model)) continue;
      tried.add(model);
      try {
        const attempt = await callGeminiModel(model, key, fullPrompt);
        if (attempt.ok) {
          const reply = formatProfessionalOutput(attempt.text);
          return { success: true, reply, text: reply, provider: 'gemini', model };
        }
        lastError = attempt.message || lastError;
        if (isFatalAuthError(attempt.status, attempt.message)) {
          return { success: false, error: attempt.message };
        }
        if (attempt.status === 503 || attempt.status === 429) {
          sawTransient = true;
        }
      } catch (err) {
        lastError = err.message || lastError;
        sawTransient = true;
      }
    }
    return null;
  };

  const primaryRes = await tryModels(staticCandidates);
  if (primaryRes) return primaryRes;

  // Discover available models dynamically for this API key if static models all failed
  const discovered = await discoverGeminiModels(key);
  if (discovered.length > 0) {
    const discoveredRes = await tryModels(discovered);
    if (discoveredRes) return discoveredRes;
  }

  // One quick retry after short backoff if models hit transient high demand (503/429)
  if (sawTransient) {
    await new Promise((r) => setTimeout(r, 700));
    const retryList = [preferredModel, 'gemini-2.0-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'].filter(Boolean);
    for (const model of [...new Set(retryList)]) {
      try {
        const attempt = await callGeminiModel(model, key, fullPrompt);
        if (attempt.ok) {
          const reply = formatProfessionalOutput(attempt.text);
          return { success: true, reply, text: reply, provider: 'gemini', model };
        }
        lastError = attempt.message || lastError;
      } catch (err) {
        lastError = err.message || lastError;
      }
    }
  }

  return { success: false, error: lastError };
}

async function openAIWeb(provider = 'gemini', text = '') {
  const url = 'https://gemini.google.com/app';
  const tab = await chrome.tabs.create({ url });
  return { success: true, tabId: tab.id };
}
