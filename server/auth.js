'use strict';

const crypto = require('crypto');
const path = require('path');
const { execFile } = require('child_process');
const { USERNAME_RE } = require('./config');

// Standard Linux PAM return codes (<security/pam_appl.h>)
const PAM_ERRORS = Object.freeze({
  PAM_SUCCESS: 0,
  PAM_PERM_DENIED: 6,
  PAM_AUTH_ERR: 7,
  PAM_CRED_INSUFFICIENT: 8,
  PAM_AUTHINFO_UNAVAIL: 9,
  PAM_USER_UNKNOWN: 10,
  PAM_MAXTRIES: 11,
  PAM_NEW_AUTHTOK_REQD: 12,
  PAM_ACCT_EXPIRED: 13,
  PAM_AUTHTOK_EXPIRED: 27,
});

let pamAddon = null;
function getPamAddon() {
  if (!pamAddon) {
    pamAddon = require(path.join(__dirname, '..', 'build', 'Release', 'pam_auth.node'));
  }
  return pamAddon;
}

const NON_INTERACTIVE_SHELLS = new Set([
  '/usr/sbin/nologin',
  '/sbin/nologin',
  '/bin/false',
  '/usr/bin/false',
  '/dev/null',
  '',
]);

const MAX_PASSWORD_LENGTH = 256;

function isValidUsername(username) {
  return typeof username === 'string' && USERNAME_RE.test(username);
}

function execFileAsync(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      {
        timeout: 5000,
        maxBuffer: 1024 * 1024,
        ...options,
      },
      (err, stdout, stderr) => {
        if (err) {
          err.stdout = stdout;
          err.stderr = stderr;
          return reject(err);
        }
        return resolve({ stdout, stderr });
      }
    );
  });
}

async function lookupSystemUser(username) {
  if (!isValidUsername(username)) {
    return null;
  }

  let stdout;
  try {
    ({ stdout } = await execFileAsync('getent', ['passwd', username]));
  } catch (err) {
    if (err.code === 2) return null;
    throw err;
  }

  const line = stdout.trim().split('\n')[0];
  if (!line) return null;

  const parts = line.split(':');
  if (parts.length < 7) return null;

  const [name, , uidStr, gidStr, , home, shell] = parts;
  const uid = Number.parseInt(uidStr, 10);
  const gid = Number.parseInt(gidStr, 10);

  if (!Number.isInteger(uid) || !Number.isInteger(gid)) {
    return null;
  }

  return {
    username: name,
    uid,
    gid,
    home: home || '/',
    shell: shell || '/bin/bash',
  };
}

function isInteractiveShell(shell) {
  return !NON_INTERACTIVE_SHELLS.has(String(shell || '').trim());
}

function canProcessAccessUser(user) {
  if (typeof process.getuid !== 'function') return true;
  const currentUid = process.getuid();
  return currentUid === 0 || currentUid === user.uid;
}

async function verifyPamPassword({ username, password, serviceName, remoteHost = '' }) {
  try {
    const result = await getPamAddon().authenticate(serviceName, username, password, remoteHost || '');
    if (result && result.ok) {
      return { ok: true };
    }
    const code = result && typeof result.code === 'number' ? result.code : null;
    if (
      code === PAM_ERRORS.PAM_AUTH_ERR ||
      code === PAM_ERRORS.PAM_USER_UNKNOWN ||
      code === PAM_ERRORS.PAM_MAXTRIES ||
      code === PAM_ERRORS.PAM_ACCT_EXPIRED ||
      code === PAM_ERRORS.PAM_AUTHTOK_EXPIRED ||
      code === PAM_ERRORS.PAM_NEW_AUTHTOK_REQD
    ) {
      return { ok: false, reason: 'invalid_credentials', code };
    }
    if (
      code === PAM_ERRORS.PAM_PERM_DENIED ||
      code === PAM_ERRORS.PAM_CRED_INSUFFICIENT ||
      code === PAM_ERRORS.PAM_AUTHINFO_UNAVAIL
    ) {
      return { ok: false, reason: 'pam_unavailable', code };
    }
    return { ok: false, reason: 'pam_error', code };
  } catch (err) {
    return { ok: false, reason: 'pam_error', code: null, message: err && err.message };
  }
}

