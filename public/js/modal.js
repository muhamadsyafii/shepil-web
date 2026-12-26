(function (global) {
  'use strict';

  class KillConfirmModal {
    constructor({ onDetach, onKill }) {
      this.dialog = document.getElementById('kill-modal');
      this.titleEl = document.getElementById('kill-modal-title');
      this.sessionNameEl = document.getElementById('kill-modal-session-name');
      this.noteEl = document.getElementById('kill-modal-note');
      this.errorEl = document.getElementById('kill-modal-error');
      this.cancelBtn = document.getElementById('modal-cancel-btn');
      this.detachBtn = document.getElementById('modal-detach-btn');
      this.killBtn = document.getElementById('modal-kill-btn');

      this.onDetach = onDetach;
      this.onKill = onKill;
      this.currentSession = null;
      this.currentMode = 'tmux';
      this.busy = false;
      this.lastFocused = null;

      this._bindEvents();
    }

    _bindEvents() {
      this.cancelBtn.addEventListener('click', () => {
        if (!this.busy) this.close();
      });

      this.detachBtn.addEventListener('click', () => {
        if (this.busy || !this.currentSession) return;
        const target = this.currentSession;
        const mode = this.currentMode;
        this.close();
        this.onDetach(target, mode);
      });

      this.killBtn.addEventListener('click', async () => {
        if (this.busy || !this.currentSession) return;
        const target = this.currentSession;
        const mode = this.currentMode;
        this.setBusy(true);
        this.setError('');
        try {
          await this.onKill(target, mode);
          this.setBusy(false);
          this.close();
        } catch (err) {
          this.setBusy(false);
          this.setError(
            err && err.message
              ? err.message
              : mode === 'shell'
                ? global.NxI18n.t('killFailedShell')
                : global.NxI18n.t('killFailedTmux')
          );
        }
      });

      // Handle Esc key via native dialog cancel event
      this.dialog.addEventListener('cancel', (event) => {
        if (this.busy) {
          event.preventDefault();
          return;
        }
        this.currentSession = null;
        this.setError('');
      });

      // Close on clicking the backdrop outside .modal-card
      this.dialog.addEventListener('click', (event) => {
        if (event.target === this.dialog && !this.busy) {
          this.close();
        }
      });

      this.dialog.addEventListener('close', () => {
        if (this.lastFocused && typeof this.lastFocused.focus === 'function') {
          this.lastFocused.focus();
          this.lastFocused = null;
        }
      });
    }

    _syncCopy() {
      const t = global.NxI18n.t;
      if (this.currentMode === 'shell') {
        this.titleEl.textContent = t('killShellTitle');
        this.noteEl.textContent = t('killShellNote');
        this.detachBtn.hidden = true;
        this.killBtn.textContent = t('closeTerminalBtn');
      } else {
        this.titleEl.textContent = t('killTmuxTitle');
        this.noteEl.textContent = t('killTmuxNote');
        this.detachBtn.hidden = false;
        this.killBtn.textContent = t('killPermanentBtn');
      }
    }

    setBusy(busy) {
      this.busy = busy;
      this.cancelBtn.disabled = busy;
      this.detachBtn.disabled = busy;
      this.killBtn.disabled = busy;
      if (busy) {
        this.killBtn.textContent = global.NxI18n.t('stoppingBtn');
      } else {
        this._syncCopy();
      }
    }

    setError(message) {
      if (!message) {
        this.errorEl.textContent = '';
        this.errorEl.hidden = true;
      } else {
        this.errorEl.textContent = message;
        this.errorEl.hidden = false;
      }
    }

    open(sessionName, mode = 'tmux') {
      this.lastFocused = document.activeElement;
      this.currentSession = sessionName;
      this.currentMode = mode === 'shell' ? 'shell' : 'tmux';
      this.sessionNameEl.textContent = sessionName;
      this.setBusy(false);
      this.setError('');

      if (typeof this.dialog.showModal === 'function') {
        if (!this.dialog.open) {
          this.dialog.showModal();
        }
      } else {
        this.dialog.setAttribute('open', 'open');
      }
      this.cancelBtn.focus();
    }

    close() {
      this.currentSession = null;
      this.setError('');
      if (this.dialog.open) {
        if (typeof this.dialog.close === 'function') {
          this.dialog.close();
        } else {
          this.dialog.removeAttribute('open');
        }
      }
    }
  }

  global.KillConfirmModal = KillConfirmModal;
})(window);
