'use strict';

const os = require('os');
const dotenv = require('dotenv');

dotenv.config();

const SESSION_NAME_RE = /^[a-zA-Z0-9_-]{1,32}$/;
const USERNAME_RE = /^[a-z_][a-z0-9_-]{0,31}$/;

function parseBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  const normalized = String(value).trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
  if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  return fallback;
}

function parsePositiveInt(value, fallback, min = 1, max = Number.MAX_SAFE_INTEGER) {
  const num = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(num) || num < min || num > max) return fallback;
  return num;
}

function parseCsvSet(value) {
  if (!value) return new Set();
  return new Set(
    String(value)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  );
}

function loadConfig(env = process.env) {
  const cookieName = String(env.SESSION_COOKIE_NAME || 'nxshell_sid').trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cookieName)) {
    throw new Error('SESSION_COOKIE_NAME contains invalid characters.');
  }

  const pamService = String(env.PAM_SERVICE || 'login').trim();
  if (!/^[a-zA-Z0-9._-]{1,64}$/.test(pamService)) {
    throw new Error('PAM_SERVICE contains invalid characters.');
  }

  const allowedOrigins = parseCsvSet(env.ALLOWED_ORIGINS);
  const normalizedOrigins = new Set();
  for (const origin of allowedOrigins) {
    try {
      normalizedOrigins.add(new URL(origin).origin);
    } catch {
      throw new Error(`Invalid URL in ALLOWED_ORIGINS: ${origin}`);
    }
  }

  const sessionTtlHours = parsePositiveInt(env.SESSION_TTL_HOURS, 12, 1, 168);

  return {
    host: String(env.HOST || '127.0.0.1').trim(),
    port: parsePositiveInt(env.PORT, 3000, 1, 65535),
    hostname: os.hostname(),
    cookieSecure: parseBoolean(env.COOKIE_SECURE, false),
    trustProxy: parseBoolean(env.TRUST_PROXY, false),
    allowedOrigins: normalizedOrigins,
    sessionCookieName: cookieName,
    sessionTtlMs: sessionTtlHours * 60 * 60 * 1000,
    pamService,
    allowRootLogin: parseBoolean(env.ALLOW_ROOT_LOGIN, false),
    allowedUsers: parseCsvSet(env.ALLOWED_USERS),
    loginRateLimitMax: parsePositiveInt(env.LOGIN_RATE_LIMIT_MAX, 5, 1, 100),
    loginRateLimitWindowMs: parsePositiveInt(env.LOGIN_RATE_LIMIT_WINDOW_MS, 10 * 60 * 1000, 1000, 24 * 60 * 60 * 1000),
    maxWsConnections: parsePositiveInt(env.MAX_WS_CONNECTIONS, 20, 1, 500),
    maxWsPerUser: parsePositiveInt(env.MAX_WS_PER_USER, 10, 1, 100),
  };
}

module.exports = {
  SESSION_NAME_RE,
  USERNAME_RE,
  loadConfig,
  parseBoolean,
  parsePositiveInt,
  parseCsvSet,
};

