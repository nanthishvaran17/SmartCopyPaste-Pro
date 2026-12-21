'use strict';

const $ = (id) => document.getElementById(id);

let toastTimer = null;
function showToast(msg, type = 'info') {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.className = `toast toast--${type}`;
  el.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.style.display = 'none';
  }, 2600);
}

function showConfirmDialog({ title = 'Confirm', message = 'Are you sure?', confirmText = 'Confirm', danger = true } = {}) {
  return new Promise((resolve) => {
    const overlay = $('confirmModal');
    const titleEl = $('confirmModalTitle');
    const msgEl = $('confirmModalMessage');
    const acceptBtn = $('acceptConfirmModal');
    const cancelBtn = $('cancelConfirmModal');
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
    overlay.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKey);
    acceptBtn.focus();
  });
}

function sendBG(action, data = {}) {
  return chrome.runtime.sendMessage({ action, ...data });
}

async function loadSettings() {
  try {
    const res = await sendBG('getSettings');
    if (!res || !res.success || !res.settings) return;
    const s = res.settings;

    const theme = s.theme || 'dark';
    $('theme').value = theme;
    document.documentElement.setAttribute('data-theme', theme);

    $('maxItems').value = s.maxClipboardItems || 200;
    $('autoDetect').checked = s.autoDetectQuestions !== false;
    $('showNotifications').checked = s.showNotifications !== false;

    $('typingSpeed').value = s.typingSpeed || 60;
    $('typingMode').value = s.typingMode || 'character';
    $('minDelay').value = s.minDelay || 30;
    $('maxDelay').value = s.maxDelay || 120;
    $('fixedSpeed').checked = s.fixedSpeed === true;
    $('pauseAfterParagraph').checked = s.pauseAfterParagraph !== false;
    $('pauseDuration').value = s.pauseDuration || 500;

    if (s.apiKeys) {
      if ($('keyGemini')) $('keyGemini').value = s.apiKeys.gemini || '';
    }
    if ($('geminiModel')) $('geminiModel').value = s.geminiModel || 'auto';
    if ($('aiLanguage')) $('aiLanguage').value = s.aiLanguage || 'auto';
    if ($('aiStyle')) $('aiStyle').value = s.aiStyle || 'code-only';

    const usageRes = await sendBG('getStorageUsage');
    if (usageRes && usageRes.success) {
      const pct = Math.min(100, (usageRes.bytesUsed / usageRes.bytesTotal) * 100);
      $('storageBar').style.width = `${pct}%`;
      const kb = Math.round(usageRes.bytesUsed / 1024);
      const totalKb = Math.round(usageRes.bytesTotal / 1024);
      $('storageLabel').textContent = `${kb} KB of ${totalKb} KB local quota used (${pct.toFixed(1)}%)`;
    }
  } catch (err) {
    console.error('Failed to load settings:', err);
  }
}

$('theme').addEventListener('change', () => {
  const t = $('theme').value;
  document.documentElement.setAttribute('data-theme', t);
});

$('saveBtn').addEventListener('click', async () => {
  const settings = {
    theme: $('theme').value,
    maxClipboardItems: parseInt($('maxItems').value) || 200,
    autoDetectQuestions: $('autoDetect').checked === true,
    showNotifications: $('showNotifications').checked === true,
    typingSpeed: parseInt($('typingSpeed').value) || 60,
    typingMode: $('typingMode').value,
    minDelay: parseInt($('minDelay').value) || 30,
    maxDelay: parseInt($('maxDelay').value) || 120,
    fixedSpeed: $('fixedSpeed').checked === true,
    pauseAfterParagraph: $('pauseAfterParagraph').checked === true,
    pauseDuration: parseInt($('pauseDuration').value) || 500,
    geminiModel: $('geminiModel')?.value || 'auto',
    aiLanguage: $('aiLanguage')?.value || 'auto',
    aiStyle: $('aiStyle')?.value || 'code-only',
    apiKeys: {
      gemini: $('keyGemini')?.value.trim() || ''
    }
  };

  const res = await sendBG('saveSettings', { settings });
  if (res && res.success) {
    showToast('Configuration saved successfully!', 'success');
  } else {
    showToast('Failed to save settings.', 'error');
  }
});

$('exportPdfBtn')?.addEventListener('click', async () => {
  const res = await sendBG('exportData', { types: ['all'] });
  if (res && res.success && window.SmartPastePDF) {
    const pdfBytes = window.SmartPastePDF.generateReportPDF(res.data);
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smartpaste-pro-report-${Date.now()}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast('PDF report exported with header & footer!', 'success');
  }
});

$('exportBtn').addEventListener('click', async () => {
  const res = await sendBG('exportData', { types: ['all'] });
  if (res && res.success) {
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smartpaste-pro-backup-${Date.now()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Complete backup exported!', 'success');
  }
});

$('importBtn').addEventListener('click', () => $('importFile').click());

$('importFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data.version) throw new Error('Unrecognized backup format.');
    if (await showConfirmDialog({ title: 'Restore Backup', message: 'Import backup data? This will merge with your current storage records.', confirmText: 'Restore', danger: false })) {
      const res = await sendBG('importData', { data });
      if (res && res.success) {
        showToast('Backup restored successfully!', 'success');
        loadSettings();
      }
    }
  } catch (err) {
    showToast(`Restore failed: ${err.message}`, 'error');
  }
  e.target.value = '';
});

$('clearBtn').addEventListener('click', async () => {
  if (await showConfirmDialog({ title: 'Erase All Data', message: 'Erase all saved clipboard, scans, questions, and sessions? (Settings preserved)', confirmText: 'Erase Data' })) {
    await sendBG('clearAllData');
    showToast('All stored records cleared.', 'info');
    loadSettings();
  }
});

$('testGeminiKeyBtn')?.addEventListener('click', async () => {
  const statusEl = $('geminiKeyTestStatus');
  const key = $('keyGemini')?.value.trim() || '';
  if (statusEl) {
    statusEl.style.display = 'block';
    statusEl.style.color = '#94a3b8';
    statusEl.textContent = 'Testing Gemini API key...';
  }
  try {
    const res = await sendBG('testGeminiKey', { apiKey: key });
    if (res && res.success) {
      if (key) {
        await sendBG('saveSettings', { settings: { apiKeys: { gemini: key } } });
      }
      if (statusEl) {
        statusEl.style.color = '#10b981';
        statusEl.textContent = `Key valid & saved! ${res.modelCount} text/code models available (Top: ${res.topModel}).`;
      }
      showToast('Gemini API key verified & saved!', 'success');
    } else {
      if (statusEl) {
        statusEl.style.color = '#ef4444';
        statusEl.textContent = `Invalid or blocked: ${res?.error || 'Check key'}`;
      }
      showToast(res?.error || 'Gemini key test failed', 'error');
    }
  } catch (err) {
    if (statusEl) {
      statusEl.style.color = '#ef4444';
      statusEl.textContent = `Error: ${err.message}`;
    }
  }
});

document.addEventListener('DOMContentLoaded', loadSettings);