class LoginRateLimiter {
  constructor({ maxAttempts, windowMs }) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowMs;
    this.entries = new Map();
    this.cleanupTimer = setInterval(() => this.cleanup(), Math.min(windowMs, 60 * 1000));
    this.cleanupTimer.unref();
  }

  _prune(key, now) {
    const list = this.entries.get(key);
    if (!list) return [];
    const cutoff = now - this.windowMs;
    const active = list.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      this.entries.delete(key);
    } else {
      this.entries.set(key, active);
    }
    return active;
  }

  _keys(ip, username) {
    const safeIp = String(ip || 'unknown').slice(0, 128);
    const keys = [`ip:${safeIp}`];
    if (username) {
      keys.push(`ip_user:${safeIp}:${String(username).toLowerCase()}`);
    }
    return keys;
  }

  check(ip, username) {
    const now = Date.now();
    for (const key of this._keys(ip, username)) {
      const active = this._prune(key, now);
      if (active.length >= this.maxAttempts) {
        const retryAfterMs = Math.max(1000, this.windowMs - (now - active[0]));
        return {
          allowed: false,
          retryAfterSec: Math.ceil(retryAfterMs / 1000),
        };
      }
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  recordFailure(ip, username) {
    const now = Date.now();
    for (const key of this._keys(ip, username)) {
      const active = this._prune(key, now);
      active.push(now);
      this.entries.set(key, active);
    }
  }

  clear(ip, username) {
    const safeIp = String(ip || 'unknown').slice(0, 128);
    if (username) {
      this.entries.delete(`ip_user:${safeIp}:${String(username).toLowerCase()}`);
    }
  }

  cleanup() {
    const now = Date.now();
    for (const key of this.entries.keys()) {
      this._prune(key, now);
    }
  }

  dispose() {
    clearInterval(this.cleanupTimer);
  }
}

class SessionStore {
  constructor({ ttlMs }) {
    this.ttlMs = ttlMs;
    this.sessions = new Map();
    this.cleanupTimer = setInterval(() => this.cleanup(), 5 * 60 * 1000);
    this.cleanupTimer.unref();
  }

  create(user) {
    const sid = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    const record = {
      sid,
      user: {
        username: user.username,
        uid: user.uid,
        gid: user.gid,
        home: user.home,
        shell: user.shell,
      },
      createdAt: now,
      lastActivityAt: now,
      expiresAt: now + this.ttlMs,
    };
    this.sessions.set(sid, record);
    return record;
  }

  touch(sid) {
    const record = this.get(sid);
    if (!record) return { renewed: false, record: null };
    const now = Date.now();
    record.lastActivityAt = now;
    // Slide expiration once 25% of TTL has elapsed (avoids spamming Set-Cookie on every poll)
    const remaining = record.expiresAt - now;
    if (remaining < this.ttlMs * 0.75) {
      record.expiresAt = now + this.ttlMs;
      return { renewed: true, record };
    }
    return { renewed: false, record };
  }

  get(sid) {
    if (!sid || typeof sid !== 'string') return null;
    const record = this.sessions.get(sid);
    if (!record) return null;
    if (Date.now() >= record.expiresAt) {
      this.sessions.delete(sid);
      return null;
    }
    return record;
  }

  delete(sid) {
    if (!sid) return false;
    return this.sessions.delete(sid);
  }

  cleanup() {
    const now = Date.now();
    for (const [sid, record] of this.sessions.entries()) {
      if (now >= record.expiresAt) {
        this.sessions.delete(sid);
      }
    }
  }

  dispose() {
    clearInterval(this.cleanupTimer);
    this.sessions.clear();
  }
}

function parseCookies(cookieHeader) {
  const result = Object.create(null);
  if (!cookieHeader || typeof cookieHeader !== 'string') return result;

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = pair.slice(0, eqIndex).trim();
    const rawValue = pair.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawValue);
    } catch {
      result[key] = rawValue;
    }
  }
  return result;
}

function buildSessionCookie(sid, config) {
  const maxAgeSec = Math.floor(config.sessionTtlMs / 1000);
  const parts = [
    `${config.sessionCookieName}=${encodeURIComponent(sid)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSec}`,
  ];
  if (config.cookieSecure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function buildClearSessionCookie(config) {
  const parts = [
    `${config.sessionCookieName}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=0',
  ];
  if (config.cookieSecure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function getSessionFromRequest(req, sessionStore, config) {
  const cookies = parseCookies(req.headers.cookie);
  const sid = cookies[config.sessionCookieName];
  if (!sid || !/^[a-f0-9]{64}$/.test(sid)) {
    return null;
  }
  return sessionStore.get(sid);
}

function createRequireAuth(sessionStore, config) {
  return function requireAuth(req, res, next) {
    const session = getSessionFromRequest(req, sessionStore, config);
    if (!session) {
      return res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir. Silakan login kembali.' });
    }
    const touched = sessionStore.touch(session.sid);
    if (touched.renewed) {
      res.setHeader('Set-Cookie', buildSessionCookie(session.sid, config));
    }
    req.authSession = session;
    return next();
  };
}

function isValidPasswordInput(password) {
  return typeof password === 'string' && password.length > 0 && password.length <= MAX_PASSWORD_LENGTH;
}

module.exports = {
  MAX_PASSWORD_LENGTH,
  isValidUsername,
  isValidPasswordInput,
  isInteractiveShell,
  canProcessAccessUser,
  lookupSystemUser,
  verifyPamPassword,
  LoginRateLimiter,
  SessionStore,
  parseCookies,
  buildSessionCookie,
  buildClearSessionCookie,
  getSessionFromRequest,
  createRequireAuth,
};

