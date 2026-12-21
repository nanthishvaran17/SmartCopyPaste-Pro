'use strict';

(() => {
  const USERS_KEY = 'authflow_users_v1';
  const SESSION_KEY = 'authflow_session_v1';
  const THEME_KEY = 'authflow_theme_v1';

  const $ = (id) => document.getElementById(id);
  const $$ = (sel) => document.querySelectorAll(sel);

  let toastTimer = null;
  function showToast(msg, type = 'info') {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = `toast toast--${type}`;
    el.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.display = 'none'; }, 2800);
  }

  // ─── Theme ──────────────────────────────────────────────────────────────────
  function applyTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem(THEME_KEY, next);
    const moon = document.querySelector('.icon-moon');
    const sun = document.querySelector('.icon-sun');
    if (moon && sun) {
      moon.style.display = next === 'dark' ? 'none' : '';
      sun.style.display = next === 'dark' ? '' : 'none';
    }
  }

  function initTheme() {
    applyTheme(localStorage.getItem(THEME_KEY) || 'light');
    $('themeToggleBtn')?.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme') || 'light';
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    });
  }

  // ─── Crypto & Storage Helpers ───────────────────────────────────────────────
  async function hashPassword(password, salt) {
    const data = new TextEncoder().encode(`${salt}:${password}`);
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 2166136261;
    for (let i = 0; i < data.length; i++) {
      h ^= data[i];
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  function generateSalt() {
    const arr = new Uint8Array(12);
    crypto.getRandomValues(arr);
    return Array.from(arr).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function loadUsers() {
    try {
      const raw = localStorage.getItem(USERS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }

  async function seedDemoUserIfNeeded() {
    const users = loadUsers();
    if (users.some((u) => u.email === 'demo@authflow.app')) return;
    const salt = generateSalt();
    const passwordHash = await hashPassword('Demo@1234', salt);
    users.push({
      id: 'demo-user-1',
      name: 'Demo User',
      email: 'demo@authflow.app',
      salt,
      passwordHash,
      createdAt: new Date().toISOString(),
      lastLoginAt: null
    });
    saveUsers(users);
  }

  function getActiveSession() {
    try {
      const localRaw = localStorage.getItem(SESSION_KEY);
      if (localRaw) return { ...JSON.parse(localRaw), persistent: true };
      const sessRaw = sessionStorage.getItem(SESSION_KEY);
      if (sessRaw) return { ...JSON.parse(sessRaw), persistent: false };
    } catch {}
    return null;
  }

  function setSession(userId, persistent) {
    const payload = JSON.stringify({ userId, loggedInAt: new Date().toISOString() });
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    if (persistent) {
      localStorage.setItem(SESSION_KEY, payload);
    } else {
      sessionStorage.setItem(SESSION_KEY, payload);
    }
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  }

  // ─── Validation & UI Helpers ────────────────────────────────────────────────
  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  }

  function evaluatePasswordStrength(pw) {
    if (!pw) return { score: 0, label: 'Enter password' };
    let score = 0;
    if (pw.length >= 8) score++;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
    if (/\d/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    if (pw.length < 6) score = Math.min(score, 1);
    const labels = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'];
    return { score: Math.max(1, score), label: labels[Math.max(1, score)] };
  }

  function setFieldError(inputId, errorId, message) {
    const inp = $(inputId);
    const err = $(errorId);
    if (inp) inp.classList.toggle('input--invalid', Boolean(message));
    if (err) err.textContent = message || '';
  }

  function setBanner(bannerId, message, isOk = false) {
    const el = $(bannerId);
    if (!el) return;
    if (!message) {
      el.style.display = 'none';
      el.textContent = '';
      return;
    }
    el.textContent = message;
    el.className = isOk ? 'form-banner form-banner--ok' : 'form-banner';
    el.style.display = 'block';
  }

  function switchAuthView(view) {
    const tabs = $('authTabs');
    if (tabs) tabs.style.display = view === 'forgot' ? 'none' : 'grid';
    $$('.auth-tab').forEach((t) => t.classList.toggle('active', t.dataset.view === view));
    $$('.auth-view').forEach((v) => v.classList.toggle('active', v.id === `view-${view}`));
    setBanner('signinBanner', '');
    setBanner('signupBanner', '');
    setBanner('forgotBanner', '');
  }

  function formatReadableDate(iso) {
    if (!iso) return 'Just now';
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function renderDashboard(user, persistent) {
    $('authStage').style.display = 'none';
    $('dashboardStage').style.display = 'flex';
    const initials = (user.name || 'U')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('');
    $('dashAvatar').textContent = initials || 'U';
    $('dashName').textContent = user.name;
    $('dashEmail').textContent = user.email;
    $('dashSessionType').textContent = persistent ? 'Active · Persistent' : 'Active · Session only';
    $('dashCreatedAt').textContent = formatReadableDate(user.createdAt);
    $('dashLastLogin').textContent = formatReadableDate(user.lastLoginAt);
    $('dashEditName').value = user.name;
  }

  function showAuthScreen(view = 'signin') {
    $('dashboardStage').style.display = 'none';
    $('authStage').style.display = 'flex';
    switchAuthView(view);
  }

  // ─── Show/Hide Password Toggles ─────────────────────────────────────────────
  $$('[data-toggle-pw]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = $(btn.dataset.togglePw);
      if (!target) return;
      const show = target.type === 'password';
      target.type = show ? 'text' : 'password';
      const openIcon = btn.querySelector('.eye-open');
      const closedIcon = btn.querySelector('.eye-closed');
      if (openIcon && closedIcon) {
        openIcon.style.display = show ? 'none' : '';
        closedIcon.style.display = show ? '' : 'none';
      }
      btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });
  });

  // ─── Navigation & Demo Fill ─────────────────────────────────────────────────
  $$('.auth-tab').forEach((tab) => {
    tab.addEventListener('click', () => switchAuthView(tab.dataset.view));
  });

  let forgotVerifiedEmail = '';
  $('goForgotBtn')?.addEventListener('click', () => {
    forgotVerifiedEmail = '';
    $('forgotEmail').value = $('signinEmail').value.trim();
    $('forgotEmail').disabled = false;
    $('forgotResetFields').style.display = 'none';
    $('forgotSubtitle').textContent = 'Enter your registered email to reset your password.';
    $('forgotSubmitBtn').textContent = 'Verify Email';
    setFieldError('forgotEmail', 'forgotEmailError', '');
    switchAuthView('forgot');
  });

  $('backToSigninBtn')?.addEventListener('click', () => switchAuthView('signin'));

  $('fillDemoBtn')?.addEventListener('click', () => {
    $('signinEmail').value = 'demo@authflow.app';
    $('signinPassword').value = 'Demo@1234';
    setFieldError('signinEmail', 'signinEmailError', '');
    setFieldError('signinPassword', 'signinPasswordError', '');
    setBanner('signinBanner', '');
    showToast('Demo credentials filled. Click Sign In.', 'info');
  });

  // Live password strength indicator
  $('signupPassword')?.addEventListener('input', (e) => {
    const { score, label } = evaluatePasswordStrength(e.target.value);
    const meter = $('strengthMeter');
    const textEl = $('strengthText');
    if (meter) meter.setAttribute('data-score', String(score));
    if (textEl) textEl.textContent = label;
  });

  // ─── Sign In Submit ─────────────────────────────────────────────────────────
  $('signinForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('signinEmail').value.trim().toLowerCase();
    const password = $('signinPassword').value;
    const remember = $('rememberMeCheck').checked;

    let valid = true;
    if (!isValidEmail(email)) {
      setFieldError('signinEmail', 'signinEmailError', 'Enter a valid email address.');
      valid = false;
    } else {
      setFieldError('signinEmail', 'signinEmailError', '');
    }

    if (!password) {
      setFieldError('signinPassword', 'signinPasswordError', 'Password is required.');
      valid = false;
    } else {
      setFieldError('signinPassword', 'signinPasswordError', '');
    }
    if (!valid) return;

    const users = loadUsers();
    const userIdx = users.findIndex((u) => u.email === email);
    if (userIdx === -1) {
      setBanner('signinBanner', 'Invalid email or password.');
      return;
    }

    const user = users[userIdx];
    const hash = await hashPassword(password, user.salt);
    if (hash !== user.passwordHash) {
      setBanner('signinBanner', 'Invalid email or password.');
      return;
    }

    user.lastLoginAt = new Date().toISOString();
    users[userIdx] = user;
    saveUsers(users);
    setSession(user.id, remember);
    setBanner('signinBanner', '');
    $('signinPassword').value = '';
    renderDashboard(user, remember);
    showToast(`Welcome back, ${user.name}!`, 'success');
  });

  // ─── Sign Up Submit ─────────────────────────────────────────────────────────
  $('signupForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('signupName').value.trim();
    const email = $('signupEmail').value.trim().toLowerCase();
    const password = $('signupPassword').value;
    const confirm = $('signupConfirm').value;

    let valid = true;
    if (name.length < 2) {
      setFieldError('signupName', 'signupNameError', 'Enter at least 2 characters.');
      valid = false;
    } else {
      setFieldError('signupName', 'signupNameError', '');
    }

    if (!isValidEmail(email)) {
      setFieldError('signupEmail', 'signupEmailError', 'Enter a valid email address.');
      valid = false;
    } else {
      setFieldError('signupEmail', 'signupEmailError', '');
    }

    if (password.length < 8) {
      setFieldError('signupPassword', 'signupPasswordError', 'Password must be at least 8 characters.');
      valid = false;
    } else {
      setFieldError('signupPassword', 'signupPasswordError', '');
    }

    if (confirm !== password || !confirm) {
      setFieldError('signupConfirm', 'signupConfirmError', 'Passwords do not match.');
      valid = false;
    } else {
      setFieldError('signupConfirm', 'signupConfirmError', '');
    }
    if (!valid) return;

    const users = loadUsers();
    if (users.some((u) => u.email === email)) {
      setBanner('signupBanner', 'An account with this email already exists.');
      return;
    }

    const salt = generateSalt();
    const passwordHash = await hashPassword(password, salt);
    const newUser = {
      id: `user-${Date.now()}`,
      name,
      email,
      salt,
      passwordHash,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString()
    };

    users.push(newUser);
    saveUsers(users);
    setSession(newUser.id, true);
    $('signupForm').reset();
    $('strengthMeter')?.setAttribute('data-score', '0');
    if ($('strengthText')) $('strengthText').textContent = 'Enter password';
    renderDashboard(newUser, true);
    showToast('Account created and signed in!', 'success');
  });

  // ─── Forgot Password Submit ─────────────────────────────────────────────────
  $('forgotForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const users = loadUsers();

    if (!forgotVerifiedEmail) {
      const email = $('forgotEmail').value.trim().toLowerCase();
      if (!isValidEmail(email)) {
        setFieldError('forgotEmail', 'forgotEmailError', 'Enter a valid email address.');
        return;
      }
      setFieldError('forgotEmail', 'forgotEmailError', '');
      const exists = users.some((u) => u.email === email);
      if (!exists) {
        setBanner('forgotBanner', 'No account found with that email.');
        return;
      }
      forgotVerifiedEmail = email;
      $('forgotEmail').disabled = true;
      $('forgotResetFields').style.display = 'block';
      $('forgotSubtitle').textContent = 'Choose a new password for your account.';
      $('forgotSubmitBtn').textContent = 'Save New Password';
      setBanner('forgotBanner', 'Email verified. Enter your new password below.', true);
      $('forgotNewPassword').focus();
      return;
    }

    const newPw = $('forgotNewPassword').value;
    const confirmPw = $('forgotConfirmPassword').value;
    let valid = true;
    if (newPw.length < 8) {
      setFieldError('forgotNewPassword', 'forgotNewPasswordError', 'Minimum 8 characters required.');
      valid = false;
    } else {
      setFieldError('forgotNewPassword', 'forgotNewPasswordError', '');
    }
    if (confirmPw !== newPw) {
      setFieldError('forgotConfirmPassword', 'forgotConfirmError', 'Passwords do not match.');
      valid = false;
    } else {
      setFieldError('forgotConfirmPassword', 'forgotConfirmError', '');
    }
    if (!valid) return;

    const idx = users.findIndex((u) => u.email === forgotVerifiedEmail);
    if (idx === -1) return;
    const salt = generateSalt();
    users[idx].salt = salt;
    users[idx].passwordHash = await hashPassword(newPw, salt);
    saveUsers(users);

    $('forgotNewPassword').value = '';
    $('forgotConfirmPassword').value = '';
    $('signinEmail').value = forgotVerifiedEmail;
    forgotVerifiedEmail = '';
    switchAuthView('signin');
    setBanner('signinBanner', 'Password reset complete. Sign in with your new password.', true);
    showToast('Password reset successfully!', 'success');
  });

  // ─── Dashboard Profile & Security Actions ───────────────────────────────────
  $('profileUpdateForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const session = getActiveSession();
    if (!session) return;
    const nextName = $('dashEditName').value.trim();
    if (nextName.length < 2) {
      setFieldError('dashEditName', 'dashNameError', 'Name must be at least 2 characters.');
      return;
    }
    setFieldError('dashEditName', 'dashNameError', '');
    const users = loadUsers();
    const idx = users.findIndex((u) => u.id === session.userId);
    if (idx === -1) return;
    users[idx].name = nextName;
    saveUsers(users);
    renderDashboard(users[idx], session.persistent);
    showToast('Display name updated!', 'success');
  });

  $('changePasswordForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const session = getActiveSession();
    if (!session) return;
    const curPw = $('currentPwInput').value;
    const nextPw = $('newPwInput').value;

    const users = loadUsers();
    const idx = users.findIndex((u) => u.id === session.userId);
    if (idx === -1) return;

    const curHash = await hashPassword(curPw, users[idx].salt);
    if (curHash !== users[idx].passwordHash) {
      setFieldError('currentPwInput', 'dashPwError', 'Current password is incorrect.');
      return;
    }
    if (nextPw.length < 8) {
      setFieldError('newPwInput', 'dashPwError', 'New password must be at least 8 characters.');
      return;
    }
    setFieldError('currentPwInput', 'dashPwError', '');
    setFieldError('newPwInput', 'dashPwError', '');

    const salt = generateSalt();
    users[idx].salt = salt;
    users[idx].passwordHash = await hashPassword(nextPw, salt);
    saveUsers(users);
    $('currentPwInput').value = '';
    $('newPwInput').value = '';
    showToast('Password updated successfully!', 'success');
  });

  $('signOutBtn')?.addEventListener('click', () => {
    clearSession();
    showAuthScreen('signin');
    showToast('Signed out.', 'info');
  });

  // ─── Boot ───────────────────────────────────────────────────────────────────
  async function init() {
    initTheme();
    await seedDemoUserIfNeeded();
    const session = getActiveSession();
    if (session) {
      const user = loadUsers().find((u) => u.id === session.userId);
      if (user) {
        renderDashboard(user, session.persistent);
        return;
      }
      clearSession();
    }
    showAuthScreen('signin');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
