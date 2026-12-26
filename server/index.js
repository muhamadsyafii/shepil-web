'use strict';

const http = require('http');
const path = require('path');
const express = require('express');
const { loadConfig } = require('./config');
const {
  isValidUsername,
  isValidPasswordInput,
  isInteractiveShell,
  canProcessAccessUser,
  lookupSystemUser,
  verifyPamPassword,
  LoginRateLimiter,
  SessionStore,
  buildSessionCookie,
  buildClearSessionCookie,
  createRequireAuth,
} = require('./auth');
const {
  isValidSessionName,
  listTmuxSessions,
  createTmuxSession,
  renameTmuxSession,
  killTmuxSession,
} = require('./sessions');
const { attachWebSocketServer } = require('./pty');
const { NetSpeedMonitor } = require('./netstats');

function sanitizeLogField(value, maxLen = 64) {
  return String(value ?? '-')
    .replace(/[\r\n\t\x00-\x1f\x7f]/g, '')
    .trim()
    .slice(0, maxLen) || '-';
}

function auditLog(event, fields = {}) {
  const pairs = Object.entries(fields)
    .map(([key, val]) => `${key}=${sanitizeLogField(val)}`)
    .join(' ');
  console.log(`[audit] ${event}${pairs ? ` ${pairs}` : ''}`);
}

