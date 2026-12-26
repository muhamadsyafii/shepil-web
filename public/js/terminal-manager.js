(function (global) {
  'use strict';

  const THEMES = {
    'github-dark': {
      label: 'GitHub Dark',
      colors: {
        background: '#0d1117',
        foreground: '#e6edf3',
        cursor: '#2f81f7',
        cursorAccent: '#0d1117',
        selectionBackground: 'rgba(47, 129, 247, 0.35)',
        black: '#484f58',
        red: '#ff7b72',
        green: '#3fb950',
        yellow: '#d29922',
        blue: '#58a6ff',
        magenta: '#bc8cff',
        cyan: '#39c5cf',
        white: '#b1bac4',
        brightBlack: '#6e7681',
        brightRed: '#ffa198',
        brightGreen: '#56d364',
        brightYellow: '#e3b341',
        brightBlue: '#79c0ff',
        brightMagenta: '#d2a8ff',
        brightCyan: '#56d4dd',
        brightWhite: '#f0f6fc',
      },
    },
    'github-light': {
      label: 'GitHub Light',
      colors: {
        background: '#ffffff',
        foreground: '#1f2328',
        cursor: '#0969da',
        cursorAccent: '#ffffff',
        selectionBackground: 'rgba(9, 105, 218, 0.22)',
        black: '#24292f',
        red: '#cf222e',
        green: '#116329',
        yellow: '#4d2d00',
        blue: '#0969da',
        magenta: '#8250df',
        cyan: '#1b7c83',
        white: '#6e7781',
        brightBlack: '#57606a',
        brightRed: '#a40e26',
        brightGreen: '#1a7f37',
        brightYellow: '#633c01',
        brightBlue: '#218bff',
        brightMagenta: '#a475f9',
        brightCyan: '#3192aa',
        brightWhite: '#8c959f',
      },
    },
    'tokyo-night': {
      label: 'Tokyo Night',
      colors: {
        background: '#1a1b26',
        foreground: '#c0caf5',
        cursor: '#7aa2f7',
        cursorAccent: '#1a1b26',
        selectionBackground: 'rgba(122, 162, 247, 0.3)',
        black: '#15161e',
        red: '#f7768e',
        green: '#9ece6a',
        yellow: '#e0af68',
        blue: '#7aa2f7',
        magenta: '#bb9af7',
        cyan: '#7dcfff',
        white: '#a9b1d6',
        brightBlack: '#414868',
        brightRed: '#f7768e',
        brightGreen: '#9ece6a',
        brightYellow: '#e0af68',
        brightBlue: '#7aa2f7',
        brightMagenta: '#bb9af7',
        brightCyan: '#7dcfff',
        brightWhite: '#c0caf5',
      },
    },
    dracula: {
      label: 'Dracula',
      colors: {
        background: '#282a36',
        foreground: '#f8f8f2',
        cursor: '#bd93f9',
        cursorAccent: '#282a36',
        selectionBackground: 'rgba(189, 147, 249, 0.3)',
        black: '#21222c',
        red: '#ff5555',
        green: '#50fa7b',
        yellow: '#f1fa8c',
        blue: '#bd93f9',
        magenta: '#ff79c6',
        cyan: '#8be9fd',
        white: '#f8f8f2',
        brightBlack: '#6272a4',
        brightRed: '#ff6e6e',
        brightGreen: '#69ff94',
        brightYellow: '#ffffa5',
        brightBlue: '#d6acff',
        brightMagenta: '#ff92df',
        brightCyan: '#a4ffff',
        brightWhite: '#ffffff',
      },
    },
    monokai: {
      label: 'Monokai',
      colors: {
        background: '#272822',
        foreground: '#f8f8f2',
        cursor: '#f92672',
        cursorAccent: '#272822',
        selectionBackground: 'rgba(249, 38, 114, 0.3)',
        black: '#272822',
        red: '#f92672',
        green: '#a6e22e',
        yellow: '#f4bf75',
        blue: '#66d9ef',
        magenta: '#ae81ff',
        cyan: '#a1efe4',
        white: '#f8f8f2',
        brightBlack: '#75715e',
        brightRed: '#f92672',
        brightGreen: '#a6e22e',
        brightYellow: '#f4bf75',
        brightBlue: '#66d9ef',
        brightMagenta: '#ae81ff',
        brightCyan: '#a1efe4',
        brightWhite: '#f9f8f5',
      },
    },
  };

  const MIN_FONT_SIZE = 10;
  const MAX_FONT_SIZE = 22;
  const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 15000, 15000];
  const NO_RETRY_CODES = new Set([1000, 4001, 4002, 4003]);

  function makeKey(mode, sessionName) {
    return `${mode}:${sessionName}`;
  }

  class TerminalManager {
    constructor({ containerEl, onStatusChange, onAuthExpired, onShellExited, onScrollStateChange, onLongPressSelect }) {
      this.containerEl = containerEl;
      this.onStatusChange = onStatusChange || (() => {});
      this.onAuthExpired = onAuthExpired || (() => {});
      this.onShellExited = onShellExited || (() => {});
      this.onScrollStateChange = onScrollStateChange || (() => {});
      this.onLongPressSelect = onLongPressSelect || (() => {});

      this.entries = new Map(); // `${mode}:${sessionName}` -> entry
      this.activeKey = null;
      this.resizeRaf = null;
      this.modifiers = { ctrl: false, alt: false };
      this.onModifiersChange = null;
      this.themeId = 'github-dark';
      this.customFontSize = null; // null = responsive default (12 mobile / 13 desktop)
      this.resizePaused = false;

      this.resizeObserver = new ResizeObserver(() => {
        this.scheduleFitActive();
      });
      this.resizeObserver.observe(this.containerEl);
    }

    static getThemes() {
      return Object.entries(THEMES).map(([id, cfg]) => ({
        id,
        label: cfg.label,
        background: cfg.colors.background,
        foreground: cfg.colors.foreground,
        accent: cfg.colors.cursor,
      }));
    }

    _getPreferredFontSize() {
      if (typeof this.customFontSize === 'number') {
        return this.customFontSize;
      }
      return window.innerWidth <= 600 ? 12 : 13;
    }

    getFontSize() {
      return this._getPreferredFontSize();
    }

    setFontSize(size) {
      const clamped = Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(size)));
      this.customFontSize = clamped;
      this.syncFontSize();
      return clamped;
    }

    adjustFontSize(delta) {
      return this.setFontSize(this._getPreferredFontSize() + delta);
    }

    resetFontSize() {
      this.customFontSize = null;
      this.syncFontSize();
      return this._getPreferredFontSize();
    }

    getThemeId() {
      return this.themeId;
    }

    setTheme(themeId) {
      if (!Object.prototype.hasOwnProperty.call(THEMES, themeId)) return false;
      this.themeId = themeId;
      const colors = THEMES[themeId].colors;
      this.containerEl.style.backgroundColor = colors.background;
      for (const entry of this.entries.values()) {
        entry.term.options.theme = colors;
      }
      return true;
    }

    setModifiersListener(fn) {
      this.onModifiersChange = typeof fn === 'function' ? fn : null;
    }

    toggleModifier(mod) {
      if (mod !== 'ctrl' && mod !== 'alt') return;
      this.modifiers[mod] = !this.modifiers[mod];
      if (this.onModifiersChange) {
        this.onModifiersChange({ ...this.modifiers });
      }
    }

    clearModifiers() {
      if (!this.modifiers.ctrl && !this.modifiers.alt) return;
      this.modifiers.ctrl = false;
      this.modifiers.alt = false;
      if (this.onModifiersChange) {
        this.onModifiersChange({ ...this.modifiers });
      }
    }

    _applyModifiers(data) {
      if (!this.modifiers.ctrl && !this.modifiers.alt) {
        return data;
      }

      let out = data;
      if (this.modifiers.ctrl && out.length === 1) {
        const code = out.charCodeAt(0);
        if (code >= 97 && code <= 122) {
          out = String.fromCharCode(code - 96);
        } else if (code >= 65 && code <= 90) {
          out = String.fromCharCode(code - 64);
        } else if (code >= 91 && code <= 95) {
          out = String.fromCharCode(code - 64);
        } else if (out === ' ') {
          out = '\x00';
        }
      }

      if (this.modifiers.alt && out.length > 0) {
        out = `\x1b${out}`;
      }

      this.clearModifiers();
      return out;
    }

    sendInput(rawData, { applyModifiers = false } = {}) {
      const entry = this.getActiveEntry();
      if (!entry || !entry.ws || entry.ws.readyState !== WebSocket.OPEN) return;
      const payload = applyModifiers ? this._applyModifiers(rawData) : rawData;
      entry.ws.send(JSON.stringify({ type: 'input', data: payload }));
      entry.term.focus();
    }

    pasteText(text) {
      const entry = this.getActiveEntry();
      if (!entry || !text) return;
      if (typeof entry.term.paste === 'function') {
        entry.term.paste(text);
      } else {
        this.sendInput(text);
      }
      entry.term.focus();
    }

    findNext(query, { caseSensitive = false } = {}) {
      const entry = this.getActiveEntry();
      if (!entry || !entry.searchAddon || !query) return false;
      return entry.searchAddon.findNext(query, { caseSensitive, incremental: false });
    }

    findPrevious(query, { caseSensitive = false } = {}) {
      const entry = this.getActiveEntry();
      if (!entry || !entry.searchAddon || !query) return false;
      return entry.searchAddon.findPrevious(query, { caseSensitive, incremental: false });
    }

    clearSearch() {
      const entry = this.getActiveEntry();
      if (entry && entry.searchAddon && typeof entry.searchAddon.clearDecorations === 'function') {
        entry.searchAddon.clearDecorations();
      }
    }

    getActiveSelection() {
      const entry = this.getActiveEntry();
      if (!entry) return '';
      return entry.term.getSelection() || '';
    }

    getActiveBufferText(scope = 'screen', maxHistoryLines = 300) {
      const entry = this.getActiveEntry();
      if (!entry || !entry.term || !entry.term.buffer || !entry.term.buffer.active) {
        return '';
      }
      const buffer = entry.term.buffer.active;
      const total = buffer.length;
      if (total <= 0) return '';

      let start;
      let end;
      if (scope === 'history') {
        end = total;
        start = Math.max(0, end - maxHistoryLines);
      } else {
        start = Math.max(0, buffer.viewportY);
        end = Math.min(total, start + entry.term.rows);
      }

      const lines = [];
      for (let i = start; i < end; i += 1) {
        const line = buffer.getLine(i);
        if (!line) continue;
        const text = line.translateToString(true);
        if (line.isWrapped && lines.length > 0) {
          lines[lines.length - 1] += text;
        } else {
          lines.push(text);
        }
      }

      while (lines.length > 0 && lines[lines.length - 1].length === 0) {
        lines.pop();
      }
      return lines.join('\n');
    }

    focusActive() {
      const entry = this.getActiveEntry();
      if (entry) entry.term.focus();
    }

    setResizePaused(paused) {
      this.resizePaused = Boolean(paused);
    }

    refreshActive() {
      const entry = this.getActiveEntry();
      if (!entry) return;
      try {
        entry.term.refresh(0, Math.max(0, entry.term.rows - 1));
      } catch {
        // Ignore refresh errors.
      }
    }

    scrollToBottomActive() {
      const entry = this.getActiveEntry();
      if (!entry) return;
      if (entry.stopInertia) entry.stopInertia();
      if (entry.mode === 'tmux' && entry.tmuxScrolledUp) {
        entry.tmuxScrolledUp = false;
        this.onScrollStateChange(false);
        if (entry.ws && entry.ws.readyState === WebSocket.OPEN) {
          entry.ws.send(JSON.stringify({ type: 'scroll', direction: 'bottom' }));
        }
      }
      try {
        entry.term.scrollToBottom();
      } catch {
        // Ignore scroll errors.
      }
      entry.paneEl.scrollTop = entry.paneEl.scrollHeight;
      const viewport = entry.paneEl.querySelector('.xterm-viewport');
      if (viewport) {
        viewport.scrollTop = viewport.scrollHeight;
      }
    }

    syncFontSize() {
      const targetSize = this._getPreferredFontSize();
      for (const entry of this.entries.values()) {
        if (entry.term.options.fontSize !== targetSize) {
          entry.term.options.fontSize = targetSize;
        }
      }
      this.scheduleFitActive();
    }

    _setEntryState(entry, state) {
      entry.state = state;
      this.onStatusChange(entry.name, entry.mode, state, entry.key === this.activeKey);
    }

    _cancelReconnect(entry) {
      if (entry.reconnectTimer !== null) {
        window.clearTimeout(entry.reconnectTimer);
        entry.reconnectTimer = null;
      }
    }

    _scheduleReconnect(entry) {
      if (entry.manualClose || entry.reconnectAttempts >= RECONNECT_DELAYS_MS.length) {
        return;
      }
      this._cancelReconnect(entry);
      const delay = RECONNECT_DELAYS_MS[entry.reconnectAttempts];
      entry.reconnectAttempts += 1;
      const attemptNum = entry.reconnectAttempts;
      this._setEntryState(entry, 'connecting');
      entry.term.writeln(
        `\r\n\x1b[33m[SHEPIL] Connection lost. Reconnecting (${attemptNum}/${RECONNECT_DELAYS_MS.length})...\x1b[0m`
      );
      entry.reconnectTimer = window.setTimeout(() => {
        entry.reconnectTimer = null;
        if (!entry.manualClose && this.entries.has(entry.key)) {
          this._connect(entry);
        }
      }, delay);
    }

    _buildWsUrl(mode, sessionName, cols, rows) {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams({
        mode,
        session: sessionName,
        cols: String(cols || 80),
        rows: String(rows || 24),
      });
      return `${protocol}//${window.location.host}/ws?${params.toString()}`;
    }

    _createEntry(sessionName, mode) {
      const key = makeKey(mode, sessionName);
      const paneEl = document.createElement('div');
      paneEl.className = 'terminal-pane is-hidden';
      paneEl.dataset.session = sessionName;
      paneEl.dataset.mode = mode;
      this.containerEl.appendChild(paneEl);

      const themeColors = THEMES[this.themeId].colors;
      this.containerEl.style.backgroundColor = themeColors.background;

      const term = new window.Terminal({
        cursorBlink: true,
        fontFamily: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace',
        fontSize: this._getPreferredFontSize(),
        lineHeight: 1.25,
        scrollback: 5000,
        theme: themeColors,
      });

      const fitAddon = new window.FitAddon.FitAddon();
      term.loadAddon(fitAddon);

      let searchAddon = null;
      if (window.SearchAddon && typeof window.SearchAddon.SearchAddon === 'function') {
        searchAddon = new window.SearchAddon.SearchAddon();
        term.loadAddon(searchAddon);
      }

      if (window.WebLinksAddon && typeof window.WebLinksAddon.WebLinksAddon === 'function') {
        const webLinksAddon = new window.WebLinksAddon.WebLinksAddon((_event, uri) => {
          try {
            const parsed = new URL(uri);
            if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
              window.open(parsed.href, '_blank', 'noopener,noreferrer');
            }
          } catch {
            // Ignore malformed URLs.
          }
        });
        term.loadAddon(webLinksAddon);
      }

      term.open(paneEl);

      const entry = {
        key,
        name: sessionName,
        mode,
        paneEl,
        term,
        fitAddon,
        searchAddon,
        ws: null,
        state: 'disconnected',
        dataDisposable: null,
        manualClose: false,
        reconnectAttempts: 0,
        reconnectTimer: null,
        resizeSendTimer: null,
        lastSentCols: 0,
        lastSentRows: 0,
      };

      // Attach term.onData ONCE per session instance so reconnect never causes double-typing
      entry.dataDisposable = term.onData((data) => {
        if (entry.ws && entry.ws.readyState === WebSocket.OPEN) {
          const payload = this._applyModifiers(data);
          entry.ws.send(JSON.stringify({ type: 'input', data: payload }));
        }
      });

      this._attachTouchScroll(entry);

      this.entries.set(key, entry);
      return entry;
    }

    _attachTouchScroll(entry) {
      let touchId = null;
      let lastY = 0;
      let lastTime = 0;
      let accumPx = 0;
      let velocityY = 0; // px / ms
      let inertiaRaf = null;
      let moved = false;
      let longPressTimer = null;
      let startX = 0;
      let startY = 0;

      const cancelLongPress = () => {
        if (longPressTimer !== null) {
          window.clearTimeout(longPressTimer);
          longPressTimer = null;
        }
      };

      const sendTmuxScroll = (scrollDelta) => {
        if (!entry.ws || entry.ws.readyState !== WebSocket.OPEN) return;
        entry.ws.send(
          JSON.stringify({
            type: 'scroll',
            direction: scrollDelta < 0 ? 'up' : 'down',
            lines: Math.min(20, Math.max(1, Math.abs(scrollDelta))),
          })
        );
      };

      const stopInertia = () => {
        if (inertiaRaf !== null) {
          window.cancelAnimationFrame(inertiaRaf);
          inertiaRaf = null;
        }
      };

      entry.stopInertia = stopInertia;

      const startInertia = () => {
        stopInertia();
        if (Math.abs(velocityY) < 0.15) return;
        let prevTime = performance.now();
        let carryPx = 0;

        const step = (now) => {
          const dt = Math.min(48, Math.max(8, now - prevTime));
          prevTime = now;
          carryPx += velocityY * dt;
          velocityY *= Math.pow(0.92, dt / 16.67);

          const lineHeight = Math.max(12, Math.round(this._getPreferredFontSize() * 1.25));
          const lines = Math.trunc(carryPx / lineHeight);
          if (lines !== 0) {
            carryPx -= lines * lineHeight;
            sendTmuxScroll(-lines);
          }

          if (Math.abs(velocityY) > 0.08 && entry.ws && entry.ws.readyState === WebSocket.OPEN) {
            inertiaRaf = window.requestAnimationFrame(step);
          } else {
            inertiaRaf = null;
          }
        };

        inertiaRaf = window.requestAnimationFrame(step);
      };

      entry.paneEl.addEventListener(
        'touchstart',
        (event) => {
          stopInertia();
          cancelLongPress();
          if (event.touches.length !== 1) {
            touchId = null;
            return;
          }
          const touch = event.touches[0];
          touchId = touch.identifier;
          startX = touch.clientX;
          startY = touch.clientY;
          lastY = touch.clientY;
          lastTime = performance.now();
          accumPx = 0;
          velocityY = 0;
          moved = false;

          // Long-press (~550ms) without dragging opens native selectable text mode
          // (xterm.js renders on canvas so native browser long-press cannot select it directly)
          longPressTimer = window.setTimeout(() => {
            longPressTimer = null;
            if (touchId !== null && !moved && entry.key === this.activeKey) {
              if (navigator.vibrate) {
                try {
                  navigator.vibrate(15);
                } catch {
                  // Ignore vibration errors.
                }
              }
              this.onLongPressSelect();
            }
          }, 550);
        },
        { passive: true }
      );

      entry.paneEl.addEventListener(
        'touchmove',
        (event) => {
          if (touchId === null || event.touches.length !== 1) return;
          let touch = null;
          for (let i = 0; i < event.touches.length; i += 1) {
            if (event.touches[i].identifier === touchId) {
              touch = event.touches[i];
              break;
            }
          }
          if (!touch) return;

          if (Math.hypot(touch.clientX - startX, touch.clientY - startY) > 8) {
            cancelLongPress();
          }

          // While mobile keyboard is open (resizePaused) or in Plain Shell with native
          // scrollback, let the browser's native 120fps momentum scroll handle it!
          if (this.resizePaused) return;
          if (entry.mode !== 'tmux') return;
          if (entry.term.buffer && entry.term.buffer.active && entry.term.buffer.active.baseY > 0) {
            return;
          }

          const now = performance.now();
          const dt = Math.max(1, now - lastTime);
          const deltaY = touch.clientY - lastY;
          lastY = touch.clientY;
          lastTime = now;
          velocityY = 0.7 * (deltaY / dt) + 0.3 * velocityY;
          accumPx += deltaY;

          if (!moved && Math.abs(accumPx) < 6) return;
          moved = true;

          const lineHeight = Math.max(12, Math.round(this._getPreferredFontSize() * 1.25));
          const steps = Math.trunc(accumPx / lineHeight);
          if (steps !== 0) {
            accumPx -= steps * lineHeight;
            sendTmuxScroll(-steps);
          }

          if (event.cancelable) {
            event.preventDefault();
          }
        },
        { passive: false }
      );

      entry.paneEl.addEventListener(
        'touchend',
        () => {
          cancelLongPress();
          if (moved && entry.mode === 'tmux' && !this.resizePaused) {
            startInertia();
          }
          touchId = null;
          accumPx = 0;
          moved = false;
        },
        { passive: true }
      );

      entry.paneEl.addEventListener(
        'touchcancel',
        () => {
          cancelLongPress();
          stopInertia();
          touchId = null;
          accumPx = 0;
          velocityY = 0;
          moved = false;
        },
        { passive: true }
      );
    }

    _connect(entry) {
      if (entry.ws) {
        if (entry.ws.readyState === WebSocket.OPEN || entry.ws.readyState === WebSocket.CONNECTING) {
          return;
        }
      }

      this._cancelReconnect(entry);
      entry.manualClose = false;
      this._setEntryState(entry, 'connecting');

      const cols = entry.term.cols || 80;
      const rows = entry.term.rows || 24;
      const ws = new WebSocket(this._buildWsUrl(entry.mode, entry.name, cols, rows));
      entry.ws = ws;

      ws.addEventListener('open', () => {
        if (entry.ws !== ws) return;
        entry.reconnectAttempts = 0;
        entry.lastSentCols = 0;
        entry.lastSentRows = 0;
        this._cancelReconnect(entry);
        this._setEntryState(entry, 'connected');
        this.fitEntry(entry, { immediate: true, forceSend: true, allowWhilePaused: true });
      });

      ws.addEventListener('message', (event) => {
        if (entry.ws !== ws) return;
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'output' && typeof msg.data === 'string') {
          if (msg.replay === true) {
            entry.term.reset();
          }
          entry.term.write(msg.data);
        } else if (msg.type === 'status') {
          if (msg.state === 'connected') {
            this._setEntryState(entry, 'connected');
          } else if (msg.state === 'closed') {
            entry.manualClose = true;
            this._cancelReconnect(entry);
            this._setEntryState(entry, 'disconnected');
            if (entry.mode === 'shell') {
              this.onShellExited(entry.name);
            }
          }
        } else if (msg.type === 'scroll_state') {
          entry.tmuxScrolledUp = Boolean(msg.inMode);
          if (entry.key === this.activeKey) {
            this.onScrollStateChange(entry.tmuxScrolledUp);
          }
        } else if (msg.type === 'error' && typeof msg.message === 'string') {
          entry.term.writeln(`\r\n\x1b[31m[SHEPIL] ${msg.message}\x1b[0m`);
        }
      });

      ws.addEventListener('close', (event) => {
        if (entry.ws !== ws) return;
        entry.ws = null;

        if (event.code === 4001) {
          this._cancelReconnect(entry);
          this._setEntryState(entry, 'disconnected');
          this.onAuthExpired();
          return;
        }

        if (!entry.manualClose && !NO_RETRY_CODES.has(event.code)) {
          this._scheduleReconnect(entry);
          return;
        }

        this._setEntryState(entry, 'disconnected');
      });

      ws.addEventListener('error', () => {
        if (entry.ws !== ws) return;
        // Let the close event handle state & auto-reconnect backoff
      });
    }

    openSession(sessionName, mode = 'tmux') {
      const normalizedMode = mode === 'shell' ? 'shell' : 'tmux';
      const key = makeKey(normalizedMode, sessionName);
      let entry = this.entries.get(key);
      if (!entry) {
        entry = this._createEntry(sessionName, normalizedMode);
      }

      for (const item of this.entries.values()) {
        if (item.key === key) {
          item.paneEl.classList.remove('is-hidden');
        } else {
          item.paneEl.classList.add('is-hidden');
        }
      }

      this.activeKey = key;
      this.onScrollStateChange(Boolean(entry.tmuxScrolledUp));

      // Fit immediately BEFORE opening WebSocket so the very first tmux attach
      // uses the real screen cols/rows instead of 80x24 (prevents wrapped status bar)
      if (!this.resizePaused && this.containerEl.clientWidth > 0 && this.containerEl.clientHeight > 0) {
        try {
          entry.fitAddon.fit();
        } catch {
          // Ignore fit race.
        }
      }

      if (!entry.ws || entry.ws.readyState === WebSocket.CLOSED || entry.ws.readyState === WebSocket.CLOSING) {
        entry.reconnectAttempts = 0;
        this._connect(entry);
      } else {
        this.onStatusChange(entry.name, entry.mode, entry.state, true);
      }

      this.scheduleFitActive();
      // Do NOT auto-focus on mobile/touch screens so the Android soft keyboard
      // does not forcibly pop up the instant a session opens
      const isTouch =
        window.innerWidth <= 768 ||
        (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      if (!isTouch) {
        window.requestAnimationFrame(() => {
          entry.term.focus();
        });
      }

      return entry;
    }

    renameEntry(oldName, newName, mode = 'tmux') {
      const normalizedMode = mode === 'shell' ? 'shell' : 'tmux';
      const oldKey = makeKey(normalizedMode, oldName);
      const newKey = makeKey(normalizedMode, newName);
      const entry = this.entries.get(oldKey);
      if (!entry) return false;

      this.entries.delete(oldKey);
      entry.key = newKey;
      entry.name = newName;
      entry.paneEl.dataset.session = newName;
      this.entries.set(newKey, entry);

      if (this.activeKey === oldKey) {
        this.activeKey = newKey;
      }
      return true;
    }

    reconnectActive() {
      const entry = this.getActiveEntry();
      if (!entry) return;

      this._cancelReconnect(entry);
      entry.reconnectAttempts = 0;
      if (entry.ws) {
        entry.manualClose = true;
        try {
          entry.ws.close(1000, 'Manual reconnect');
        } catch {
          // Ignore close errors.
        }
        entry.ws = null;
      }

      this._connect(entry);
      entry.term.focus();
    }

    detachSession(sessionName, mode = 'tmux') {
      const normalizedMode = mode === 'shell' ? 'shell' : 'tmux';
      const key = makeKey(normalizedMode, sessionName);
      const entry = this.entries.get(key);
      if (!entry) return;

      entry.manualClose = true;
      this._cancelReconnect(entry);
      if (entry.stopInertia) entry.stopInertia();
      if (entry.resizeSendTimer !== null) {
        window.clearTimeout(entry.resizeSendTimer);
        entry.resizeSendTimer = null;
      }
      if (entry.ws) {
        try {
          entry.ws.close(1000, 'Detached from browser');
        } catch {
          // Ignore close errors.
        }
        entry.ws = null;
      }

      if (entry.dataDisposable) {
        entry.dataDisposable.dispose();
        entry.dataDisposable = null;
      }
      entry.term.dispose();
      entry.paneEl.remove();
      this.entries.delete(key);

      if (this.activeKey === key) {
        this.activeKey = null;
      }

      this.onStatusChange(sessionName, normalizedMode, 'idle', false);
    }

    detachActive() {
      const entry = this.getActiveEntry();
      if (!entry) return null;
      this.detachSession(entry.name, entry.mode);
      return { name: entry.name, mode: entry.mode };
    }

    getSessionState(sessionName, mode = 'tmux') {
      const entry = this.entries.get(makeKey(mode === 'shell' ? 'shell' : 'tmux', sessionName));
      return entry ? entry.state : 'idle';
    }

    getActiveEntry() {
      if (!this.activeKey) return null;
      return this.entries.get(this.activeKey) || null;
    }

    getActiveSession() {
      const entry = this.getActiveEntry();
      return entry ? entry.name : null;
    }

    listOpenShells() {
      const shells = [];
      for (const entry of this.entries.values()) {
        if (entry.mode === 'shell') {
          shells.push(entry.name);
        }
      }
      return shells;
    }

    _sendResizeNow(entry, forceSend = false) {
      if (!entry || !entry.ws || entry.ws.readyState !== WebSocket.OPEN) return;
      const cols = entry.term.cols;
      const rows = entry.term.rows;
      if (!forceSend && cols === entry.lastSentCols && rows === entry.lastSentRows) {
        return;
      }
      entry.lastSentCols = cols;
      entry.lastSentRows = rows;
      entry.ws.send(JSON.stringify({ type: 'resize', cols, rows }));
    }

    fitEntry(entry, options = false) {
      // Backwards compatible with boolean forceSend signature
      const opts = typeof options === 'boolean' ? { forceSend: options, immediate: options } : (options || {});
      const forceSend = Boolean(opts.forceSend);
      const immediate = Boolean(opts.immediate);
      const allowWhilePaused = Boolean(opts.allowWhilePaused);

      if (this.resizePaused && !allowWhilePaused) return;
      if (!entry || entry.paneEl.classList.contains('is-hidden')) return;
      if (this.containerEl.clientWidth === 0 || this.containerEl.clientHeight === 0) return;

      try {
        entry.fitAddon.fit();
      } catch {
        return;
      }

      const rows = entry.term.rows;
      try {
        entry.term.refresh(0, Math.max(0, rows - 1));
      } catch {
        // Ignore refresh race.
      }

      if (!entry.ws || entry.ws.readyState !== WebSocket.OPEN) return;

      // Debounce PTY SIGWINCH so mobile keyboard animations do not spam tmux/TUI apps
      if (immediate) {
        if (entry.resizeSendTimer !== null) {
          window.clearTimeout(entry.resizeSendTimer);
          entry.resizeSendTimer = null;
        }
        this._sendResizeNow(entry, forceSend);
        return;
      }

      if (entry.resizeSendTimer !== null) {
        window.clearTimeout(entry.resizeSendTimer);
      }
      entry.resizeSendTimer = window.setTimeout(() => {
        entry.resizeSendTimer = null;
        this._sendResizeNow(entry, forceSend);
      }, 200);
    }

    scheduleFitActive() {
      if (this.resizeRaf !== null) {
        window.cancelAnimationFrame(this.resizeRaf);
      }
      this.resizeRaf = window.requestAnimationFrame(() => {
        this.resizeRaf = null;
        const entry = this.getActiveEntry();
        if (entry) {
          this.fitEntry(entry, { forceSend: false, immediate: false });
        }
      });
    }

    disposeAll() {
      for (const entry of Array.from(this.entries.values())) {
        this.detachSession(entry.name, entry.mode);
      }
      this.activeKey = null;
    }
  }

  global.TerminalManager = TerminalManager;
})(window);
