(function () {
  'use strict';

  const SESSION_NAME_RE = /^[a-zA-Z0-9_-]{1,32}$/;

  const t = window.NxI18n.t;

  const STATE_LABEL_KEYS = {
    connected: 'stateConnected',
    connecting: 'stateConnecting',
    disconnected: 'stateDisconnected',
    idle: 'stateIdle',
  };

  function getStateLabel(connState) {
    return t(STATE_LABEL_KEYS[connState] || 'stateDisconnected');
  }

  const MOBILE_BREAKPOINT_PX = 768;

  const SPECIAL_KEYS = {
    ESC: '\x1b',
    TAB: '\t',
    CTRL_C: '\x03',
    CTRL_D: '\x04',
    CTRL_Z: '\x1a',
    CTRL_L: '\x0c',
    CTRL_A: '\x01',
    CTRL_E: '\x05',
    CTRL_R: '\x12',
    UP: '\x1b[A',
    DOWN: '\x1b[B',
    LEFT: '\x1b[D',
    RIGHT: '\x1b[C',
    HOME: '\x1b[H',
    END: '\x1b[F',
    PGUP: '\x1b[5~',
    PGDN: '\x1b[6~',
    DEL: '\x1b[3~',
    ENTER: '\r',
    SLASH: '/',
    PIPE: '|',
    TILDE: '~',
    DASH: '-',
    UNDERSCORE: '_',
    COLON: ':',
    QUOTE: '"',
    TMUX_PREV: '\x02p',
    TMUX_NEXT: '\x02n',
    TMUX_NEW: '\x02c',
  };

  function isMobileViewport() {
    return window.innerWidth <= MOBILE_BREAKPOINT_PX;
  }

  function isTouchDevice() {
    return window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  }

  // DOM References — Login
  const loginView = document.getElementById('login-view');
  const loginForm = document.getElementById('login-form');
  const loginUsername = document.getElementById('login-username');
  const loginPassword = document.getElementById('login-password');
  const togglePasswordBtn = document.getElementById('toggle-password-btn');
  const iconEyeOpen = document.getElementById('icon-eye-open');
  const iconEyeClosed = document.getElementById('icon-eye-closed');
  const loginError = document.getElementById('login-error');
  const loginSubmit = document.getElementById('login-submit');

  // DOM References — Workspace & Sidebar
  const workspaceView = document.getElementById('workspace-view');
  const sidebar = document.getElementById('sidebar');
  const sidebarBackdrop = document.getElementById('sidebar-backdrop');
  const sidebarCloseBtn = document.getElementById('sidebar-close-btn');
  const toggleSidebarBtn = document.getElementById('toggle-sidebar-btn');
  const refreshSessionsBtn = document.getElementById('refresh-sessions-btn');
  const addTerminalBtn = document.getElementById('add-terminal-btn');
  const emptyTmuxBtn = document.getElementById('empty-tmux-btn');
  const emptyShellBtn = document.getElementById('empty-shell-btn');
  const sidebarFeedback = document.getElementById('sidebar-feedback');
  const sessionsListEl = document.getElementById('sessions-list');
  const tmuxCountBadge = document.getElementById('tmux-count-badge');
  const shellsSectionEl = document.getElementById('shells-section');
  const shellsListEl = document.getElementById('shells-list');
  const shellsCountBadge = document.getElementById('shells-count-badge');
  const userAvatarEl = document.getElementById('user-avatar');
  const userHostLabel = document.getElementById('user-host-label');
  const logoutBtn = document.getElementById('logout-btn');

  // DOM References — Topbar & Stage
  const activeSessionTitle = document.getElementById('active-session-title');
  const activeModeBadge = document.getElementById('active-mode-badge');
  const connectionBadge = document.getElementById('connection-badge');
  const connectionBadgeText = document.getElementById('connection-badge-text');
  const netSpeedMeter = document.getElementById('net-speed-meter');
  const mobileMoreBtn = document.getElementById('mobile-more-btn');
  const mobileMoreMenu = document.getElementById('mobile-more-menu');
  const mmSearchBtn = document.getElementById('mm-search-btn');
  const mmAppearanceBtn = document.getElementById('mm-appearance-btn');
  const mmThemeBtn = document.getElementById('mm-theme-btn');
  const mmThemeLabel = document.getElementById('mm-theme-label');
  const mmLangBtn = document.getElementById('mm-lang-btn');
  const mmLangLabel = document.getElementById('mm-lang-label');
  const mmAboutBtn = document.getElementById('mm-about-btn');
  const mmReconnectBtn = document.getElementById('mm-reconnect-btn');
  const mmFullscreenBtn = document.getElementById('mm-fullscreen-btn');
  const mmFullscreenLabel = document.getElementById('mm-fullscreen-label');
  const mmDetachBtn = document.getElementById('mm-detach-btn');
  const mmDetachLabel = document.getElementById('mm-detach-label');
  const toggleSearchBtn = document.getElementById('toggle-search-btn');
  const appearanceBtn = document.getElementById('appearance-btn');
  const uiThemeBtn = document.getElementById('ui-theme-btn');
  const aboutBtn = document.getElementById('about-btn');
  const loginAboutBtn = document.getElementById('login-about-btn');
  const uiLangBtn = document.getElementById('ui-lang-btn');
  const loginThemeBtn = document.getElementById('login-theme-btn');
  const loginLangBtn = document.getElementById('login-lang-btn');
  const modeDarkBtn = document.getElementById('mode-dark-btn');
  const modeLightBtn = document.getElementById('mode-light-btn');
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  const toggleKeybarBtn = document.getElementById('toggle-keybar-btn');
  const keybarMoreBtn = document.getElementById('keybar-more-btn');
  const keybarMorePanel = document.getElementById('keybar-more-panel');
  const keybarTmuxRow = document.getElementById('keybar-tmux-row');
  const keybarToast = document.getElementById('keybar-toast');
  const searchBar = document.getElementById('search-bar');
  const searchInput = document.getElementById('search-input');
  const searchCaseBtn = document.getElementById('search-case-btn');
  const searchPrevBtn = document.getElementById('search-prev-btn');
  const searchNextBtn = document.getElementById('search-next-btn');
  const searchCloseBtn = document.getElementById('search-close-btn');
  const fullscreenBtn = document.getElementById('fullscreen-btn');
  const iconFsEnter = document.getElementById('icon-fs-enter');
  const iconFsExit = document.getElementById('icon-fs-exit');
  const reconnectBtn = document.getElementById('reconnect-btn');
  const detachBtn = document.getElementById('detach-btn');
  const emptyStateEl = document.getElementById('empty-state');
  const terminalPoolEl = document.getElementById('terminal-pool');
  const jumpBottomBtn = document.getElementById('jump-bottom-btn');
  const mobileKeybar = document.getElementById('mobile-keybar');

  // DOM References — Add Terminal Modal
  const addModal = document.getElementById('add-terminal-modal');
  const addModalCloseBtn = document.getElementById('add-modal-close-btn');
  const addStepChoice = document.getElementById('add-step-choice');
  const addStepTmux = document.getElementById('add-step-tmux');
  const chooseTmuxBtn = document.getElementById('choose-tmux-btn');
  const chooseShellBtn = document.getElementById('choose-shell-btn');
  const modalRefreshTmuxBtn = document.getElementById('modal-refresh-tmux-btn');
  const modalTmuxListEl = document.getElementById('modal-tmux-list');
  const modalCreateTmuxForm = document.getElementById('modal-create-tmux-form');
  const modalTmuxNameInput = document.getElementById('modal-tmux-name');
  const modalCreateTmuxBtn = document.getElementById('modal-create-tmux-btn');
  const modalTmuxError = document.getElementById('modal-tmux-error');
  const addBackBtn = document.getElementById('add-back-btn');
  const addCancelBtn = document.getElementById('add-cancel-btn');

  // DOM References — Mobile Text Selection Modal
  const selectModal = document.getElementById('select-text-modal');
  const selectModalCloseBtn = document.getElementById('select-modal-close-btn');
  const selectScopeScreenBtn = document.getElementById('select-scope-screen');
  const selectScopeHistoryBtn = document.getElementById('select-scope-history');
  const selectTextContent = document.getElementById('select-text-content');
  const selectAllBtn = document.getElementById('select-all-btn');
  const selectCopyBtn = document.getElementById('select-copy-btn');
  const selectDoneBtn = document.getElementById('select-done-btn');

  // DOM References — Appearance Modal
  const appearanceModal = document.getElementById('appearance-modal');
  const appearanceCloseBtn = document.getElementById('appearance-close-btn');
  const appearanceDoneBtn = document.getElementById('appearance-done-btn');
  const fontDecBtn = document.getElementById('font-dec-btn');
  const fontIncBtn = document.getElementById('font-inc-btn');
  const fontResetBtn = document.getElementById('font-reset-btn');
  const fontSizeValue = document.getElementById('font-size-value');
  const themeGrid = document.getElementById('theme-grid');

  // DOM References — Rename Modal
  const renameModal = document.getElementById('rename-modal');
  const renameCloseBtn = document.getElementById('rename-close-btn');
  const renameCancelBtn = document.getElementById('rename-cancel-btn');
  const renameForm = document.getElementById('rename-form');
  const renameInput = document.getElementById('rename-input');
  const renameError = document.getElementById('rename-error');
  const renameSubmitBtn = document.getElementById('rename-submit-btn');

  // DOM References — Multi-line Paste Confirmation Modal
  const pasteConfirmModal = document.getElementById('paste-confirm-modal');
  const pasteModalDesc = document.getElementById('paste-modal-desc');
  const pastePreview = document.getElementById('paste-preview');
  const pasteCancelBtn = document.getElementById('paste-cancel-btn');
  const pasteConfirmBtn = document.getElementById('paste-confirm-btn');

  // DOM References — About Modal
  const aboutModal = document.getElementById('about-modal');
  const aboutCloseBtn = document.getElementById('about-close-btn');
  const aboutDoneBtn = document.getElementById('about-done-btn');

  const state = {
    username: '',
    hostname: '',
    sessions: [],
    shells: [],
    sidebarCollapsed: false,
    isFullscreenFallback: false,
    keybarVisible: false, // Default OFF on both mobile and desktop (toggle via keyboard icon)
    toastTimer: null,
    selectScope: 'screen',
    initialRestorePending: true,
    searchCaseSensitive: false,
    renameTarget: null,
    pendingPasteText: '',
    uiMode: 'dark',
    netTimer: null,
  };

  const PREFS_COOKIE_NAME = 'shepil_prefs';

  function readUiPrefs() {
    const rawCookie = document.cookie || '';
    const match = rawCookie
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${PREFS_COOKIE_NAME}=`));
    if (!match) return {};
    try {
      const parsed = JSON.parse(decodeURIComponent(match.slice(PREFS_COOKIE_NAME.length + 1)));
      if (!parsed || typeof parsed !== 'object') return {};
      const safe = {};
      if (parsed.lang === 'en' || parsed.lang === 'id') safe.lang = parsed.lang;
      if (parsed.uiMode === 'dark' || parsed.uiMode === 'light') safe.uiMode = parsed.uiMode;
      if (typeof parsed.termTheme === 'string' && /^[a-z-]{1,32}$/.test(parsed.termTheme)) {
        safe.termTheme = parsed.termTheme;
      }
      if (Number.isInteger(parsed.fontSize) && parsed.fontSize >= 10 && parsed.fontSize <= 22) {
        safe.fontSize = parsed.fontSize;
      }
      return safe;
    } catch {
      return {};
    }
  }

  function saveUiPrefs() {
    const payload = {
      lang: window.NxI18n.getLang(),
      uiMode: state.uiMode,
      termTheme: terminalManager.getThemeId(),
      fontSize: typeof terminalManager.customFontSize === 'number' ? terminalManager.customFontSize : null,
    };
    const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie =
      `${PREFS_COOKIE_NAME}=${encodeURIComponent(JSON.stringify(payload))}; Path=/; SameSite=Strict; Max-Age=31536000${secureFlag}`;
  }

  function formatSpeed(bps) {
    const val = Number.isFinite(bps) && bps > 0 ? bps : 0;
    if (val < 1024) return `${val} B/s`;
    if (val < 1024 * 1024) return `${(val / 1024).toFixed(val < 10240 ? 1 : 0)} KB/s`;
    if (val < 1024 * 1024 * 1024) return `${(val / (1024 * 1024)).toFixed(1)} MB/s`;
    return `${(val / (1024 * 1024 * 1024)).toFixed(2)} GB/s`;
  }

  function updateNetMeters(data) {
    const rxText = formatSpeed(data && data.rxBps);
    const txText = formatSpeed(data && data.txBps);
    const ifaces = data && Array.isArray(data.interfaces) && data.interfaces.length > 0
      ? data.interfaces.join(', ')
      : 'net';
    const title = `↓ ${rxText}  ↑ ${txText} (${ifaces})`;

    if (netSpeedMeter) {
      const rxEl = netSpeedMeter.querySelector('.net-rx-val');
      const txEl = netSpeedMeter.querySelector('.net-tx-val');
      if (rxEl) rxEl.textContent = rxText;
      if (txEl) txEl.textContent = txText;
      netSpeedMeter.title = title;
    }
  }

  async function pollNetStats() {
    if (workspaceView.hidden || document.visibilityState !== 'visible') return;
    try {
      const data = await window.NxApi.getNetStats();
      updateNetMeters(data);
    } catch (err) {
      if (err && err.status === 401) {
        stopNetPolling();
      }
    }
  }

  function startNetPolling() {
    stopNetPolling();
    pollNetStats();
    state.netTimer = window.setInterval(pollNetStats, 2000);
  }

  function stopNetPolling() {
    if (state.netTimer !== null) {
      window.clearInterval(state.netTimer);
      state.netTimer = null;
    }
  }

  function applyUiMode(mode, { syncTerminal = true } = {}) {
    const isLight = mode === 'light';
    state.uiMode = isLight ? 'light' : 'dark';
    if (isLight) {
      document.documentElement.setAttribute('data-theme', 'light');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }

    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', isLight ? '#f6f8fa' : '#161b22');
    }

    const label = isLight ? t('switchToDark') : t('switchToLight');
    for (const btn of [uiThemeBtn, loginThemeBtn]) {
      if (!btn) continue;
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.setAttribute('aria-pressed', isLight ? 'true' : 'false');
      const sun = btn.querySelector('.icon-sun');
      const moon = btn.querySelector('.icon-moon');
      if (sun) sun.hidden = isLight;
      if (moon) moon.hidden = !isLight;
    }

    if (modeDarkBtn && modeLightBtn) {
      modeDarkBtn.className = `btn btn-sm ${isLight ? 'btn-ghost' : 'is-toggled'}`;
      modeDarkBtn.setAttribute('aria-pressed', isLight ? 'false' : 'true');
      modeLightBtn.className = `btn btn-sm ${isLight ? 'is-toggled' : 'btn-ghost'}`;
      modeLightBtn.setAttribute('aria-pressed', isLight ? 'true' : 'false');
    }
    if (mmThemeLabel) {
      mmThemeLabel.textContent = isLight ? t('menuDarkMode') : t('menuLightMode');
    }

    if (syncTerminal) {
      const currentTermTheme = terminalManager.getThemeId();
      if (isLight && currentTermTheme === 'github-dark') {
        terminalManager.setTheme('github-light');
      } else if (!isLight && currentTermTheme === 'github-light') {
        terminalManager.setTheme('github-dark');
      }
      if (appearanceModal && appearanceModal.open) {
        renderThemePicker();
      }
    }
  }

  function readActiveHash() {
    const raw = window.location.hash || '';
    const match = raw.match(/^#(tmux|shell)=(.+)$/);
    if (!match) return null;
    const mode = match[1];
    let name = '';
    try {
      name = decodeURIComponent(match[2]);
    } catch {
      return null;
    }
    return SESSION_NAME_RE.test(name) ? { mode, name } : null;
  }

  function writeActiveHash(mode, sessionName) {
    const validMode = mode === 'tmux' || mode === 'shell';
    const nextHash =
      validMode && sessionName && SESSION_NAME_RE.test(sessionName)
        ? `#${mode}=${encodeURIComponent(sessionName)}`
        : '';
    const base = window.location.pathname + window.location.search;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash ? `${base}${nextHash}` : base);
    }
  }

  function setLoginError(message) {
    if (!message) {
      loginError.textContent = '';
      loginError.hidden = true;
    } else {
      loginError.textContent = message;
      loginError.hidden = false;
    }
  }

  function setSidebarFeedback(message, isError = false) {
    if (!message) {
      sidebarFeedback.textContent = '';
      sidebarFeedback.classList.remove('is-error');
      sidebarFeedback.hidden = true;
      return;
    }
    sidebarFeedback.textContent = message;
    sidebarFeedback.classList.toggle('is-error', isError);
    sidebarFeedback.hidden = false;
  }

  function setModalTmuxError(message) {
    if (!message) {
      modalTmuxError.textContent = '';
      modalTmuxError.hidden = true;
    } else {
      modalTmuxError.textContent = message;
      modalTmuxError.hidden = false;
    }
  }

  function applyLanguage(lang) {
    const next = window.NxI18n.setLang(lang);
    window.NxI18n.applyDom(document);

    const codeText = next.toUpperCase();
    const switchTitle = t('switchLanguage');
    for (const btn of [uiLangBtn, loginLangBtn]) {
      if (!btn) continue;
      btn.title = switchTitle;
      btn.setAttribute('aria-label', switchTitle);
      const codeEl = btn.querySelector('.lang-code');
      if (codeEl) codeEl.textContent = codeText;
    }
    if (mmLangLabel) {
      mmLangLabel.textContent = t('menuLangLabel', { lang: codeText });
    }

    // Re-sync dynamic text elements not covered by static data-i18n
    applyUiMode(state.uiMode, { syncTerminal: false });
    setPasswordVisible(loginPassword.type === 'text');
    syncFullscreenButton();
    updateTopbar();
    renderSessionsList();
    if (addModal.open && !addStepTmux.hidden) {
      renderModalTmuxList();
    }
    if (killModal && killModal.dialog && killModal.dialog.open) {
      killModal._syncCopy();
    }
  }

  function updateTopbar() {
    const activeEntry = terminalManager.getActiveEntry();
    if (!activeEntry) {
      activeSessionTitle.textContent = t('noActiveSession');
      activeModeBadge.hidden = true;
      connectionBadge.className = 'status-badge status-idle';
      connectionBadgeText.textContent = getStateLabel('idle');
      toggleSearchBtn.disabled = true;
      closeSearchBar();
      toggleKeybarBtn.disabled = true;
      toggleKeybarBtn.classList.remove('is-toggled');
      toggleKeybarBtn.setAttribute('aria-expanded', 'false');
      toggleKeybarBtn.setAttribute('aria-pressed', 'false');
      reconnectBtn.disabled = true;
      detachBtn.disabled = true;
      detachBtn.title = t('detachTitle');
      detachBtn.setAttribute('aria-label', t('detachTitle'));
      if (mmSearchBtn) mmSearchBtn.disabled = true;
      if (mmReconnectBtn) mmReconnectBtn.disabled = true;
      if (mmDetachBtn) mmDetachBtn.disabled = true;
      if (mmDetachLabel) mmDetachLabel.textContent = t('detachTitle');
      emptyStateEl.hidden = false;
      mobileKeybar.hidden = true;
    if (jumpBottomBtn) jumpBottomBtn.hidden = true;
      return;
    }

    const connState = activeEntry.state;
    const badgeClass =
      connState === 'connected'
        ? 'status-connected'
        : connState === 'connecting'
          ? 'status-connecting'
          : 'status-disconnected';

    activeSessionTitle.textContent = activeEntry.name;
    activeModeBadge.textContent = activeEntry.mode === 'shell' ? 'shell' : 'tmux';
    activeModeBadge.className = `mode-badge mode-${activeEntry.mode}`;
    activeModeBadge.hidden = false;
    connectionBadge.className = `status-badge ${badgeClass}`;
    connectionBadgeText.textContent = getStateLabel(connState);
    toggleSearchBtn.disabled = false;
    toggleKeybarBtn.disabled = false;
    reconnectBtn.disabled = false;
    detachBtn.disabled = false;
    const detachLabel = activeEntry.mode === 'shell' ? t('closeShellTitle') : t('detachTitle');
    detachBtn.title = detachLabel;
    detachBtn.setAttribute('aria-label', detachLabel);
    if (mmSearchBtn) mmSearchBtn.disabled = false;
    if (mmReconnectBtn) mmReconnectBtn.disabled = false;
    if (mmDetachBtn) mmDetachBtn.disabled = false;
    if (mmDetachLabel) mmDetachLabel.textContent = detachLabel;
    if (keybarTmuxRow) {
      keybarTmuxRow.hidden = activeEntry.mode !== 'tmux';
    }
    emptyStateEl.hidden = true;
    syncMobileKeybarVisibility();
  }

  function showKeybarToast(message, variant = 'info') {
    if (state.toastTimer !== null) {
      window.clearTimeout(state.toastTimer);
    }
    keybarToast.textContent = message;
    keybarToast.className = 'keybar-toast';
    if (variant === 'error') keybarToast.classList.add('is-error');
    if (variant === 'success') keybarToast.classList.add('is-success');
    keybarToast.hidden = false;
    state.toastTimer = window.setTimeout(() => {
      keybarToast.hidden = true;
      state.toastTimer = null;
    }, 2200);
  }

  function isKeybarPreferredVisible() {
    return state.keybarVisible === true;
  }

  function syncMobileKeybarVisibility() {
    const hasActive = Boolean(terminalManager.getActiveEntry());
    const showBar = hasActive && isKeybarPreferredVisible();
    const changed = mobileKeybar.hidden === showBar;
    mobileKeybar.hidden = !showBar;
    toggleKeybarBtn.classList.toggle('is-toggled', showBar);
    toggleKeybarBtn.setAttribute('aria-expanded', showBar ? 'true' : 'false');
    toggleKeybarBtn.setAttribute('aria-pressed', showBar ? 'true' : 'false');
    if (changed) {
      terminalManager.scheduleFitActive();
    }
  }

  async function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fallback below.
      }
    }

    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', 'readonly');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      textarea.remove();
      return Boolean(ok);
    } catch {
      return false;
    }
  }

  async function copyTerminalSelection() {
    const text = terminalManager.getActiveSelection();
    if (!text) {
      showKeybarToast(t('noSelectionToast'), 'error');
      terminalManager.focusActive();
      return;
    }

    const ok = await copyTextToClipboard(text);
    if (ok) {
      showKeybarToast(t('copiedToast'), 'success');
    } else {
      showKeybarToast(t('copyFailedToast'), 'error');
    }
    terminalManager.focusActive();
  }

  function renderSelectModalText(scope) {
    state.selectScope = scope === 'history' ? 'history' : 'screen';
    const isHistory = state.selectScope === 'history';

    selectScopeScreenBtn.className = `btn btn-sm ${isHistory ? 'btn-ghost' : 'is-toggled'}`;
    selectScopeScreenBtn.setAttribute('aria-pressed', isHistory ? 'false' : 'true');
    selectScopeHistoryBtn.className = `btn btn-sm ${isHistory ? 'is-toggled' : 'btn-ghost'}`;
    selectScopeHistoryBtn.setAttribute('aria-pressed', isHistory ? 'true' : 'false');

    const text = terminalManager.getActiveBufferText(state.selectScope, 300);
    selectTextContent.textContent = text || t('selectEmpty');
    window.requestAnimationFrame(() => {
      selectTextContent.scrollTop = selectTextContent.scrollHeight;
    });
  }

  function openSelectModal() {
    if (!terminalManager.getActiveEntry()) return;
    renderSelectModalText('screen');
    if (typeof selectModal.showModal === 'function') {
      if (!selectModal.open) selectModal.showModal();
    } else {
      selectModal.setAttribute('open', 'open');
    }
  }

  function closeSelectModal() {
    if (window.getSelection) {
      try {
        window.getSelection().removeAllRanges();
      } catch {
        // Ignore selection clear errors.
      }
    }
    if (selectModal.open) {
      if (typeof selectModal.close === 'function') {
        selectModal.close();
      } else {
        selectModal.removeAttribute('open');
      }
    }
    terminalManager.focusActive();
  }

  function openSearchBar() {
    if (!terminalManager.getActiveEntry()) return;
    searchBar.hidden = false;
    toggleSearchBtn.classList.add('is-toggled');
    toggleSearchBtn.setAttribute('aria-expanded', 'true');
    terminalManager.scheduleFitActive();
    searchInput.focus();
    searchInput.select();
  }

  function closeSearchBar() {
    if (searchBar.hidden) return;
    searchBar.hidden = true;
    toggleSearchBtn.classList.remove('is-toggled');
    toggleSearchBtn.setAttribute('aria-expanded', 'false');
    terminalManager.clearSearch();
    terminalManager.scheduleFitActive();
    terminalManager.focusActive();
  }

  function renderThemePicker() {
    themeGrid.textContent = '';
    const activeTheme = terminalManager.getThemeId();
    const themes = window.TerminalManager.getThemes();
    for (const theme of themes) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'theme-card';
      if (theme.id === activeTheme) {
        card.classList.add('is-selected');
      }
      card.setAttribute('aria-pressed', theme.id === activeTheme ? 'true' : 'false');
      card.addEventListener('click', () => {
        terminalManager.setTheme(theme.id);
        renderThemePicker();
        saveUiPrefs();
      });

      const swatch = document.createElement('span');
      swatch.className = 'theme-swatch';
      swatch.style.backgroundColor = theme.background;
      swatch.style.color = theme.accent;
      swatch.textContent = '>_';

      const label = document.createElement('span');
      label.textContent = theme.label;

      card.appendChild(swatch);
      card.appendChild(label);
      themeGrid.appendChild(card);
    }
  }

  function syncFontSizeLabel() {
    fontSizeValue.textContent = `${terminalManager.getFontSize()}px`;
  }

  function openAppearanceModal() {
    syncFontSizeLabel();
    renderThemePicker();
    if (typeof appearanceModal.showModal === 'function') {
      if (!appearanceModal.open) appearanceModal.showModal();
    } else {
      appearanceModal.setAttribute('open', 'open');
    }
  }

  function closeAppearanceModal() {
    if (appearanceModal.open) {
      if (typeof appearanceModal.close === 'function') {
        appearanceModal.close();
      } else {
        appearanceModal.removeAttribute('open');
      }
    }
    terminalManager.focusActive();
  }

  function setRenameError(message) {
    if (!message) {
      renameError.textContent = '';
      renameError.hidden = true;
    } else {
      renameError.textContent = message;
      renameError.hidden = false;
    }
  }

  function openRenameModal(name, mode) {
    state.renameTarget = { name, mode };
    renameInput.value = name;
    setRenameError('');
    if (typeof renameModal.showModal === 'function') {
      if (!renameModal.open) renameModal.showModal();
    } else {
      renameModal.setAttribute('open', 'open');
    }
    renameInput.focus();
    renameInput.select();
  }

  function closeRenameModal() {
    state.renameTarget = null;
    setRenameError('');
    if (renameModal.open) {
      if (typeof renameModal.close === 'function') {
        renameModal.close();
      } else {
        renameModal.removeAttribute('open');
      }
    }
    terminalManager.focusActive();
  }

  function handlePasteText(text) {
    if (!text) {
      showKeybarToast(t('clipboardEmptyToast'), 'info');
      return;
    }
    const lines = text.split(/\r\n|\r|\n/);
    const nonEmptyLines = lines.filter((line) => line.trim().length > 0);
    if (lines.length > 1 && nonEmptyLines.length > 1) {
      state.pendingPasteText = text;
      pasteModalDesc.textContent = t('pasteModalDesc', { count: lines.length });
      pastePreview.textContent = text.length > 1200 ? `${text.slice(0, 1200)}\n...` : text;
      if (typeof pasteConfirmModal.showModal === 'function') {
        if (!pasteConfirmModal.open) pasteConfirmModal.showModal();
      } else {
        pasteConfirmModal.setAttribute('open', 'open');
      }
      pasteCancelBtn.focus();
      return;
    }

    terminalManager.pasteText(text);
    showKeybarToast(t('pastedToast'), 'success');
  }

  function closePasteConfirmModal() {
    state.pendingPasteText = '';
    if (pasteConfirmModal.open) {
      if (typeof pasteConfirmModal.close === 'function') {
        pasteConfirmModal.close();
      } else {
        pasteConfirmModal.removeAttribute('open');
      }
    }
    terminalManager.focusActive();
  }

  async function pasteClipboardToTerminal() {
    if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
      showKeybarToast(t('clipboardHttpsToast'), 'error');
      terminalManager.focusActive();
      return;
    }

    try {
      const text = await navigator.clipboard.readText();
      handlePasteText(text);
    } catch {
      showKeybarToast(t('clipboardDeniedToast'), 'error');
      terminalManager.focusActive();
    }
  }

  function buildSessionRow(name, mode, activeEntry) {
    const isActive = Boolean(activeEntry && activeEntry.mode === mode && activeEntry.name === name);
    const row = document.createElement('div');
    row.className = 'session-item';
    row.setAttribute('role', 'listitem');
    row.dataset.session = name;
    row.dataset.mode = mode;
    if (isActive) {
      row.classList.add('is-active');
    }

    const selectBtn = document.createElement('button');
    selectBtn.type = 'button';
    selectBtn.className = 'session-select-btn';
    selectBtn.setAttribute('aria-current', isActive ? 'true' : 'false');
    selectBtn.addEventListener('click', () => {
      openSession(name, mode);
    });

    const dot = document.createElement('span');
    const connState = terminalManager.getSessionState(name, mode);
    dot.className = `status-dot state-${connState}`;
    dot.setAttribute('aria-hidden', 'true');

    const nameSpan = document.createElement('span');
    nameSpan.className = 'session-name-text';
    nameSpan.textContent = name;
    nameSpan.title = name;

    selectBtn.appendChild(dot);
    selectBtn.appendChild(nameSpan);

    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'session-row-actions';

    const renameBtn = document.createElement('button');
    renameBtn.type = 'button';
    renameBtn.className = 'session-rename-btn';
    renameBtn.title = `${t('rename')} ${name}`;
    renameBtn.setAttribute('aria-label', `${t('rename')} ${name}`);
    const renameSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    renameSvg.setAttribute('width', '14');
    renameSvg.setAttribute('height', '14');
    renameSvg.setAttribute('viewBox', '0 0 24 24');
    renameSvg.setAttribute('fill', 'none');
    renameSvg.setAttribute('stroke', 'currentColor');
    renameSvg.setAttribute('stroke-width', '2');
    renameSvg.setAttribute('stroke-linecap', 'round');
    renameSvg.setAttribute('stroke-linejoin', 'round');
    renameSvg.setAttribute('aria-hidden', 'true');
    const renameP1 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    renameP1.setAttribute('d', 'M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z');
    const renameP2 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    renameP2.setAttribute('d', 'm15 5 4 4');
    renameSvg.appendChild(renameP1);
    renameSvg.appendChild(renameP2);
    renameBtn.appendChild(renameSvg);
    renameBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      openRenameModal(name, mode);
    });

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'session-kill-btn';
    actionBtn.title = `${mode === 'shell' ? t('close') : t('kill')} ${name}`;
    actionBtn.setAttribute('aria-label', `${mode === 'shell' ? t('close') : t('kill')} ${name}`);
    const killSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    killSvg.setAttribute('width', '14');
    killSvg.setAttribute('height', '14');
    killSvg.setAttribute('viewBox', '0 0 24 24');
    killSvg.setAttribute('fill', 'none');
    killSvg.setAttribute('stroke', 'currentColor');
    killSvg.setAttribute('stroke-width', '2');
    killSvg.setAttribute('stroke-linecap', 'round');
    killSvg.setAttribute('stroke-linejoin', 'round');
    killSvg.setAttribute('aria-hidden', 'true');
    if (mode === 'tmux') {
      const trashPaths = [
        'M3 6h18',
        'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6',
        'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
      ];
      for (const d of trashPaths) {
        const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        p.setAttribute('d', d);
        killSvg.appendChild(p);
      }
    } else {
      const xPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      xPath.setAttribute('d', 'M18 6 6 18M6 6l12 12');
      killSvg.appendChild(xPath);
    }
    actionBtn.appendChild(killSvg);
    actionBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      killModal.open(name, mode);
    });

    actionsWrap.appendChild(renameBtn);
    actionsWrap.appendChild(actionBtn);

    row.appendChild(selectBtn);
    row.appendChild(actionsWrap);
    return row;
  }

  function renderSessionsList() {
    const activeEntry = terminalManager.getActiveEntry();

    // Render tmux sessions
    sessionsListEl.textContent = '';
    if (tmuxCountBadge) {
      tmuxCountBadge.textContent = String(state.sessions.length);
    }
    if (state.sessions.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'sessions-empty';
      empty.textContent = t('noTmuxSessions');
      sessionsListEl.appendChild(empty);
    } else {
      for (const name of state.sessions) {
        sessionsListEl.appendChild(buildSessionRow(name, 'tmux', activeEntry));
      }
    }

    // Render live plain shell tabs (both server-persisted and currently open)
    const shellSet = new Set([...state.shells, ...terminalManager.listOpenShells()]);
    const shells = Array.from(shellSet);
    if (shellsCountBadge) {
      shellsCountBadge.textContent = String(shells.length);
    }
    shellsListEl.textContent = '';
    if (shells.length === 0) {
      shellsSectionEl.hidden = true;
    } else {
      shellsSectionEl.hidden = false;
      for (const name of shells) {
        shellsListEl.appendChild(buildSessionRow(name, 'shell', activeEntry));
      }
    }
  }

  function renderModalTmuxList() {
    modalTmuxListEl.textContent = '';
    if (state.sessions.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'sessions-empty';
      empty.textContent = t('noTmuxModal');
      modalTmuxListEl.appendChild(empty);
      return;
    }

    for (const name of state.sessions) {
      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = 'modal-tmux-item';
      itemBtn.setAttribute('role', 'listitem');
      itemBtn.addEventListener('click', () => {
        closeAddModal();
        openSession(name, 'tmux');
      });

      const left = document.createElement('span');
      left.className = 'modal-tmux-item-left';

      const dot = document.createElement('span');
      const connState = terminalManager.getSessionState(name, 'tmux');
      dot.className = `status-dot state-${connState}`;
      dot.setAttribute('aria-hidden', 'true');

      const nameSpan = document.createElement('span');
      nameSpan.className = 'session-name-text';
      nameSpan.textContent = name;

      left.appendChild(dot);
      left.appendChild(nameSpan);

      const action = document.createElement('span');
      action.className = 'modal-tmux-item-action';
      action.textContent = t('openAction');

      itemBtn.appendChild(left);
      itemBtn.appendChild(action);
      modalTmuxListEl.appendChild(itemBtn);
    }
  }

  function updateSessionDotInDom(sessionName, mode, connState) {
    const activeEntry = terminalManager.getActiveEntry();
    const rows = document.querySelectorAll('.session-item');
    for (const row of rows) {
      const name = row.dataset.session;
      const rowMode = row.dataset.mode;
      const isAct = Boolean(activeEntry && activeEntry.mode === rowMode && activeEntry.name === name);
      row.classList.toggle('is-active', isAct);
      const selectBtn = row.querySelector('.session-select-btn');
      if (selectBtn) {
        selectBtn.setAttribute('aria-current', isAct ? 'true' : 'false');
      }
      if (name === sessionName && rowMode === mode) {
        const dot = row.querySelector('.status-dot');
        if (dot) {
          dot.className = `status-dot state-${connState}`;
        }
      }
    }
  }

  function showAddStep(step) {
    const isTmux = step === 'tmux';
    addStepChoice.hidden = isTmux;
    addStepTmux.hidden = !isTmux;
    setModalTmuxError('');
    if (isTmux) {
      renderModalTmuxList();
      modalTmuxNameInput.focus();
    } else {
      chooseTmuxBtn.focus();
    }
  }

  function openAddModal() {
    showAddStep('choice');
    if (typeof addModal.showModal === 'function') {
      if (!addModal.open) addModal.showModal();
    } else {
      addModal.setAttribute('open', 'open');
    }
    chooseTmuxBtn.focus();
  }

  function closeAddModal() {
    setModalTmuxError('');
    if (addModal.open) {
      if (typeof addModal.close === 'function') {
        addModal.close();
      } else {
        addModal.removeAttribute('open');
      }
    }
  }

  function setSidebarCollapsed(collapsed) {
    state.sidebarCollapsed = collapsed;
    workspaceView.classList.toggle('sidebar-collapsed', collapsed);
    toggleSidebarBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    sidebar.setAttribute('aria-hidden', collapsed ? 'true' : 'false');
    const showBackdrop = !collapsed && isMobileViewport() && !workspaceView.hidden;
    sidebarBackdrop.hidden = !showBackdrop;
    terminalManager.scheduleFitActive();
  }

  function isFullscreenActive() {
    return Boolean(document.fullscreenElement === workspaceView || state.isFullscreenFallback);
  }

  function syncFullscreenButton() {
    const active = isFullscreenActive();
    const label = active ? t('exitFullscreenTitle') : t('fullscreenTitle');
    fullscreenBtn.title = label;
    fullscreenBtn.setAttribute('aria-label', label);
    fullscreenBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    fullscreenBtn.classList.toggle('is-toggled', active);
    if (iconFsEnter && iconFsExit) {
      iconFsEnter.hidden = active;
      iconFsExit.hidden = !active;
    }
    if (mmFullscreenLabel) {
      mmFullscreenLabel.textContent = label;
    }
    workspaceView.classList.toggle('is-fullscreen-fallback', state.isFullscreenFallback);
    terminalManager.scheduleFitActive();
  }

  async function toggleFullscreen() {
    if (isFullscreenActive()) {
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        try {
          await document.exitFullscreen();
        } catch {
          // Ignore exitFullscreen error.
        }
      }
      state.isFullscreenFallback = false;
      setSidebarCollapsed(false);
      syncFullscreenButton();
      return;
    }

    // Auto-hide sidebar in Fullscreen so terminal fills the viewport
    setSidebarCollapsed(true);

    if (typeof workspaceView.requestFullscreen === 'function') {
      try {
        await workspaceView.requestFullscreen();
        state.isFullscreenFallback = false;
        syncFullscreenButton();
        return;
      } catch {
        // Fall through to viewport fallback mode.
      }
    }

    state.isFullscreenFallback = true;
    syncFullscreenButton();
  }

  function setPasswordVisible(visible) {
    loginPassword.type = visible ? 'text' : 'password';
    togglePasswordBtn.setAttribute('aria-pressed', visible ? 'true' : 'false');
    togglePasswordBtn.setAttribute('aria-label', visible ? t('hidePassword') : t('showPassword'));
    iconEyeOpen.hidden = visible;
    iconEyeClosed.hidden = !visible;
  }

  function openAboutModal() {
    if (typeof aboutModal.showModal === 'function') {
      if (!aboutModal.open) aboutModal.showModal();
    } else {
      aboutModal.setAttribute('open', 'open');
    }
  }

  function closeAboutModal() {
    if (aboutModal.open) {
      if (typeof aboutModal.close === 'function') {
        aboutModal.close();
      } else {
        aboutModal.removeAttribute('open');
      }
    }
    if (!workspaceView.hidden) {
      terminalManager.focusActive();
    }
  }

  function closeMobileMenu() {
    if (!mobileMoreMenu || mobileMoreMenu.hidden) return;
    mobileMoreMenu.hidden = true;
    mobileMoreBtn.setAttribute('aria-expanded', 'false');
    mobileMoreBtn.classList.remove('is-toggled');
  }

  function showLoginView() {
    stopNetPolling();
    closeMobileMenu();
    closeAddModal();
    if (selectModal.open) closeSelectModal();
    if (appearanceModal.open) closeAppearanceModal();
    if (renameModal.open) closeRenameModal();
    if (pasteConfirmModal.open) closePasteConfirmModal();
    closeSearchBar();
    terminalManager.clearModifiers();
    terminalManager.disposeAll();
    state.username = '';
    state.hostname = '';
    state.sessions = [];
    state.shells = [];
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      document.exitFullscreen().catch(() => {});
    }
    state.isFullscreenFallback = false;
    sidebarBackdrop.hidden = true;
    mobileKeybar.hidden = true;
    if (jumpBottomBtn) jumpBottomBtn.hidden = true;
    keybarMorePanel.hidden = true;
    keybarMoreBtn.classList.remove('is-active');
    keybarMoreBtn.setAttribute('aria-expanded', 'false');
    keybarToast.hidden = true;
    state.keybarVisible = false;
    if (state.toastTimer !== null) {
      window.clearTimeout(state.toastTimer);
      state.toastTimer = null;
    }
    workspaceView.style.top = '';
    workspaceView.style.height = '';
    workspaceView.style.bottom = '';
    workspaceView.classList.remove('is-fullscreen-fallback');
    workspaceView.hidden = true;
    loginView.hidden = false;
    loginPassword.value = '';
    setPasswordVisible(false);
    setSidebarFeedback('');
    state.initialRestorePending = true;
    updateTopbar();
    renderSessionsList();
    loginUsername.focus();
  }

  function showWorkspaceView(username, hostname) {
    state.username = username;
    state.hostname = hostname || '';
    const identity = state.hostname ? `${username}@${state.hostname}` : username;
    if (userAvatarEl) {
      userAvatarEl.textContent = (username || '?').slice(0, 1).toUpperCase();
    }
    userHostLabel.textContent = identity;
    userHostLabel.title = identity;

    loginView.hidden = true;
    workspaceView.hidden = false;
    // Start collapsed on narrow mobile screens so user sees the terminal area first
    setSidebarCollapsed(isMobileViewport());
    syncFullscreenButton();
    updateTopbar();
    state.initialRestorePending = true;
    refreshSessions();
    startNetPolling();
  }

  async function refreshSessions() {
    refreshSessionsBtn.disabled = true;
    modalRefreshTmuxBtn.disabled = true;
    try {
      const [tmuxData, shellData] = await Promise.all([
        window.NxApi.listSessions(),
        window.NxApi.listShells(),
      ]);
      state.sessions = Array.isArray(tmuxData.sessions) ? tmuxData.sessions : [];
      state.shells = Array.isArray(shellData.shells) ? shellData.shells : [];
      setSidebarFeedback('');
      renderSessionsList();
      if (addModal.open && !addStepTmux.hidden) {
        renderModalTmuxList();
      }
      if (state.initialRestorePending) {
        state.initialRestorePending = false;
        const hashTarget = readActiveHash();
        if (hashTarget) {
          const exists =
            hashTarget.mode === 'tmux'
              ? state.sessions.includes(hashTarget.name)
              : state.shells.includes(hashTarget.name);
          if (exists) {
            openSession(hashTarget.name, hashTarget.mode);
          } else {
            writeActiveHash('', '');
          }
        }
      }
    } catch (err) {
      if (err.status === 401) {
        showLoginView();
        setLoginError(t('loginExpired'));
        return;
      }
      setSidebarFeedback(err.message || t('loadSessionsFailed'), true);
    } finally {
      refreshSessionsBtn.disabled = false;
      modalRefreshTmuxBtn.disabled = false;
    }
  }

  function openSession(name, mode = 'tmux') {
    setSidebarFeedback('');
    terminalManager.openSession(name, mode);
    writeActiveHash(mode, name);
    updateTopbar();
    renderSessionsList();
    // Auto-close sidebar drawer on mobile after picking a terminal
    if (isMobileViewport()) {
      setSidebarCollapsed(true);
    }
  }

  function getNextShellName() {
    const used = new Set([...state.shells, ...terminalManager.listOpenShells()]);
    let idx = 1;
    while (used.has(`shell-${idx}`)) {
      idx += 1;
    }
    return `shell-${idx}`;
  }

  function openNewPlainShell() {
    const shellName = getNextShellName();
    if (!state.shells.includes(shellName)) {
      state.shells.push(shellName);
    }
    closeAddModal();
    openSession(shellName, 'shell');
  }

  const terminalManager = new window.TerminalManager({
    containerEl: terminalPoolEl,
    onStatusChange(sessionName, mode, connState, isActive) {
      updateSessionDotInDom(sessionName, mode, connState);
      if (isActive) {
        updateTopbar();
      }
    },
    onAuthExpired() {
      showLoginView();
      setLoginError(t('loginExpiredReconnect'));
    },
    onShellExited(shellName) {
      state.shells = state.shells.filter((s) => s !== shellName);
      renderSessionsList();
    },
    onScrollStateChange(scrolledUp) {
      if (jumpBottomBtn) {
        jumpBottomBtn.hidden = !scrolledUp;
      }
    },
    onLongPressSelect() {
      openSelectModal();
    },
  });

  if (jumpBottomBtn) {
    jumpBottomBtn.addEventListener('pointerdown', (event) => {
      event.preventDefault();
    });
    jumpBottomBtn.addEventListener('click', () => {
      terminalManager.scrollToBottomActive();
      terminalManager.focusActive();
    });
  }

  const killModal = new window.KillConfirmModal({
    onDetach(sessionName, mode) {
      const wasActive = terminalManager.getActiveEntry();
      terminalManager.detachSession(sessionName, mode);
      if (wasActive && wasActive.mode === mode && wasActive.name === sessionName) {
        writeActiveHash('', '');
      }
      updateTopbar();
      renderSessionsList();
      setSidebarFeedback(t('detachedFeedback', { name: sessionName }));
    },
    async onKill(sessionName, mode) {
      const wasActive = terminalManager.getActiveEntry();
      if (mode === 'shell') {
        try {
          await window.NxApi.closeShell(sessionName);
        } catch (err) {
          if (err.status !== 404) throw err;
        }
        terminalManager.detachSession(sessionName, 'shell');
        state.shells = state.shells.filter((s) => s !== sessionName);
        if (wasActive && wasActive.mode === 'shell' && wasActive.name === sessionName) {
          writeActiveHash('', '');
        }
        updateTopbar();
        renderSessionsList();
        setSidebarFeedback(t('closedShellFeedback', { name: sessionName }));
        return;
      }

      await window.NxApi.killSession(sessionName);
      terminalManager.detachSession(sessionName, 'tmux');
      if (wasActive && wasActive.mode === 'tmux' && wasActive.name === sessionName) {
        writeActiveHash('', '');
      }
      state.sessions = state.sessions.filter((s) => s !== sessionName);
      updateTopbar();
      renderSessionsList();
      setSidebarFeedback(t('killedFeedback', { name: sessionName }));
    },
  });

  // Event Listeners — Login
  togglePasswordBtn.addEventListener('click', () => {
    const willShow = loginPassword.type === 'password';
    setPasswordVisible(willShow);
    loginPassword.focus();
  });

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    setLoginError('');

    const username = loginUsername.value.trim();
    const password = loginPassword.value;
    if (!username || !password) {
      setLoginError(t('loginMissingFields'));
      return;
    }

    loginSubmit.disabled = true;
    loginSubmit.textContent = t('loginVerifying');
    try {
      const data = await window.NxApi.login(username, password);
      loginPassword.value = '';
      setPasswordVisible(false);
      showWorkspaceView(data.username, data.hostname);
    } catch (err) {
      setLoginError(err.message || t('loginFailed'));
      loginPassword.value = '';
      loginPassword.focus();
    } finally {
      loginSubmit.disabled = false;
      loginSubmit.textContent = t('loginSubmit');
    }
  });

  // Event Listeners — Add Terminal Modal
  addTerminalBtn.addEventListener('click', openAddModal);
  emptyTmuxBtn.addEventListener('click', async () => {
    openAddModal();
    showAddStep('tmux');
    await refreshSessions();
  });
  emptyShellBtn.addEventListener('click', () => {
    openNewPlainShell();
  });
  addModalCloseBtn.addEventListener('click', closeAddModal);
  addCancelBtn.addEventListener('click', closeAddModal);
  addBackBtn.addEventListener('click', () => showAddStep('choice'));

  addModal.addEventListener('click', (event) => {
    if (event.target === addModal) {
      closeAddModal();
    }
  });

  chooseShellBtn.addEventListener('click', () => {
    openNewPlainShell();
  });

  chooseTmuxBtn.addEventListener('click', async () => {
    showAddStep('tmux');
    await refreshSessions();
  });

  modalRefreshTmuxBtn.addEventListener('click', () => {
    refreshSessions();
  });

  // Automatically convert spaces to '-' as user types tmux session name
  modalTmuxNameInput.addEventListener('input', () => {
    const raw = modalTmuxNameInput.value;
    if (/\s/.test(raw)) {
      const start = modalTmuxNameInput.selectionStart;
      modalTmuxNameInput.value = raw.replace(/\s+/g, '-');
      if (typeof start === 'number') {
        modalTmuxNameInput.setSelectionRange(start, start);
      }
    }
  });

  modalCreateTmuxForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = modalTmuxNameInput.value.trim().replace(/\s+/g, '-');
    if (!SESSION_NAME_RE.test(name)) {
      setModalTmuxError(t('invalidSessionName'));
      modalTmuxNameInput.focus();
      return;
    }

    modalCreateTmuxBtn.disabled = true;
    setModalTmuxError('');
    try {
      await window.NxApi.createSession(name);
      modalTmuxNameInput.value = '';
      if (!state.sessions.includes(name)) {
        state.sessions.push(name);
      }
      closeAddModal();
      openSession(name, 'tmux');
    } catch (err) {
      if (err.status === 401) {
        closeAddModal();
        showLoginView();
        return;
      }
      setModalTmuxError(err.message || t('createTmuxFailed'));
    } finally {
      modalCreateTmuxBtn.disabled = false;
    }
  });

  // Event Listeners — Workspace
  refreshSessionsBtn.addEventListener('click', () => {
    refreshSessions();
  });

  toggleSidebarBtn.addEventListener('click', () => {
    setSidebarCollapsed(!state.sidebarCollapsed);
  });

  sidebarBackdrop.addEventListener('click', () => {
    setSidebarCollapsed(true);
  });

  if (sidebarCloseBtn) {
    sidebarCloseBtn.addEventListener('click', () => {
      setSidebarCollapsed(true);
    });
  }

  // Mobile sticky modifier & extra terminal keys (prevent focus loss so keyboard stays open)
  terminalManager.setModifiersListener((mods) => {
    const ctrlBtn = mobileKeybar.querySelector('[data-mod="ctrl"]');
    const altBtn = mobileKeybar.querySelector('[data-mod="alt"]');
    if (ctrlBtn) {
      ctrlBtn.classList.toggle('is-active', mods.ctrl);
      ctrlBtn.setAttribute('aria-pressed', mods.ctrl ? 'true' : 'false');
    }
    if (altBtn) {
      altBtn.classList.toggle('is-active', mods.alt);
      altBtn.setAttribute('aria-pressed', mods.alt ? 'true' : 'false');
    }
  });

  mobileKeybar.addEventListener('pointerdown', (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;
    // Keep focus on xterm so the mobile soft keyboard does not collapse
    event.preventDefault();
  });

  mobileKeybar.addEventListener('click', (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;
    if (btn === keybarMoreBtn) {
      const willOpen = keybarMorePanel.hidden;
      keybarMorePanel.hidden = !willOpen;
      keybarMoreBtn.classList.toggle('is-active', willOpen);
      keybarMoreBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      terminalManager.scheduleFitActive();
      terminalManager.focusActive();
      return;
    }
    const action = btn.dataset.action;
    if (action === 'select') {
      openSelectModal();
      return;
    }
    if (action === 'copy') {
      copyTerminalSelection();
      return;
    }
    if (action === 'paste') {
      pasteClipboardToTerminal();
      return;
    }
    const mod = btn.dataset.mod;
    if (mod) {
      terminalManager.toggleModifier(mod);
      return;
    }
    const keyName = btn.dataset.key;
    if (keyName && Object.prototype.hasOwnProperty.call(SPECIAL_KEYS, keyName)) {
      const applyMods =
        keyName === 'SLASH' ||
        keyName === 'PIPE' ||
        keyName === 'TILDE' ||
        keyName === 'DASH' ||
        keyName === 'UNDERSCORE' ||
        keyName === 'COLON' ||
        keyName === 'QUOTE';
      terminalManager.sendInput(SPECIAL_KEYS[keyName], { applyModifiers: applyMods });
    }
  });

  toggleKeybarBtn.addEventListener('click', () => {
    if (!terminalManager.getActiveEntry()) return;
    state.keybarVisible = !isKeybarPreferredVisible();
    syncMobileKeybarVisibility();
    terminalManager.focusActive();
  });

  // Event Listeners — Search Bar
  toggleSearchBtn.addEventListener('click', () => {
    if (searchBar.hidden) openSearchBar();
    else closeSearchBar();
  });
  searchCloseBtn.addEventListener('click', closeSearchBar);
  searchCaseBtn.addEventListener('click', () => {
    state.searchCaseSensitive = !state.searchCaseSensitive;
    searchCaseBtn.classList.toggle('is-toggled', state.searchCaseSensitive);
    searchCaseBtn.setAttribute('aria-pressed', state.searchCaseSensitive ? 'true' : 'false');
    if (searchInput.value) {
      terminalManager.findNext(searchInput.value, { caseSensitive: state.searchCaseSensitive });
    }
    searchInput.focus();
  });
  searchInput.addEventListener('input', () => {
    if (!searchInput.value) {
      terminalManager.clearSearch();
      return;
    }
    terminalManager.findNext(searchInput.value, { caseSensitive: state.searchCaseSensitive });
  });
  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!searchInput.value) return;
      if (event.shiftKey) {
        terminalManager.findPrevious(searchInput.value, { caseSensitive: state.searchCaseSensitive });
      } else {
        terminalManager.findNext(searchInput.value, { caseSensitive: state.searchCaseSensitive });
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeSearchBar();
    }
  });
  searchPrevBtn.addEventListener('click', () => {
    if (searchInput.value) {
      terminalManager.findPrevious(searchInput.value, { caseSensitive: state.searchCaseSensitive });
    }
  });
  searchNextBtn.addEventListener('click', () => {
    if (searchInput.value) {
      terminalManager.findNext(searchInput.value, { caseSensitive: state.searchCaseSensitive });
    }
  });

  // Event Listeners — Mobile Overflow Menu
  mobileMoreBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    const willOpen = mobileMoreMenu.hidden;
    mobileMoreMenu.hidden = !willOpen;
    mobileMoreBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    mobileMoreBtn.classList.toggle('is-toggled', willOpen);
  });

  document.addEventListener('click', (event) => {
    if (!mobileMoreMenu.hidden && !mobileMoreMenu.contains(event.target) && !mobileMoreBtn.contains(event.target)) {
      closeMobileMenu();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !mobileMoreMenu.hidden) {
      closeMobileMenu();
    }
  });

  mmSearchBtn.addEventListener('click', () => {
    closeMobileMenu();
    if (searchBar.hidden) openSearchBar();
    else closeSearchBar();
  });
  mmAppearanceBtn.addEventListener('click', () => {
    closeMobileMenu();
    openAppearanceModal();
  });
  mmThemeBtn.addEventListener('click', () => {
    closeMobileMenu();
    toggleUiMode();
  });
  mmLangBtn.addEventListener('click', () => {
    closeMobileMenu();
    toggleLanguage();
  });
  mmAboutBtn.addEventListener('click', () => {
    closeMobileMenu();
    openAboutModal();
  });
  aboutBtn.addEventListener('click', openAboutModal);
  loginAboutBtn.addEventListener('click', openAboutModal);
  aboutCloseBtn.addEventListener('click', closeAboutModal);
  aboutDoneBtn.addEventListener('click', closeAboutModal);
  aboutModal.addEventListener('click', (event) => {
    if (event.target === aboutModal) closeAboutModal();
  });
  mmReconnectBtn.addEventListener('click', () => {
    closeMobileMenu();
    reconnectBtn.click();
  });
  mmFullscreenBtn.addEventListener('click', () => {
    closeMobileMenu();
    toggleFullscreen();
  });
  mmDetachBtn.addEventListener('click', () => {
    closeMobileMenu();
    detachBtn.click();
  });

  // Event Listeners — Language Switch (ID / EN)
  function toggleLanguage() {
    applyLanguage(window.NxI18n.getLang() === 'id' ? 'en' : 'id');
    saveUiPrefs();
  }
  uiLangBtn.addEventListener('click', toggleLanguage);
  loginLangBtn.addEventListener('click', toggleLanguage);

  // Event Listeners — Dark / Light Mode Toggle
  function toggleUiMode() {
    applyUiMode(state.uiMode === 'light' ? 'dark' : 'light');
    saveUiPrefs();
  }
  uiThemeBtn.addEventListener('click', toggleUiMode);
  loginThemeBtn.addEventListener('click', toggleUiMode);
  modeDarkBtn.addEventListener('click', () => {
    applyUiMode('dark');
    saveUiPrefs();
  });
  modeLightBtn.addEventListener('click', () => {
    applyUiMode('light');
    saveUiPrefs();
  });

  // Event Listeners — Appearance Modal (Font Size & Themes)
  appearanceBtn.addEventListener('click', openAppearanceModal);
  appearanceCloseBtn.addEventListener('click', closeAppearanceModal);
  appearanceDoneBtn.addEventListener('click', closeAppearanceModal);
  appearanceModal.addEventListener('click', (event) => {
    if (event.target === appearanceModal) closeAppearanceModal();
  });
  fontDecBtn.addEventListener('click', () => {
    terminalManager.adjustFontSize(-1);
    syncFontSizeLabel();
    saveUiPrefs();
  });
  fontIncBtn.addEventListener('click', () => {
    terminalManager.adjustFontSize(1);
    syncFontSizeLabel();
    saveUiPrefs();
  });
  fontResetBtn.addEventListener('click', () => {
    terminalManager.resetFontSize();
    syncFontSizeLabel();
    saveUiPrefs();
  });

  // Event Listeners — Rename Modal
  renameCloseBtn.addEventListener('click', closeRenameModal);
  renameCancelBtn.addEventListener('click', closeRenameModal);
  renameModal.addEventListener('click', (event) => {
    if (event.target === renameModal) closeRenameModal();
  });
  renameInput.addEventListener('input', () => {
    const raw = renameInput.value;
    if (/\s/.test(raw)) {
      const start = renameInput.selectionStart;
      renameInput.value = raw.replace(/\s+/g, '-');
      if (typeof start === 'number') {
        renameInput.setSelectionRange(start, start);
      }
    }
  });
  renameForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const target = state.renameTarget;
    if (!target) return;

    const newName = renameInput.value.trim().replace(/\s+/g, '-');
    if (!SESSION_NAME_RE.test(newName)) {
      setRenameError(t('invalidSessionName'));
      renameInput.focus();
      return;
    }

    if (newName === target.name) {
      closeRenameModal();
      return;
    }

    renameSubmitBtn.disabled = true;
    setRenameError('');
    try {
      if (target.mode === 'shell') {
        await window.NxApi.renameShell(target.name, newName);
        state.shells = state.shells.map((s) => (s === target.name ? newName : s));
      } else {
        await window.NxApi.renameSession(target.name, newName);
        state.sessions = state.sessions.map((s) => (s === target.name ? newName : s));
      }
      terminalManager.renameEntry(target.name, newName, target.mode);
      const activeEntry = terminalManager.getActiveEntry();
      if (activeEntry && activeEntry.mode === target.mode && activeEntry.name === newName) {
        writeActiveHash(target.mode, newName);
      }
      closeRenameModal();
      updateTopbar();
      renderSessionsList();
      setSidebarFeedback(t('renamedFeedback', { old: target.name, next: newName }));
    } catch (err) {
      if (err.status === 401) {
        closeRenameModal();
        showLoginView();
        return;
      }
      setRenameError(err.message || t('renameFailed'));
    } finally {
      renameSubmitBtn.disabled = false;
    }
  });

  // Event Listeners — Multi-line Paste Confirmation Modal
  pasteCancelBtn.addEventListener('click', closePasteConfirmModal);
  pasteConfirmModal.addEventListener('click', (event) => {
    if (event.target === pasteConfirmModal) closePasteConfirmModal();
  });
  pasteConfirmBtn.addEventListener('click', () => {
    const text = state.pendingPasteText;
    closePasteConfirmModal();
    if (text) {
      terminalManager.pasteText(text);
      showKeybarToast(t('pastedMultilineToast'), 'success');
    }
  });

  // Keyboard shortcuts: Ctrl+Shift+F opens search bar
  document.addEventListener('keydown', (event) => {
    if (
      (event.ctrlKey || event.metaKey) &&
      event.shiftKey &&
      event.key.toLowerCase() === 'f' &&
      !workspaceView.hidden &&
      terminalManager.getActiveEntry()
    ) {
      event.preventDefault();
      openSearchBar();
    }
  });

  // Auto-refresh tmux & shell lists when returning to browser tab
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !workspaceView.hidden && state.username) {
      refreshSessions();
      startNetPolling();
    } else if (document.visibilityState !== 'visible') {
      stopNetPolling();
    }
  });

  // Event Listeners — Mobile Text Selection Modal
  selectModalCloseBtn.addEventListener('click', closeSelectModal);
  selectDoneBtn.addEventListener('click', closeSelectModal);
  selectModal.addEventListener('click', (event) => {
    if (event.target === selectModal) {
      closeSelectModal();
    }
  });
  selectScopeScreenBtn.addEventListener('click', () => renderSelectModalText('screen'));
  selectScopeHistoryBtn.addEventListener('click', () => renderSelectModalText('history'));
  selectAllBtn.addEventListener('click', () => {
    const selection = window.getSelection();
    if (!selection) return;
    const range = document.createRange();
    range.selectNodeContents(selectTextContent);
    selection.removeAllRanges();
    selection.addRange(range);
  });
  selectCopyBtn.addEventListener('click', async () => {
    const selection = window.getSelection();
    let selectedText = '';
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      if (selectTextContent.contains(range.commonAncestorContainer)) {
        selectedText = selection.toString();
      }
    }
    const textToCopy = selectedText || terminalManager.getActiveBufferText(state.selectScope, 300);
    if (!textToCopy) {
      showKeybarToast(t('noTextToCopyToast'), 'error');
      return;
    }
    const ok = await copyTextToClipboard(textToCopy);
    if (ok) {
      showKeybarToast(selectedText ? t('copiedSelectedToast') : t('copiedAllToast'), 'success');
      closeSelectModal();
    } else {
      showKeybarToast(t('copyFailedMobileToast'), 'error');
    }
  });

  // Keep layout purely CSS `position: fixed; inset: 0;` on mobile (with
  // interactive-widget=resizes-content) so Android Chrome NEVER double-shrinks
  // or leaves a blank gap above the soft keyboard. Only use viewport height
  // delta to freeze PTY SIGWINCH while the soft keyboard is open.
  let lastViewportWidth = window.innerWidth;
  let baseMobileHeight = window.innerHeight;
  let lastKeyboardOpen = false;
  let viewportSettleTimer = null;

  function applyVisualViewport() {
    const mobile = isMobileViewport();
    const currentHeight = window.visualViewport
      ? Math.min(window.innerHeight, window.visualViewport.height)
      : window.innerHeight;

    const widthChanged = Math.abs(window.innerWidth - lastViewportWidth) > 2;
    if (widthChanged) {
      lastViewportWidth = window.innerWidth;
      baseMobileHeight = currentHeight;
      terminalManager.syncFontSize();
    }

    if (mobile) {
      if (currentHeight > baseMobileHeight) {
        baseMobileHeight = currentHeight;
      }
      const keyboardOpen = baseMobileHeight - currentHeight > 120;

      if (keyboardOpen) {
        terminalManager.setResizePaused(true);
        if (!lastKeyboardOpen) {
          window.requestAnimationFrame(() => {
            terminalManager.scrollToBottomActive();
          });
        }
      } else {
        if (window.scrollY !== 0 || window.scrollX !== 0) {
          window.scrollTo(0, 0);
        }
        terminalManager.setResizePaused(false);
        if (lastKeyboardOpen) {
          terminalManager.refreshActive();
        }
      }
      lastKeyboardOpen = keyboardOpen;
    } else {
      terminalManager.setResizePaused(false);
      lastKeyboardOpen = false;
    }

    // Always clear any inline positioning so CSS inset: 0 owns layout cleanly
    workspaceView.style.top = '';
    workspaceView.style.height = '';
    workspaceView.style.bottom = '';

    const showBackdrop = !state.sidebarCollapsed && mobile && !workspaceView.hidden;
    sidebarBackdrop.hidden = !showBackdrop;
    syncMobileKeybarVisibility();
  }

  function syncVisualViewport() {
    applyVisualViewport();
    if (viewportSettleTimer !== null) window.clearTimeout(viewportSettleTimer);
    viewportSettleTimer = window.setTimeout(() => {
      viewportSettleTimer = null;
      applyVisualViewport();
      if (!lastKeyboardOpen) {
        terminalManager.refreshActive();
        const entry = terminalManager.getActiveEntry();
        if (entry) {
          terminalManager.fitEntry(entry, { immediate: true, forceSend: false });
        }
      }
    }, 260);
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncVisualViewport);
    window.visualViewport.addEventListener('scroll', () => {
      if (!lastKeyboardOpen && (window.scrollY !== 0 || window.scrollX !== 0)) {
        window.scrollTo(0, 0);
      }
    });
  }
  window.addEventListener('resize', syncVisualViewport);
  window.addEventListener('orientationchange', syncVisualViewport);
  terminalPoolEl.addEventListener('focusout', () => {
    if (isMobileViewport()) {
      syncVisualViewport();
    }
  });

  fullscreenBtn.addEventListener('click', () => {
    toggleFullscreen();
  });

  reconnectBtn.addEventListener('click', () => {
    terminalManager.reconnectActive();
    updateTopbar();
  });

  detachBtn.addEventListener('click', async () => {
    const activeEntry = terminalManager.getActiveEntry();
    if (!activeEntry) return;

    if (activeEntry.mode === 'shell') {
      killModal.open(activeEntry.name, 'shell');
      return;
    }

    const detached = terminalManager.detachActive();
    if (detached) {
      writeActiveHash('', '');
      updateTopbar();
      renderSessionsList();
      setSidebarFeedback(t('detachedFeedback', { name: detached.name }));
    }
  });

  logoutBtn.addEventListener('click', async () => {
    logoutBtn.disabled = true;
    try {
      await window.NxApi.logout();
    } catch {
      // Proceed to clear local UI state regardless.
    } finally {
      logoutBtn.disabled = false;
      writeActiveHash('', '');
      showLoginView();
    }
  });

  document.addEventListener('fullscreenchange', () => {
    const active = document.fullscreenElement === workspaceView;
    if (!active) {
      state.isFullscreenFallback = false;
      if (!workspaceView.hidden) {
        setSidebarCollapsed(false);
      }
    }
    syncFullscreenButton();
  });

  // Escape exits viewport-fallback fullscreen mode when no modal is open
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.isFullscreenFallback) {
      const killDialog = document.getElementById('kill-modal');
      if (
        (killDialog && killDialog.open) ||
        (addModal && addModal.open) ||
        (selectModal && selectModal.open) ||
        (appearanceModal && appearanceModal.open) ||
        (renameModal && renameModal.open) ||
        (pasteConfirmModal && pasteConfirmModal.open) ||
        (aboutModal && aboutModal.open)
      ) {
        return;
      }
      state.isFullscreenFallback = false;
      setSidebarCollapsed(false);
      syncFullscreenButton();
    }
  });

  // Initial session check
  async function init() {
    const prefs = readUiPrefs();
    applyLanguage(prefs.lang || 'en');
    if (prefs.uiMode) {
      applyUiMode(prefs.uiMode, { syncTerminal: false });
    }
    if (prefs.termTheme) {
      terminalManager.setTheme(prefs.termTheme);
    } else if (prefs.uiMode === 'light') {
      terminalManager.setTheme('github-light');
    }
    if (typeof prefs.fontSize === 'number') {
      terminalManager.setFontSize(prefs.fontSize);
    }
    try {
      const me = await window.NxApi.getMe();
      showWorkspaceView(me.username, me.hostname);
    } catch {
      showLoginView();
    }
  }

  init();
})();