function createApp(config, deps = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) {
    app.set('trust proxy', 1);
  }

  const sessionStore = deps.sessionStore || new SessionStore({ ttlMs: config.sessionTtlMs });
  const rateLimiter = deps.rateLimiter || new LoginRateLimiter({
    maxAttempts: config.loginRateLimitMax,
    windowMs: config.loginRateLimitWindowMs,
  });
  const authVerifier = deps.verifyPamPassword || verifyPamPassword;
  const userLookup = deps.lookupSystemUser || lookupSystemUser;
  const netMonitor = deps.netMonitor || new NetSpeedMonitor();
  const requireAuth = createRequireAuth(sessionStore, config);

  let wsController = null;

  // Baseline security headers (no external CDNs allowed)
  app.use((_req, res, next) => {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:; img-src 'self' data:; font-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    next();
  });

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(express.json({ limit: '16kb' }));

  // Serve xterm.js and addon-fit locally from node_modules (offline LAN friendly)
  const rootDir = path.resolve(__dirname, '..');
  app.use(
    '/vendor/xterm',
    express.static(path.join(rootDir, 'node_modules', '@xterm', 'xterm'), {
      fallthrough: false,
      index: false,
    })
  );
  app.use(
    '/vendor/xterm-fit',
    express.static(path.join(rootDir, 'node_modules', '@xterm', 'addon-fit'), {
      fallthrough: false,
      index: false,
    })
  );
  app.use(
    '/vendor/xterm-search',
    express.static(path.join(rootDir, 'node_modules', '@xterm', 'addon-search'), {
      fallthrough: false,
      index: false,
    })
  );
  app.use(
    '/vendor/xterm-weblinks',
    express.static(path.join(rootDir, 'node_modules', '@xterm', 'addon-web-links'), {
      fallthrough: false,
      index: false,
    })
  );

  app.post('/api/login', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

    const limitCheck = rateLimiter.check(clientIp, username);
    if (!limitCheck.allowed) {
      auditLog('login_rate_limited', { user: username || '-', ip: clientIp, retry_after: `${limitCheck.retryAfterSec}s` });
      res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
      return res.status(429).json({
        error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${limitCheck.retryAfterSec} detik.`,
      });
    }

    if (!isValidUsername(username) || !isValidPasswordInput(password)) {
      rateLimiter.recordFailure(clientIp, username);
      auditLog('login_failed', { user: username || '-', ip: clientIp, reason: 'invalid_input' });
      return res.status(400).json({ error: 'Format username atau password tidak valid.' });
    }

    if (username === 'root' && !config.allowRootLogin) {
      rateLimiter.recordFailure(clientIp, username);
      auditLog('login_failed', { user: 'root', ip: clientIp, reason: 'root_blocked' });
      return res.status(403).json({ error: 'Login sebagai root dinonaktifkan demi keamanan.' });
    }

    if (config.allowedUsers.size > 0 && !config.allowedUsers.has(username)) {
      rateLimiter.recordFailure(clientIp, username);
      auditLog('login_failed', { user: username, ip: clientIp, reason: 'user_not_allowed' });
      return res.status(403).json({ error: 'Akun ini tidak diizinkan mengakses SHEPIL.' });
    }

    let systemUser;
    try {
      systemUser = await userLookup(username);
    } catch (err) {
      console.error('[auth] Failed to lookup system user:', err.message);
      return res.status(500).json({ error: 'Gagal memeriksa akun sistem Ubuntu.' });
    }

    if (!systemUser || !isInteractiveShell(systemUser.shell)) {
      rateLimiter.recordFailure(clientIp, username);
      auditLog('login_failed', { user: username, ip: clientIp, reason: 'unknown_or_noninteractive' });
      return res.status(401).json({ error: 'Username atau password Ubuntu salah.' });
    }

    if (systemUser.uid === 0 && !config.allowRootLogin) {
      rateLimiter.recordFailure(clientIp, username);
      auditLog('login_failed', { user: username, ip: clientIp, reason: 'uid0_blocked' });
      return res.status(403).json({ error: 'Login sebagai root dinonaktifkan demi keamanan.' });
    }

    if (!canProcessAccessUser(systemUser)) {
      auditLog('login_failed', { user: username, ip: clientIp, reason: 'uid_mismatch' });
      return res.status(403).json({
        error: 'Server berjalan tanpa hak akses untuk akun tersebut (lihat dokumentasi multi-user di README.md).',
      });
    }

    const pamResult = await authVerifier({
      username: systemUser.username,
      password,
      serviceName: config.pamService,
      remoteHost: clientIp,
    });

    if (!pamResult.ok) {
      if (pamResult.reason === 'pam_unavailable' || pamResult.reason === 'pam_error') {
        console.error(`[auth] PAM error for ${systemUser.username}: reason=${pamResult.reason} code=${pamResult.code}`);
        auditLog('login_failed', { user: systemUser.username, ip: clientIp, reason: pamResult.reason });
        return res.status(500).json({
          error: 'Layanan autentikasi PAM tidak dapat memverifikasi kredensial. Periksa konfigurasi izin server.',
        });
      }
      rateLimiter.recordFailure(clientIp, username);
      auditLog('login_failed', { user: systemUser.username, ip: clientIp, reason: 'bad_password' });
      return res.status(401).json({ error: 'Username atau password Ubuntu salah.' });
    }

    rateLimiter.clear(clientIp, username);
    const session = sessionStore.create(systemUser);
    auditLog('login_success', { user: session.user.username, ip: clientIp });
    res.setHeader('Set-Cookie', buildSessionCookie(session.sid, config));
    return res.status(200).json({
      username: session.user.username,
      hostname: config.hostname,
    });
  });

  app.post('/api/logout', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const cookies = req.headers.cookie || '';
    const match = cookies
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${config.sessionCookieName}=`));

    if (match) {
      const sid = decodeURIComponent(match.slice(config.sessionCookieName.length + 1));
      const existing = sessionStore.get(sid);
      sessionStore.delete(sid);
      if (wsController) {
        wsController.closeSessionsForSid(sid);
      }
      if (existing) {
        auditLog('logout', { user: existing.user.username, ip: clientIp });
      }
    }

    res.setHeader('Set-Cookie', buildClearSessionCookie(config));
    return res.status(200).json({ ok: true });
  });

  app.get('/api/me', requireAuth, (req, res) => {
    return res.status(200).json({
      username: req.authSession.user.username,
      hostname: config.hostname,
      maxWsPerUser: config.maxWsPerUser,
    });
  });

  app.get('/api/net-stats', requireAuth, (_req, res) => {
    return res.status(200).json(netMonitor.sample());
  });

  app.get('/api/sessions', requireAuth, async (req, res) => {
    try {
      const sessions = await listTmuxSessions(req.authSession.user);
      return res.status(200).json({ sessions });
    } catch (err) {
      console.error('[sessions] Failed to list tmux sessions:', err.message);
      return res.status(500).json({ error: 'Gagal membaca daftar sesi tmux.' });
    }
  });

  app.post('/api/sessions', requireAuth, async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';

    if (!isValidSessionName(name)) {
      return res.status(400).json({
        error: 'Nama sesi tidak valid. Gunakan 1–32 karakter (huruf, angka, _, -).',
      });
    }

    try {
      const result = await createTmuxSession(req.authSession.user, name);
      return res.status(result.created ? 201 : 200).json(result);
    } catch (err) {
      console.error(`[sessions] Failed to create tmux session "${name}":`, err.message);
      return res.status(err.statusCode || 500).json({
        error: err.statusCode ? err.message : 'Gagal membuat sesi tmux baru.',
      });
    }
  });

  app.patch('/api/sessions/:name', requireAuth, async (req, res) => {
    const oldName = req.params.name;
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const newName = typeof body.newName === 'string' ? body.newName.trim() : '';

    if (!isValidSessionName(oldName) || !isValidSessionName(newName)) {
      return res.status(400).json({
        error: 'Nama sesi tidak valid. Gunakan 1–32 karakter (huruf, angka, _, -).',
      });
    }

    try {
      const result = await renameTmuxSession(req.authSession.user, oldName, newName);
      if (wsController) {
        wsController.renameClientsForUserTmuxSession(req.authSession.user.username, oldName, newName);
      }
      return res.status(200).json(result);
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 409 || err.statusCode === 400) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      console.error(`[sessions] Failed to rename tmux session "${oldName}":`, err.message);
      return res.status(500).json({ error: 'Gagal mengganti nama sesi tmux.' });
    }
  });

  app.delete('/api/sessions/:name', requireAuth, async (req, res) => {
    const name = req.params.name;
    if (!isValidSessionName(name)) {
      return res.status(400).json({
        error: 'Nama sesi tidak valid. Gunakan 1–32 karakter (huruf, angka, _, -).',
      });
    }

    try {
      await killTmuxSession(req.authSession.user, name);
      if (wsController) {
        wsController.closeClientsForUserSession(req.authSession.user.username, name);
      }
      return res.status(200).json({ ok: true, session: name });
    } catch (err) {
      if (err.statusCode === 404) {
        return res.status(404).json({ error: err.message });
      }
      console.error(`[sessions] Failed to kill tmux session "${name}":`, err.message);
      return res.status(err.statusCode || 500).json({
        error: err.statusCode ? err.message : 'Gagal menghentikan sesi tmux.',
      });
    }
  });

  app.get('/api/shells', requireAuth, (req, res) => {
    const shells = wsController ? wsController.listShellsForSid(req.authSession.sid) : [];
    return res.status(200).json({ shells });
  });

  app.patch('/api/shells/:name', requireAuth, (req, res) => {
    const oldName = req.params.name;
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const newName = typeof body.newName === 'string' ? body.newName.trim() : '';

    if (!isValidSessionName(oldName) || !isValidSessionName(newName)) {
      return res.status(400).json({
        error: 'Nama terminal tidak valid. Gunakan 1–32 karakter (huruf, angka, _, -).',
      });
    }

    if (!wsController) {
      return res.status(500).json({ error: 'Layanan WebSocket belum siap.' });
    }

    const result = wsController.renameShellForSid(req.authSession.sid, oldName, newName);
    if (!result.ok) {
      if (result.reason === 'conflict') {
        return res.status(409).json({ error: `Terminal "${newName}" sudah ada.` });
      }
      return res.status(404).json({ error: `Terminal "${oldName}" tidak ditemukan.` });
    }
    return res.status(200).json(result);
  });

  app.delete('/api/shells/:name', requireAuth, (req, res) => {
    const name = req.params.name;
    if (!isValidSessionName(name)) {
      return res.status(400).json({
        error: 'Nama terminal tidak valid. Gunakan 1–32 karakter (huruf, angka, _, -).',
      });
    }

    const closed = wsController ? wsController.closeShellForSid(req.authSession.sid, name) : false;
    if (!closed) {
      return res.status(404).json({ error: `Terminal "${name}" tidak ditemukan.` });
    }
    return res.status(200).json({ ok: true, shell: name });
  });

  app.use('/api', (_req, res) => {
    return res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
  });

  app.use(
    express.static(path.join(rootDir, 'public'), {
      setHeaders(res, filePath) {
        if (/\.(html|js|css)$/i.test(filePath)) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );

  // Error handler for malformed JSON bodies, etc.
  app.use((err, _req, res, _next) => {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Payload JSON tidak valid.' });
    }
    if (err && err.status === 404) {
      return res.status(404).send('Not Found');
    }
    console.error('[server] Unhandled error:', err);
    return res.status(500).json({ error: 'Terjadi kesalahan internal server.' });
  });

  return {
    app,
    sessionStore,
    rateLimiter,
    setWsController(ctrl) {
      wsController = ctrl;
    },
  };
}

function startServer() {
  const config = loadConfig();
  const { app, sessionStore, rateLimiter, setWsController } = createApp(config);
  const server = http.createServer(app);
  const wsController = attachWebSocketServer({ server, sessionStore, config });
  setWsController(wsController);

  server.listen(config.port, config.host, () => {
    const scheme = config.cookieSecure ? 'https' : 'http';
    console.log(`SHEPIL listening on ${scheme}://${config.host}:${config.port} (PAM service: ${config.pamService})`);
    if (config.host !== '127.0.0.1' && config.host !== '::1' && !config.cookieSecure) {
      console.warn(
        '[security] WARNING: Bound to non-loopback address without COOKIE_SECURE=true. Use HTTPS reverse proxy or Cloudflare Tunnel!'
      );
    }
  });

  function shutdown(signal) {
    console.log(`Received ${signal}, shutting down SHEPIL...`);
    wsController.closeAll();
    sessionStore.dispose();
    rateLimiter.dispose();
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

if (require.main === module) {
  startServer();
}

module.exports = { createApp, startServer };

