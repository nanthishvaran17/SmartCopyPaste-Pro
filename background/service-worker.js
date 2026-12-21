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

// ─── Live Streaming Port for Sub-Second Gemini Responses ──────────────────────
if (chrome.runtime.onConnect) {
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== 'gemini-stream') return;
    let disconnected = false;
    const activeControllers = new Set();

    port.onDisconnect.addListener(() => {
      disconnected = true;
      for (const ctrl of activeControllers) {
        try { ctrl.abort(); } catch {}
      }
      activeControllers.clear();
    });

    port.onMessage.addListener(async (msg) => {
      if (!msg || msg.action !== 'streamAI') return;
      const safePost = (payload) => {
        if (disconnected) return;
        try { port.postMessage(payload); } catch {}
      };
      try {
        const res = await streamGeminiCall(
          msg.prompt,
          msg.systemPrompt || '',
          {
            model: msg.model,
            language: msg.language,
            style: msg.style,
            task: msg.task,
            skipCache: !!msg.skipCache
          },
          (partialText, model) => {
            safePost({ type: 'chunk', text: partialText, model });
          },
          activeControllers
        );
        safePost({ type: 'done', ...res });
      } catch (err) {
        safePost({ type: 'done', success: false, error: err.message || 'Streaming failed.' });
      }
    });
  });
}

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
          task: message.task,
          skipCache: !!message.skipCache
        }
      );
      if (res && res.reply && !res.text) res.text = res.reply;
      return res;
    }
    case 'testGeminiKey':
      return testGeminiKey(message.apiKey);
    case 'warmupAI':
      return warmupAI();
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
            if (typeof window.monaco.editor.getEditors === 'function') {
              const editors = window.monaco.editor.getEditors();
              const activeEd = editors.find(ed => ed.hasTextFocus && ed.hasTextFocus()) || editors[0];
              if (activeEd && typeof activeEd.getModel === 'function' && activeEd.getModel()) {
                activeEd.getModel().setValue(cleanCode);
                return true;
              }
            }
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
        try {
          if (window.monaco && window.monaco.editor) {
            if (typeof window.monaco.editor.getEditors === 'function') {
              window.monaco.editor.getEditors().forEach(ed => {
                try {
                  if (ed.getModel && ed.getModel()) ed.getModel().setValue('');
                  ed.updateOptions({
                    autoIndent: 'none',
                    autoClosingBrackets: 'never',
                    autoClosingQuotes: 'never',
                    autoSurround: 'never',
                    formatOnType: false
                  });
                } catch(e) {}
              });
            }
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
        try {
          if (window.monaco && window.monaco.editor && typeof window.monaco.editor.getEditors === 'function') {
            window.__sppPrevMonacoOpts = [];
            window.monaco.editor.getEditors().forEach((ed, idx) => {
              try {
                const raw = ed.getRawOptions ? ed.getRawOptions() : {};
                window.__sppPrevMonacoOpts[idx] = {
                  autoIndent: raw.autoIndent !== undefined ? raw.autoIndent : 'full',
                  autoClosingBrackets: raw.autoClosingBrackets !== undefined ? raw.autoClosingBrackets : 'languageDefined',
                  autoClosingQuotes: raw.autoClosingQuotes !== undefined ? raw.autoClosingQuotes : 'languageDefined',
                  autoSurround: raw.autoSurround !== undefined ? raw.autoSurround : 'languageDefined',
                  formatOnType: raw.formatOnType !== undefined ? raw.formatOnType : false
                };
                ed.updateOptions({
                  autoIndent: 'none',
                  autoClosingBrackets: 'never',
                  autoClosingQuotes: 'never',
                  autoSurround: 'never',
                  formatOnType: false
                });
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
        try {
          if (window.monaco && window.monaco.editor && typeof window.monaco.editor.getEditors === 'function') {
            const prevList = window.__sppPrevMonacoOpts || [];
            window.monaco.editor.getEditors().forEach((ed, idx) => {
              try {
                ed.updateOptions(prevList[idx] || {
                  autoIndent: 'full',
                  autoClosingBrackets: 'languageDefined',
                  autoClosingQuotes: 'languageDefined',
                  autoSurround: 'languageDefined'
                });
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

// ─── Settings (In-Memory Cached for 0ms AI Lookup) ───────────────────────────
let cachedSettings = null;

if (chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[STORAGE_KEYS.SETTINGS]) {
      cachedSettings = null;
    }
  });
}

async function getSettings() {
  if (cachedSettings) {
    return { success: true, settings: cachedSettings };
  }
  const result = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  const settings = result[STORAGE_KEYS.SETTINGS] || { ...DEFAULT_SETTINGS };
  if (!settings.apiKeys) {
    settings.apiKeys = { ...DEFAULT_SETTINGS.apiKeys };
  }
  cachedSettings = settings;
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
  cachedSettings = merged;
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
      version: '2.0.0',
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
function formatProfessionalOutput(text, style = '') {
  if (!text) return '';
  let cleaned = text.trim();

  // Extract fenced code block cleanly (even if preceded by brief prose or still mid-stream)
  const completeFenceRe = /```[a-zA-Z0-9_#+-]*[ \t]*\r?\n([\s\S]*?)\r?\n?```/g;
  const fenceMatches = [...cleaned.matchAll(completeFenceRe)];
  if (fenceMatches.length > 0 && (style === 'code-only' || style === 'stealth' || cleaned.startsWith('```'))) {
    cleaned = fenceMatches.map((m) => m[1].trim()).join('\n\n');
  } else if (/```[a-zA-Z0-9_#+-]*[ \t]*(?:\r?\n|$)/.test(cleaned)) {
    const openIdx = cleaned.search(/```[a-zA-Z0-9_#+-]*[ \t]*(?:\r?\n|$)/);
    if (openIdx === 0 || style === 'code-only' || style === 'stealth') {
      cleaned = cleaned
        .slice(openIdx)
        .replace(/^```[a-zA-Z0-9_#+-]*[ \t]*\r?\n?/, '')
        .replace(/\r?\n?```\s*$/, '');
    }
  }

  // Never strip '*' or '#' inside code answers (breaks multiplication, pointers, #include, # comments)
  const looksLikeCode =
    style === 'code-only' ||
    style === 'stealth' ||
    /^(import\s|package\s|#include|using\s+namespace|public\s+class|class\s+\w+|def\s+\w+|function\s+\w+|const\s+\w+|let\s+\w+|var\s+\w+)/m.test(cleaned) ||
    /[;{}]\s*$/m.test(cleaned);

  if (!looksLikeCode) {
    cleaned = cleaned.replace(/\*\*([^*\n]+)\*\*/g, '$1');
    cleaned = cleaned.replace(/\*([^*\n]+)\*/g, '$1');
    cleaned = cleaned.replace(/^#{1,6}\s+/gm, '');
  }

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

const aiResponseCache = new Map();

function getCachedAI(cacheKey) {
  if (!aiResponseCache.has(cacheKey)) return null;
  const entry = aiResponseCache.get(cacheKey);
  // Refresh LRU order
  aiResponseCache.delete(cacheKey);
  aiResponseCache.set(cacheKey, entry);
  return entry;
}

function setCachedAI(cacheKey, value) {
  if (aiResponseCache.size >= 30) {
    const oldest = aiResponseCache.keys().next().value;
    if (oldest !== undefined) aiResponseCache.delete(oldest);
  }
  aiResponseCache.set(cacheKey, value);
}

let lastWarmupAt = 0;

async function warmupAI() {
  const now = Date.now();
  if (now - lastWarmupAt < 90000) return { success: true, skipped: true };
  lastWarmupAt = now;
  try {
    const res = await getSettings();
    const key = (res?.settings?.apiKeys?.gemini || '').trim();
    if (!key) return { success: true, noKey: true };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash?key=${encodeURIComponent(key)}`, {
      method: 'GET',
      signal: ctrl.signal
    }).catch(() => {});
    clearTimeout(timer);
  } catch {}
  return { success: true };
}

function isComplexCodingPrompt(prompt) {
  const p = String(prompt || '');
  if (p.length >= 80) return true;
  return /\b(leetcode|hackerrank|codeforces|codechef|gfg|geeksforgeeks|substring|subarray|palindrome|sliding window|two sum|binary search|two pointers|constraints|input format|output format|sample input|time complexity|space complexity|dynamic programming|binary tree|linked list|graph|dijkstra|bfs|dfs|recursion|backtracking|trie|heap|segment tree|sql|select|join|group by|exception|stacktrace|traceback|class solution|output of|what is the|what will|which of the following|find the|calculate|evaluate|probability|permutation|combination|complexity|true or false)\b/i.test(p) ||
    /(^|\n|\s)([A-D]|\([A-D]\))[\.\)]\s/m.test(p) ||
    /[;{}]|\b(def |int |public |SELECT |FROM )\b/.test(p);
}

function buildGeminiRequestBody(model, effectiveSystemPrompt, prompt, allowThinkingConfig = true) {
  const is25 = /^gemini-2\.5/i.test(model);
  const isLite = /lite/i.test(model);
  const isPro = /pro/i.test(model);
  const generationConfig = {
    temperature: 0.0,
    topP: 0.8,
    maxOutputTokens: 8192
  };
  if (allowThinkingConfig && is25) {
    if (isPro) {
      generationConfig.thinkingConfig = { thinkingBudget: 2048 };
    } else if (isLite) {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    } else {
      // 2.5 Flash: always allocate verification reasoning (512 on coding/MCQ/aptitude, 256 on short prompts) for 100% accuracy
      generationConfig.thinkingConfig = { thinkingBudget: isComplexCodingPrompt(prompt) ? 512 : 256 };
    }
  }
  return {
    systemInstruction: { parts: [{ text: effectiveSystemPrompt }] },
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig
  };
}

function isThinkingConfigError(status, message = '') {
  if (status !== 400) return false;
  const lower = String(message).toLowerCase();
  return lower.includes('thinking') || lower.includes('budget') || lower.includes('systeminstruction');
}

async function fetchWithTimeout(url, options, timeoutMs = 12000, externalControllers = null) {
  const controller = new AbortController();
  if (externalControllers) externalControllers.add(controller);
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener('abort', () => controller.abort(), { once: true });
  }
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    if (externalControllers) externalControllers.delete(controller);
  }
}

async function callGeminiModel(model, apiKey, effectiveSystemPrompt, prompt, allowThinking = true, externalControllers = null, signal = null) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const body = buildGeminiRequestBody(model, effectiveSystemPrompt, prompt, allowThinking);
  const response = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal
    },
    12000,
    externalControllers
  );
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
  if (allowThinking && isThinkingConfigError(response.status, apiMessage)) {
    return callGeminiModel(model, apiKey, effectiveSystemPrompt, prompt, false, externalControllers);
  }
  return { ok: false, status: response.status, message: apiMessage };
}

async function callGeminiStreamModel(model, apiKey, effectiveSystemPrompt, prompt, onChunk, allowThinking = true, externalControllers = null, signal = null) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
  const body = buildGeminiRequestBody(model, effectiveSystemPrompt, prompt, allowThinking);
  const controller = new AbortController();
  if (externalControllers) externalControllers.add(controller);
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', () => controller.abort(), { once: true });
  }
  const timer = setTimeout(() => controller.abort(), 20000);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal
    });

    if (!response.ok) {
      const errData = await safeParseJson(response);
      const apiMessage = errData?.error?.message || `Gemini error: HTTP ${response.status}`;
      if (allowThinking && isThinkingConfigError(response.status, apiMessage)) {
        clearTimeout(timer);
        if (externalControllers) externalControllers.delete(controller);
        return callGeminiStreamModel(model, apiKey, effectiveSystemPrompt, prompt, onChunk, false, externalControllers, signal);
      }
      return { ok: false, status: response.status, message: apiMessage };
    }

    if (!response.body || typeof response.body.getReader !== 'function') {
      // Environment without ReadableStream: fallback to standard generateContent
      return callGeminiModel(model, apiKey, effectiveSystemPrompt, prompt, allowThinking, externalControllers);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';
    let finishReason = '';
    let notifiedFirst = false;

    const consumeSseLines = (lines) => {
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(jsonStr);
          const candidate = parsed?.candidates?.[0];
          if (candidate?.finishReason) finishReason = candidate.finishReason;
          const delta = candidate?.content?.parts
            ?.map((p) => p.text || '')
            .join('') || '';
          if (delta) {
            fullText += delta;
            if (onChunk) {
              notifiedFirst = true;
              onChunk(formatProfessionalOutput(fullText, 'stealth'), model);
            }
          }
        } catch {}
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      consumeSseLines(lines);
    }

    // Flush any remaining bytes/final SSE event left without a trailing newline
    buffer += decoder.decode();
    if (buffer.trim()) {
      consumeSseLines(buffer.split(/\r?\n/));
    }

    const trimmed = fullText.trim();
    if (trimmed) {
      const truncatedImportOnly =
        trimmed.length < 32 &&
        /^(import\s|package\s|#include|using\s)/i.test(trimmed) &&
        finishReason !== 'STOP';
      if (truncatedImportOnly) {
        return { ok: false, transient: true, error: 'Stream interrupted early' };
      }
      return { ok: true, text: trimmed, streamed: notifiedFirst };
    }
    return { ok: false, status: 500, message: 'Empty stream response from Gemini.' };
  } finally {
    clearTimeout(timer);
    if (externalControllers) externalControllers.delete(controller);
  }
}

function buildGeminiSystemPrompt(settings, options = {}) {
  const language = options.language && options.language !== 'auto'
    ? options.language
    : (settings.aiLanguage && settings.aiLanguage !== 'auto' ? settings.aiLanguage : '');
  const style = options.style || settings.aiStyle || 'code-only';

  const parts = [
    'You are an elite Grandmaster competitive programmer, principal engineer, and 100%-precision exam solver inside SmartPaste Pro. ' +
    'Before writing your final answer, silently dry-run and verify every step for 100% accuracy with zero mistakes: ' +
    '(1) For coding problems: choose the asymptotically optimal Beats-99%+ algorithm and lowest memory, prefer primitive arrays (int[128], int[256], int[26], int[]) over slow boxed collections (HashMap<Character, Integer>, HashSet<Character>, Integer[]) on bounded inputs, check empty/single/duplicate/negative/overflow (long/BigInteger) edge cases, match the exact platform class/signature (e.g., class Solution for LeetCode or Main with BufferedReader for stdin/stdout), and include all required imports without syntax errors. ' +
    '(2) For MCQs, code-output tracing, SQL, math, and aptitude: trace every loop/operator/NULL/edge-case carefully, verify units and indexing, evaluate every option, and never guess. ' +
    'Never invent dummy placeholders or unverified claims when a real question is asked.'
  ];

  if (language) {
    parts.push(`Write strictly in ${language}.`);
  }

  if (style === 'stealth') {
    parts.push('If this is a coding problem, output ONLY complete, runnable code with no comments, no markdown fences, and no prose. If it is an MCQ, math, or short question, give only the exact final answer concisely.');
  } else if (style === 'code-only') {
    parts.push('Output ONLY complete, runnable code with no comments, no markdown fences, and no prose.');
  } else if (style === 'clean-comments') {
    parts.push('Output clean runnable code with brief inline comments and no prose.');
  } else if (style === 'concise') {
    parts.push('Give the exact, direct answer concisely with zero greetings or filler.');
  } else if (style === 'detailed') {
    parts.push('Provide a clear, accurate solution with brief explanation and final code.');
  }

  parts.push('Never use markdown asterisks (** or *) or # headings.');
  return parts.join(' ');
}

function getGeminiCandidateList(settings, options = {}) {
  const preferredModel = (options.model && options.model !== 'auto')
    ? options.model
    : (settings.geminiModel && settings.geminiModel !== 'auto' ? settings.geminiModel : '');

  return [...new Set([
    preferredModel,
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-2.0-flash',
    'gemini-2.0-flash-lite',
    'gemini-flash-latest',
    'gemini-1.5-flash',
    'gemini-1.5-flash-latest',
    'gemini-2.5-pro'
  ].filter(Boolean))];
}

async function runFastGeminiPipeline(prompt, systemPrompt = '', options = {}, onChunk = null, externalControllers = null) {
  const startedAt = Date.now();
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
  const effectiveLang = options.language || settings.aiLanguage || 'auto';
  const effectiveStyle = options.style || settings.aiStyle || 'code-only';
  const effectiveModelPref = options.model || settings.geminiModel || 'auto';
  const cacheKey = `${effectiveModelPref}|${effectiveLang}|${effectiveStyle}|${effectiveSystemPrompt}|${prompt.trim()}`;

  const cached = !options.skipCache ? getCachedAI(cacheKey) : null;
  if (cached) {
    if (onChunk) onChunk(cached.reply, cached.model);
    return { ...cached, cached: true, elapsedMs: Date.now() - startedAt };
  }

  const staticCandidates = getGeminiCandidateList(settings, options);
  const tried = new Set();
  let lastError = 'All Gemini model endpoints failed.';
  let sawTransient = false;

  const invokeModel = (model, signal = null, chunkCb = null) => {
    tried.add(model);
    if (chunkCb) {
      return callGeminiStreamModel(model, key, effectiveSystemPrompt, prompt, chunkCb, true, externalControllers, signal);
    }
    return callGeminiModel(model, key, effectiveSystemPrompt, prompt, true, externalControllers, signal);
  };

  // Hedged Fast-Race on top 2 models when in Auto mode (give 2.5-Flash 1.2s–2.2s to verify and stream high-accuracy answer before Flash-Lite backup fires)
  const hedgeDelayMs = isComplexCodingPrompt(prompt) ? 2200 : 1200;
  if (effectiveModelPref === 'auto' && staticCandidates.length >= 2) {
    const firstModel = staticCandidates[0];
    const secondModel = staticCandidates[1];
    const winner = await new Promise((resolve) => {
      let settled = false;
      let pending = 2;
      let hedgeTimer = null;
      const ctrl1 = new AbortController();
      const ctrl2 = new AbortController();
      let secondStarted = false;
      let claimedStreamModel = null;

      const finishIfDone = () => {
        if (!settled && pending <= 0) {
          resolve(null);
        }
      };

      const launch = (model, ownCtrl, otherCtrl) => {
        const chunkRelay = onChunk
          ? (partial, m) => {
              if (settled) return;
              if (!claimedStreamModel) {
                claimedStreamModel = m;
                if (hedgeTimer) { clearTimeout(hedgeTimer); hedgeTimer = null; }
                try { otherCtrl.abort(); } catch {}
              }
              if (claimedStreamModel === m) {
                onChunk(partial, m);
              }
            }
          : null;

        invokeModel(model, ownCtrl.signal, chunkRelay)
          .then((attempt) => {
            if (settled) return;
            if (attempt && attempt.ok) {
              settled = true;
              if (hedgeTimer) { clearTimeout(hedgeTimer); hedgeTimer = null; }
              try { otherCtrl.abort(); } catch {}
              const reply = formatProfessionalOutput(attempt.text, effectiveStyle);
              resolve({ success: true, reply, text: reply, provider: 'gemini', model });
              return;
            }
            if (attempt) {
              lastError = attempt.message || lastError;
              if (isFatalAuthError(attempt.status, attempt.message)) {
                settled = true;
                if (hedgeTimer) { clearTimeout(hedgeTimer); hedgeTimer = null; }
                try { otherCtrl.abort(); } catch {}
                resolve({ success: false, error: attempt.message });
                return;
              }
              if (attempt.status === 503 || attempt.status === 429) {
                sawTransient = true;
              }
            }
            // Start backup immediately if primary failed before hedge timer fired
            if (model === firstModel && !secondStarted) {
              secondStarted = true;
              if (hedgeTimer) { clearTimeout(hedgeTimer); hedgeTimer = null; }
              launch(secondModel, ctrl2, ctrl1);
            }
          })
          .catch((err) => {
            if (err && err.name !== 'AbortError') {
              lastError = err.message || lastError;
              sawTransient = true;
            }
            if (model === firstModel && !secondStarted && !settled) {
              secondStarted = true;
              if (hedgeTimer) { clearTimeout(hedgeTimer); hedgeTimer = null; }
              launch(secondModel, ctrl2, ctrl1);
            }
          })
          .finally(() => {
            pending--;
            finishIfDone();
          });
      };

      launch(firstModel, ctrl1, ctrl2);
      hedgeTimer = setTimeout(() => {
        if (!settled && !secondStarted && !claimedStreamModel) {
          secondStarted = true;
          launch(secondModel, ctrl2, ctrl1);
        }
      }, hedgeDelayMs);
    });

    if (winner) {
      if (winner.success) {
        winner.elapsedMs = Date.now() - startedAt;
        setCachedAI(cacheKey, { success: true, reply: winner.reply, text: winner.reply, provider: 'gemini', model: winner.model });
      }
      return winner;
    }
  }

  const tryModels = async (models) => {
    for (const model of models) {
      if (tried.has(model)) continue;
      try {
        const attempt = await invokeModel(model, null, onChunk);
        if (attempt.ok) {
          const reply = formatProfessionalOutput(attempt.text, effectiveStyle);
          const result = { success: true, reply, text: reply, provider: 'gemini', model, elapsedMs: Date.now() - startedAt };
          setCachedAI(cacheKey, { success: true, reply, text: reply, provider: 'gemini', model });
          return result;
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

  // Quick retry after brief backoff if models hit transient high demand (503/429)
  if (sawTransient) {
    await new Promise((r) => setTimeout(r, 400));
    const retryList = ['gemini-2.0-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'];
    for (const model of retryList) {
      try {
        const attempt = await callGeminiModel(model, key, effectiveSystemPrompt, prompt, true, externalControllers);
        if (attempt.ok) {
          const reply = formatProfessionalOutput(attempt.text, effectiveStyle);
          const result = { success: true, reply, text: reply, provider: 'gemini', model, elapsedMs: Date.now() - startedAt };
          setCachedAI(cacheKey, { success: true, reply, text: reply, provider: 'gemini', model });
          if (onChunk) onChunk(reply, model);
          return result;
        }
        lastError = attempt.message || lastError;
      } catch (err) {
        lastError = err.message || lastError;
      }
    }
  }

  return { success: false, error: lastError };
}

async function handleAICall(provider, prompt, systemPrompt = '', options = {}) {
  return runFastGeminiPipeline(prompt, systemPrompt, options, null, null);
}

async function streamGeminiCall(prompt, systemPrompt = '', options = {}, onChunk = null, externalControllers = null) {
  return runFastGeminiPipeline(prompt, systemPrompt, options, onChunk, externalControllers);
}

async function openAIWeb(provider = 'gemini', text = '') {
  const url = 'https://gemini.google.com/app';
  const tab = await chrome.tabs.create({ url });
  return { success: true, tabId: tab.id };
}
