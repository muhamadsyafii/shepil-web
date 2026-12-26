(function (global) {
  'use strict';

  const MESSAGES = {
    id: {
      // Login
      loginSubtitle: 'Masuk dengan akun user Ubuntu',
      loginUsernameLabel: 'Username Ubuntu',
      loginUsernamePlaceholder: 'mis. ubuntu',
      loginPasswordLabel: 'Password',
      loginPasswordPlaceholder: 'Masukkan password akun',
      loginSubmit: 'Masuk',
      loginVerifying: 'Memverifikasi...',
      loginPamBadge: 'Autentikasi Linux PAM',
      loginMissingFields: 'Masukkan username dan password Ubuntu.',
      loginFailed: 'Login gagal.',
      loginExpired: 'Sesi berakhir. Silakan login kembali.',
      loginExpiredReconnect: 'Sesi login telah berakhir. Silakan masuk kembali.',
      showPassword: 'Tampilkan password',
      hidePassword: 'Sembunyikan password',

      // Sidebar
      refreshSessions: 'Refresh daftar sesi',
      addTerminal: 'Tambah Terminal',
      sectionTmux: 'Sesi tmux',
      sectionShell: 'Terminal Biasa',
      noTmuxSessions: 'Belum ada sesi tmux aktif.',
      noTmuxModal: 'Belum ada sesi tmux aktif. Buat sesi baru di bawah.',
      logout: 'Logout',
      kill: 'Kill',
      close: 'Tutup',
      rename: 'Ganti nama',
      toggleSidebar: 'Tampilkan atau sembunyikan sidebar',

      // Topbar & Status
      noActiveSession: 'Tidak ada sesi aktif',
      stateConnected: 'Terhubung',
      stateConnecting: 'Menghubungkan...',
      stateDisconnected: 'Terputus',
      stateIdle: 'Idle',
      searchTitle: 'Cari di terminal (Ctrl+Shift+F)',
      appearanceTitle: 'Tema & ukuran font',
      keybarTitle: 'Keyboard tambahan',
      reconnectTitle: 'Reconnect',
      fullscreenTitle: 'Fullscreen',
      exitFullscreenTitle: 'Exit Fullscreen',
      detachTitle: 'Detach Sesi',
      closeShellTitle: 'Tutup Terminal',
      switchToLight: 'Ganti ke mode terang',
      switchToDark: 'Ganti ke mode gelap',
      switchLanguage: 'Ganti bahasa ke English',
      menuSearch: 'Cari',
      menuAppearance: 'Tema & Font',
      menuLightMode: 'Mode Terang',
      menuDarkMode: 'Mode Gelap',
      menuLangLabel: 'Bahasa: {lang}',

      // Empty state
      emptyTitle: 'Siap terhubung',
      emptyDesc: 'Pilih sesi dari sidebar atau langsung buka terminal baru di bawah.',
      emptyTmuxDesc: 'Lihat sesi aktif atau buat sesi baru yang persisten',
      emptyShellDesc: 'Langsung buka shell Ubuntu dalam satu klik',
      emptyTipSearch: 'Ctrl+Shift+F Cari',
      emptyTipTheme: 'Dark / Light Mode',
      emptyTipKeys: 'Keyboard Tambahan',

      // Search bar
      searchPlaceholder: 'Cari di output terminal...',
      searchCaseTitle: 'Peka huruf besar/kecil',
      searchPrevTitle: 'Hasil sebelumnya (Shift+Enter)',
      searchNextTitle: 'Hasil berikutnya (Enter)',
      searchCloseTitle: 'Tutup pencarian (Esc)',

      // Keybar
      keySelect: 'Pilih',
      keySelectTitle: 'Mode pilih teks (memudahkan blok & salin teks di mobile)',
      keyCopyTitle: 'Ctrl+Shift+C — Salin teks yang dipilih di terminal',
      keyPasteTitle: 'Ctrl+Shift+V — Tempel teks dari clipboard ke terminal',
      keyCtrlCTitle: 'Ctrl+C — Hentikan proses yang sedang berjalan',
      keyCtrlDTitle: 'Ctrl+D — Keluar dari shell / EOF',
      keyCtrlZTitle: 'Ctrl+Z — Pause / suspend proses',
      keyCtrlLTitle: 'Ctrl+L — Bersihkan layar terminal',
      keyCtrlATitle: 'Ctrl+A — Pindah kursor ke awal baris',
      keyCtrlETitle: 'Ctrl+E — Pindah kursor ke akhir baris',
      keyCtrlRTitle: 'Ctrl+R — Cari riwayat perintah',
      keyTabTitle: 'Tab — Autocomplete perintah',
      keyCtrlModTitle: 'Toggle Ctrl untuk tombol berikutnya',
      keyAltModTitle: 'Toggle Alt untuk tombol berikutnya',
      keyHideTitle: 'Sembunyikan keyboard tambahan',
      keyMoreTitle: 'Tampilkan atau sembunyikan tombol lainnya',
      keyTmuxPrev: '← Win',
      keyTmuxNext: 'Win →',
      keyTmuxNew: '+ Win',
      keyTmuxPrevTitle: 'tmux: Window sebelumnya (Ctrl+B p)',
      keyTmuxNextTitle: 'tmux: Window berikutnya (Ctrl+B n)',
      keyTmuxNewTitle: 'tmux: Buat window baru (Ctrl+B c)',

      // Add terminal modal
      addModalTitle: 'Tambah Terminal',
      addModalClose: 'Tutup modal',
      choiceTmuxTitle: 'Sesi tmux',
      choiceTmuxBadge: 'Persisten',
      choiceTmuxDesc: 'Lihat daftar sesi tmux yang aktif atau buat sesi baru. Tetap hidup walau tab browser ditutup.',
      choiceShellTitle: 'Terminal Biasa',
      choiceShellBadge: 'Shell',
      choiceShellDesc: 'Buka shell Ubuntu langsung tanpa tmux. Tetap hidup saat refresh browser; berhenti saat ditutup atau Logout.',
      activeTmuxHeading: 'Sesi tmux aktif',
      refreshBtn: 'Refresh',
      openAction: 'Buka →',
      createTmuxLabel: 'Atau buat sesi tmux baru',
      createTmuxPlaceholder: 'mis. terminal-1',
      createTmuxBtn: 'Buat & Buka',
      nameHint: 'Hanya huruf, angka, -, dan _ (maks 32 karakter, spasi otomatis diubah menjadi -).',
      invalidSessionName: 'Nama sesi harus 1–32 karakter (huruf, angka, _, -).',
      createTmuxFailed: 'Gagal membuat sesi tmux.',
      loadSessionsFailed: 'Gagal memuat daftar sesi.',
      backBtn: '← Kembali',

      // Kill / Close modal
      killTmuxTitle: 'Tutup Sesi Terminal?',
      killShellTitle: 'Tutup Terminal Biasa?',
      killDescPrefix: 'Pilih tindakan untuk sesi',
      killTmuxNote: 'Detach Sesi hanya menutup tampilan di browser (proses tmux tetap berjalan). Kill Permanen menghentikan seluruh proses di dalam sesi tmux tersebut.',
      killShellNote: 'Terminal Biasa tetap hidup saat browser di-refresh. Menutup di sini akan menghentikan proses shell di tab ini.',
      cancelBtn: 'Batal',
      detachBtn: 'Detach Sesi',
      killPermanentBtn: 'Kill Permanen',
      closeTerminalBtn: 'Tutup Terminal',
      stoppingBtn: 'Menghentikan...',
      killFailedTmux: 'Gagal mematikan sesi tmux.',
      killFailedShell: 'Gagal menutup terminal biasa.',

      // Select text modal
      selectModalTitle: 'Pilih Teks Terminal',
      selectScopeScreen: 'Layar Ini',
      selectScopeHistory: 'Riwayat',
      selectHint: 'Tahan & geser teks untuk memblok.',
      selectEmpty: '(Layar terminal masih kosong)',
      selectAllBtn: 'Pilih Semua',
      copyBtn: 'Salin',
      doneBtn: 'Tutup',

      // Appearance modal
      appearanceModalTitle: 'Tampilan Terminal',
      uiModeLabel: 'Mode Tampilan',
      modeDarkBtn: 'Gelap (Dark)',
      modeLightBtn: 'Terang (Light)',
      fontSizeLabel: 'Ukuran Font',
      resetBtn: 'Reset',
      themeColorLabel: 'Tema Warna',
      finishBtn: 'Selesai',

      // Rename modal
      renameModalTitle: 'Ganti Nama Terminal',
      renameLabel: 'Nama baru',
      renamePlaceholder: 'mis. backend-api',
      saveBtn: 'Simpan',
      renameFailed: 'Gagal mengganti nama.',
      renamedFeedback: 'Nama diubah: "{old}" → "{next}".',

      // Paste confirm modal
      pasteModalTitle: 'Konfirmasi Tempel Multi-Baris',
      pasteModalDesc: 'Teks berisi {count} baris. Pastikan aman sebelum ditempel ke terminal agar perintah tidak langsung berjalan tanpa sengaja.',
      pasteConfirmBtn: 'Tempel Sekarang',

      // About modal
      aboutLink: 'Tentang',
      aboutTitle: 'Tentang SHEPIL',
      aboutTagline: 'Web multi-terminal self-hosted yang ringan untuk Ubuntu.',
      aboutFeat1Title: 'tmux + Terminal Biasa',
      aboutFeat1Desc: 'Sesi persisten saat refresh browser maupun jaringan putus',
      aboutFeat2Title: 'Autentikasi Linux PAM',
      aboutFeat2Desc: 'Addon native N-API C bawaan tanpa dependensi usang',
      aboutFeat3Title: 'Mobile & PWA Ready',
      aboutFeat3Desc: 'Scroll sentuh, keyboard tambahan, dan mode pilih teks',
      aboutFeat4Title: '100% Lokal & Offline',
      aboutFeat4Desc: 'Disajikan dari node_modules tanpa script CDN eksternal',
      aboutProductLabel: 'Produk dari',
      aboutStackLabel: 'Teknologi',
      aboutLicenseLabel: 'Lisensi',

      // Toasts & Feedback
      detachedFeedback: 'Sesi "{name}" di-detach (tmux tetap berjalan).',
      killedFeedback: 'Sesi "{name}" telah dihentikan permanen.',
      closedShellFeedback: 'Terminal "{name}" ditutup.',
      noSelectionToast: 'Belum ada teks dipilih — tekan Pilih untuk memblok di mobile.',
      copiedToast: 'Teks disalin ke clipboard.',
      copiedSelectedToast: 'Teks terpilih disalin.',
      copiedAllToast: 'Semua teks disalin.',
      noTextToCopyToast: 'Tidak ada teks untuk disalin.',
      copyFailedToast: 'Gagal menyalin teks. Gunakan salin bawaan browser.',
      copyFailedMobileToast: 'Gagal menyalin. Tahan teks lalu pilih Salin bawaan HP.',
      clipboardHttpsToast: 'Akses paste clipboard memerlukan HTTPS / localhost.',
      clipboardEmptyToast: 'Clipboard kosong.',
      clipboardDeniedToast: 'Izin clipboard ditolak — gunakan paste bawaan HP/browser.',
      pastedToast: 'Teks ditempel ke terminal.',
      pastedMultilineToast: 'Teks multi-baris ditempel.',
    },
    en: {
      // Login
      loginSubtitle: 'Sign in with your Ubuntu account',
      loginUsernameLabel: 'Ubuntu Username',
      loginUsernamePlaceholder: 'e.g. ubuntu',
      loginPasswordLabel: 'Password',
      loginPasswordPlaceholder: 'Enter account password',
      loginSubmit: 'Sign In',
      loginVerifying: 'Verifying...',
      loginPamBadge: 'Linux PAM Authentication',
      loginMissingFields: 'Enter your Ubuntu username and password.',
      loginFailed: 'Sign in failed.',
      loginExpired: 'Session expired. Please sign in again.',
      loginExpiredReconnect: 'Login session has expired. Please sign in again.',
      showPassword: 'Show password',
      hidePassword: 'Hide password',

      // Sidebar
      refreshSessions: 'Refresh session list',
      addTerminal: 'Add Terminal',
      sectionTmux: 'tmux Sessions',
      sectionShell: 'Plain Shells',
      noTmuxSessions: 'No active tmux sessions.',
      noTmuxModal: 'No active tmux sessions. Create a new one below.',
      logout: 'Logout',
      kill: 'Kill',
      close: 'Close',
      rename: 'Rename',
      toggleSidebar: 'Toggle sidebar',

      // Topbar & Status
      noActiveSession: 'No active session',
      stateConnected: 'Connected',
      stateConnecting: 'Connecting...',
      stateDisconnected: 'Disconnected',
      stateIdle: 'Idle',
      searchTitle: 'Search terminal (Ctrl+Shift+F)',
      appearanceTitle: 'Theme & font size',
      keybarTitle: 'Extra keys',
      reconnectTitle: 'Reconnect',
      fullscreenTitle: 'Fullscreen',
      exitFullscreenTitle: 'Exit Fullscreen',
      detachTitle: 'Detach Session',
      closeShellTitle: 'Close Terminal',
      switchToLight: 'Switch to light mode',
      switchToDark: 'Switch to dark mode',
      switchLanguage: 'Switch language to Bahasa Indonesia',
      menuSearch: 'Search',
      menuAppearance: 'Theme & Font',
      menuLightMode: 'Light Mode',
      menuDarkMode: 'Dark Mode',
      menuLangLabel: 'Language: {lang}',

      // Empty state
      emptyTitle: 'Ready to connect',
      emptyDesc: 'Pick a session from the sidebar or launch a new terminal below.',
      emptyTmuxDesc: 'Browse active sessions or create a persistent one',
      emptyShellDesc: 'Launch a direct Ubuntu shell in one click',
      emptyTipSearch: 'Ctrl+Shift+F Search',
      emptyTipTheme: 'Dark / Light Mode',
      emptyTipKeys: 'Extra Keys Toolbar',

      // Search bar
      searchPlaceholder: 'Search terminal output...',
      searchCaseTitle: 'Match case',
      searchPrevTitle: 'Previous match (Shift+Enter)',
      searchNextTitle: 'Next match (Enter)',
      searchCloseTitle: 'Close search (Esc)',

      // Keybar
      keySelect: 'Select',
      keySelectTitle: 'Text selection mode (easy copy on mobile)',
      keyCopyTitle: 'Ctrl+Shift+C — Copy selected terminal text',
      keyPasteTitle: 'Ctrl+Shift+V — Paste clipboard text into terminal',
      keyCtrlCTitle: 'Ctrl+C — Interrupt running process',
      keyCtrlDTitle: 'Ctrl+D — Exit shell / EOF',
      keyCtrlZTitle: 'Ctrl+Z — Pause / suspend process',
      keyCtrlLTitle: 'Ctrl+L — Clear terminal screen',
      keyCtrlATitle: 'Ctrl+A — Move cursor to start of line',
      keyCtrlETitle: 'Ctrl+E — Move cursor to end of line',
      keyCtrlRTitle: 'Ctrl+R — Search command history',
      keyTabTitle: 'Tab — Autocomplete command',
      keyCtrlModTitle: 'Toggle Ctrl for next key',
      keyAltModTitle: 'Toggle Alt for next key',
      keyHideTitle: 'Hide extra keys',
      keyMoreTitle: 'Show or hide more keys',
      keyTmuxPrev: '← Win',
      keyTmuxNext: 'Win →',
      keyTmuxNew: '+ Win',
      keyTmuxPrevTitle: 'tmux: Previous window (Ctrl+B p)',
      keyTmuxNextTitle: 'tmux: Next window (Ctrl+B n)',
      keyTmuxNewTitle: 'tmux: New window (Ctrl+B c)',

      // Add terminal modal
      addModalTitle: 'Add Terminal',
      addModalClose: 'Close modal',
      choiceTmuxTitle: 'tmux Session',
      choiceTmuxBadge: 'Persistent',
      choiceTmuxDesc: 'Browse active tmux sessions or create a new one. Stays alive even when the browser tab closes.',
      choiceShellTitle: 'Plain Shell',
      choiceShellBadge: 'Shell',
      choiceShellDesc: 'Open a direct Ubuntu shell without tmux. Survives browser refresh; stops when closed or on Logout.',
      activeTmuxHeading: 'Active tmux sessions',
      refreshBtn: 'Refresh',
      openAction: 'Open →',
      createTmuxLabel: 'Or create a new tmux session',
      createTmuxPlaceholder: 'e.g. terminal-1',
      createTmuxBtn: 'Create & Open',
      nameHint: 'Only letters, numbers, -, and _ (max 32 chars, spaces become -).',
      invalidSessionName: 'Name must be 1–32 characters (letters, numbers, _, -).',
      createTmuxFailed: 'Failed to create tmux session.',
      loadSessionsFailed: 'Failed to load sessions.',
      backBtn: '← Back',

      // Kill / Close modal
      killTmuxTitle: 'Close Terminal Session?',
      killShellTitle: 'Close Plain Shell?',
      killDescPrefix: 'Choose an action for',
      killTmuxNote: 'Detach Session only closes the view in this browser (tmux keeps running). Kill Permanently stops all processes inside that tmux session.',
      killShellNote: 'Plain Shells stay alive on browser refresh. Closing here stops the shell process in this tab.',
      cancelBtn: 'Cancel',
      detachBtn: 'Detach Session',
      killPermanentBtn: 'Kill Permanently',
      closeTerminalBtn: 'Close Terminal',
      stoppingBtn: 'Stopping...',
      killFailedTmux: 'Failed to kill tmux session.',
      killFailedShell: 'Failed to close plain shell.',

      // Select text modal
      selectModalTitle: 'Select Terminal Text',
      selectScopeScreen: 'This Screen',
      selectScopeHistory: 'History',
      selectHint: 'Long-press & drag to select text.',
      selectEmpty: '(Terminal screen is empty)',
      selectAllBtn: 'Select All',
      copyBtn: 'Copy',
      doneBtn: 'Close',

      // Appearance modal
      appearanceModalTitle: 'Terminal Appearance',
      uiModeLabel: 'Display Mode',
      modeDarkBtn: 'Dark',
      modeLightBtn: 'Light',
      fontSizeLabel: 'Font Size',
      resetBtn: 'Reset',
      themeColorLabel: 'Color Theme',
      finishBtn: 'Done',

      // Rename modal
      renameModalTitle: 'Rename Terminal',
      renameLabel: 'New name',
      renamePlaceholder: 'e.g. backend-api',
      saveBtn: 'Save',
      renameFailed: 'Failed to rename.',
      renamedFeedback: 'Renamed: "{old}" → "{next}".',

      // Paste confirm modal
      pasteModalTitle: 'Confirm Multi-line Paste',
      pasteModalDesc: 'This text has {count} lines. Review it before pasting so commands do not run unexpectedly.',
      pasteConfirmBtn: 'Paste Now',

      // About modal
      aboutLink: 'About',
      aboutTitle: 'About SHEPIL',
      aboutTagline: 'Lightweight self-hosted web multi-terminal for Ubuntu.',
      aboutFeat1Title: 'tmux + Plain Shell',
      aboutFeat1Desc: 'Persistent sessions across refresh and network drops',
      aboutFeat2Title: 'Linux PAM Auth',
      aboutFeat2Desc: 'Built-in async N-API C addon with zero legacy deps',
      aboutFeat3Title: 'Mobile & PWA Ready',
      aboutFeat3Desc: 'Touch scroll, expandable keys, and text select mode',
      aboutFeat4Title: '100% Local & Offline',
      aboutFeat4Desc: 'Served from node_modules with no external CDN scripts',
      aboutProductLabel: 'Product of',
      aboutStackLabel: 'Stack',
      aboutLicenseLabel: 'License',

      // Toasts & Feedback
      detachedFeedback: 'Detached "{name}" (tmux keeps running).',
      killedFeedback: 'Session "{name}" has been permanently killed.',
      closedShellFeedback: 'Terminal "{name}" closed.',
      noSelectionToast: 'No text selected — tap Select to highlight on mobile.',
      copiedToast: 'Copied to clipboard.',
      copiedSelectedToast: 'Selected text copied.',
      copiedAllToast: 'All text copied.',
      noTextToCopyToast: 'No text to copy.',
      copyFailedToast: 'Copy failed. Use browser copy instead.',
      copyFailedMobileToast: 'Copy failed. Long-press text and choose Copy.',
      clipboardHttpsToast: 'Clipboard paste requires HTTPS or localhost.',
      clipboardEmptyToast: 'Clipboard is empty.',
      clipboardDeniedToast: 'Clipboard permission denied — use native paste.',
      pastedToast: 'Pasted into terminal.',
      pastedMultilineToast: 'Multi-line text pasted.',
    },
  };

  let currentLang = 'en';

  function getLang() {
    return currentLang;
  }

  function setLang(lang) {
    currentLang = lang === 'en' ? 'en' : 'id';
    document.documentElement.lang = currentLang;
    return currentLang;
  }

  function t(key, vars) {
    const table = MESSAGES[currentLang] || MESSAGES.id;
    let text = Object.prototype.hasOwnProperty.call(table, key)
      ? table[key]
      : Object.prototype.hasOwnProperty.call(MESSAGES.id, key)
        ? MESSAGES.id[key]
        : key;
    if (vars && typeof vars === 'object') {
      text = text.replace(/\{(\w+)\}/g, (_match, name) =>
        Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : ''
      );
    }
    return text;
  }

  function applyDom(root = document) {
    for (const el of root.querySelectorAll('[data-i18n]')) {
      el.textContent = t(el.dataset.i18n);
    }
    for (const el of root.querySelectorAll('[data-i18n-placeholder]')) {
      el.setAttribute('placeholder', t(el.dataset.i18nPlaceholder));
    }
    for (const el of root.querySelectorAll('[data-i18n-title]')) {
      el.setAttribute('title', t(el.dataset.i18nTitle));
    }
    for (const el of root.querySelectorAll('[data-i18n-aria]')) {
      el.setAttribute('aria-label', t(el.dataset.i18nAria));
    }
  }

  global.NxI18n = {
    getLang,
    setLang,
    t,
    applyDom,
  };
})(window);

