'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { execFile } = require('node:child_process');
const WebSocket = require('ws');

const { loadConfig } = require('../server/config');
const {
  isValidUsername,
  isInteractiveShell,
  LoginRateLimiter,
  SessionStore,
  buildSessionCookie,
  parseCookies,
} = require('../server/auth');
const {
  isValidSessionName,
  buildSocketArgs,
  listTmuxSessions,
  createTmuxSession,
  renameTmuxSession,
  scrollTmuxSession,
  tmuxSessionExists,
  killTmuxSession,
} = require('../server/sessions');
const {
  isValidMode,
  resolveShellLaunch,
  isAllowedOrigin,
  clampDimension,
  attachWebSocketServer,
} = require('../server/pty');
const { parseProcNetDev } = require('../server/netstats');
const { createApp } = require('../server/index');

function startTestServer(config, deps) {
  return new Promise((resolve) => {
    const { app, sessionStore, rateLimiter, setWsController } = createApp(config, deps);
    const server = http.createServer(app);
    const wsController = attachWebSocketServer({ server, sessionStore, config });
    setWsController(wsController);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        wsUrl: `ws://127.0.0.1:${addr.port}/ws`,
        hostHeader: `127.0.0.1:${addr.port}`,
        server,
        sessionStore,
        rateLimiter,
        wsController,
        close: () =>
          new Promise((done) => {
            wsController.closeAll();
            sessionStore.dispose();
            rateLimiter.dispose();
            server.close(() => done());
          }),
      });
    });
  });
}

test('validates tmux session names and Ubuntu usernames strictly', () => {
  assert.equal(isValidSessionName('dev-1_ok'), true);
  assert.equal(isValidSessionName('a'.repeat(32)), true);
  assert.equal(isValidSessionName(''), false);
  assert.equal(isValidSessionName('a'.repeat(33)), false);
  assert.equal(isValidSessionName('bad;rm -rf /'), false);
  assert.equal(isValidSessionName('has space'), false);
  assert.equal(isValidSessionName('../etc'), false);

  assert.equal(isValidUsername('ubuntu'), true);
  assert.equal(isValidUsername('_svc-1'), true);
  assert.equal(isValidUsername('Root'), false);
  assert.equal(isValidUsername('user;id'), false);
  assert.equal(isValidUsername(''), false);

  assert.equal(isInteractiveShell('/bin/bash'), true);
  assert.equal(isInteractiveShell('/usr/bin/zsh'), true);
  assert.equal(isInteractiveShell('/usr/sbin/nologin'), false);
  assert.equal(isInteractiveShell('/bin/false'), false);
});

test('config defaults bind to loopback 127.0.0.1:3000 with safe flags', () => {
  const cfg = loadConfig({});
  assert.equal(cfg.host, '127.0.0.1');
  assert.equal(cfg.port, 3000);
  assert.equal(cfg.allowRootLogin, false);
  assert.equal(cfg.cookieSecure, false);
  assert.equal(cfg.loginRateLimitMax, 5);
  assert.deepEqual(buildSocketArgs('nxshell_test_sock'), ['-L', 'nxshell_test_sock']);
  assert.throws(() => buildSocketArgs('bad;sock'));
});

test('session cookie enforces HttpOnly, SameSite=Strict, and optional Secure', () => {
  const cfgHttp = loadConfig({ COOKIE_SECURE: 'false', SESSION_COOKIE_NAME: 'nxshell_sid' });
  const cookieHttp = buildSessionCookie('a'.repeat(64), cfgHttp);
  assert.match(cookieHttp, /HttpOnly/);
  assert.match(cookieHttp, /SameSite=Strict/);
  assert.doesNotMatch(cookieHttp, /;\s*Secure/);

  const cfgHttps = loadConfig({ COOKIE_SECURE: 'true', SESSION_COOKIE_NAME: 'nxshell_sid' });
  const cookieHttps = buildSessionCookie('b'.repeat(64), cfgHttps);
  assert.match(cookieHttps, /;\s*Secure/);

  const parsed = parseCookies(`foo=bar; nxshell_sid=${'c'.repeat(64)}`);
  assert.equal(parsed.nxshell_sid, 'c'.repeat(64));

  // Sliding session expiration renews only once remaining TTL drops below 75%
  const store = new SessionStore({ ttlMs: 1000 });
  try {
    const rec = store.create({ username: 'u', uid: 1000, gid: 1000, home: '/tmp', shell: '/bin/bash' });
    assert.equal(store.touch(rec.sid).renewed, false);
    rec.expiresAt = Date.now() + 500;
    const slid = store.touch(rec.sid);
    assert.equal(slid.renewed, true);
    assert.ok(slid.record.expiresAt > Date.now() + 800);
  } finally {
    store.dispose();
  }
});

test('terminal mode validation and shell launch resolution work correctly', () => {
  assert.equal(isValidMode('tmux'), true);
  assert.equal(isValidMode('shell'), true);
  assert.equal(isValidMode('bash'), false);
  assert.equal(isValidMode(''), false);

  assert.deepEqual(resolveShellLaunch({ shell: '/bin/bash' }), { file: '/bin/bash', args: ['-l'] });
  assert.deepEqual(resolveShellLaunch({ shell: '/usr/bin/zsh' }), { file: '/usr/bin/zsh', args: ['-l'] });
  assert.deepEqual(resolveShellLaunch({ shell: '/bin/sh' }), { file: '/bin/sh', args: [] });
});

test('parseProcNetDev ignores loopback and docker bridge interfaces', () => {
  const sample = [
    'Inter-|   Receive                                                |  Transmit',
    ' face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed',
    '    lo: 10000 100 0 0 0 0 0 0 10000 100 0 0 0 0 0 0',
    'wlp45s0: 500000 500 0 0 0 0 0 0 120000 200 0 0 0 0 0 0',
    'docker0: 9999 50 0 0 0 0 0 0 8888 40 0 0 0 0 0 0',
    'vethabc1: 777 10 0 0 0 0 0 0 666 10 0 0 0 0 0 0',
  ].join('\n');

  const parsed = parseProcNetDev(sample);
  assert.equal(parsed.rxBytes, 500000);
  assert.equal(parsed.txBytes, 120000);
  assert.deepEqual(parsed.interfaces, ['wlp45s0']);
});

test('Origin validation and dimension clamping work correctly', () => {
  const cfg = loadConfig({ TRUST_PROXY: 'false', ALLOWED_ORIGINS: '' });
  assert.equal(
    isAllowedOrigin({ headers: { origin: 'http://127.0.0.1:3000', host: '127.0.0.1:3000' } }, cfg),
    true
  );
  assert.equal(
    isAllowedOrigin({ headers: { origin: 'https://evil.example', host: '127.0.0.1:3000' } }, cfg),
    false
  );
  assert.equal(isAllowedOrigin({ headers: { host: '127.0.0.1:3000' } }, cfg), false);

  const cfgAllow = loadConfig({ ALLOWED_ORIGINS: 'https://shell.example.com' });
  assert.equal(
    isAllowedOrigin({ headers: { origin: 'https://shell.example.com', host: '127.0.0.1:3000' } }, cfgAllow),
    true
  );
  assert.equal(
    isAllowedOrigin({ headers: { origin: 'http://127.0.0.1:3000', host: '127.0.0.1:3000' } }, cfgAllow),
    false
  );

  assert.equal(clampDimension(1, 2, 500, 80), 2);
  assert.equal(clampDimension(9999, 2, 500, 80), 500);
  assert.equal(clampDimension('invalid', 2, 500, 80), 80);
});

test('rate limiter blocks after max failed attempts', () => {
  const limiter = new LoginRateLimiter({ maxAttempts: 3, windowMs: 60_000 });
  try {
    assert.equal(limiter.check('10.0.0.1', 'alice').allowed, true);
    limiter.recordFailure('10.0.0.1', 'alice');
    limiter.recordFailure('10.0.0.1', 'alice');
    assert.equal(limiter.check('10.0.0.1', 'alice').allowed, true);
    limiter.recordFailure('10.0.0.1', 'alice');
    const blocked = limiter.check('10.0.0.1', 'alice');
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSec >= 1);
    assert.equal(limiter.check('10.0.0.2', 'alice').allowed, true);
  } finally {
    limiter.dispose();
  }
});

test('REST API enforces auth, root block, rate limit, logout, and serves local xterm assets', async () => {
  const uid = process.getuid();
  const gid = process.getgid();
  const config = loadConfig({
    HOST: '127.0.0.1',
    PORT: '0',
    ALLOW_ROOT_LOGIN: 'false',
    LOGIN_RATE_LIMIT_MAX: '3',
    LOGIN_RATE_LIMIT_WINDOW_MS: '60000',
  });

  const ctx = await startTestServer(config, {
    lookupSystemUser: async (username) => {
      if (username === 'testuser') {
        return { username: 'testuser', uid, gid, home: process.env.HOME || '/tmp', shell: '/bin/bash' };
      }
      if (username === 'root') {
        return { username: 'root', uid: 0, gid: 0, home: '/root', shell: '/bin/bash' };
      }
      return null;
    },
    verifyPamPassword: async ({ username, password }) => {
      if (username === 'testuser' && password === 'secret-pass') return { ok: true };
      return { ok: false, reason: 'invalid_credentials', code: 7 };
    },
  });

  try {
    // 1. Local frontend & xterm assets served without CDN
    const indexRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(indexRes.status, 200);
    const html = await indexRes.text();
    assert.match(html, /SHEPIL/);
    assert.doesNotMatch(html, /<(?:script|link)\b[^>]*\b(?:src|href)=["']https?:\/\//i);

    const xtermJsRes = await fetch(`${ctx.baseUrl}/vendor/xterm/lib/xterm.js`);
    assert.equal(xtermJsRes.status, 200);
    const fitJsRes = await fetch(`${ctx.baseUrl}/vendor/xterm-fit/lib/addon-fit.js`);
    assert.equal(fitJsRes.status, 200);
    const xtermCssRes = await fetch(`${ctx.baseUrl}/vendor/xterm/css/xterm.css`);
    assert.equal(xtermCssRes.status, 200);
    const searchJsRes = await fetch(`${ctx.baseUrl}/vendor/xterm-search/lib/addon-search.js`);
    assert.equal(searchJsRes.status, 200);
    const webLinksJsRes = await fetch(`${ctx.baseUrl}/vendor/xterm-weblinks/lib/addon-web-links.js`);
    assert.equal(webLinksJsRes.status, 200);
    const manifestRes = await fetch(`${ctx.baseUrl}/manifest.webmanifest`);
    assert.equal(manifestRes.status, 200);
    const iconRes = await fetch(`${ctx.baseUrl}/icons/icon-192.png`);
    assert.equal(iconRes.status, 200);

    // 2. Unauthenticated endpoints return 401
    assert.equal((await fetch(`${ctx.baseUrl}/api/me`)).status, 401);
    assert.equal((await fetch(`${ctx.baseUrl}/api/net-stats`)).status, 401);
    assert.equal((await fetch(`${ctx.baseUrl}/api/sessions`)).status, 401);
    assert.equal((await fetch(`${ctx.baseUrl}/api/sessions/foo`, { method: 'DELETE' })).status, 401);
    assert.equal((await fetch(`${ctx.baseUrl}/api/shells`)).status, 401);
    assert.equal((await fetch(`${ctx.baseUrl}/api/shells/shell-1`, { method: 'DELETE' })).status, 401);

    // 3. Root login blocked
    const rootRes = await fetch(`${ctx.baseUrl}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'root', password: 'any' }),
    });
    assert.equal(rootRes.status, 403);

    // 4. Valid login sets HttpOnly SameSite=Strict cookie
    const loginRes = await fetch(`${ctx.baseUrl}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'testuser', password: 'secret-pass' }),
    });
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers.get('set-cookie') || '';
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Strict/);
    const cookiePair = setCookie.split(';')[0];
    const loginBody = await loginRes.json();
    assert.equal(loginBody.username, 'testuser');

    // 5. /api/me and /api/net-stats return valid data
    const meRes = await fetch(`${ctx.baseUrl}/api/me`, { headers: { Cookie: cookiePair } });
    assert.equal(meRes.status, 200);
    assert.equal((await meRes.json()).username, 'testuser');

    const netRes = await fetch(`${ctx.baseUrl}/api/net-stats`, { headers: { Cookie: cookiePair } });
    assert.equal(netRes.status, 200);
    const netBody = await netRes.json();
    assert.equal(typeof netBody.rxBps, 'number');
    assert.equal(typeof netBody.txBps, 'number');

    // 6. Invalid session name rejected
    const badDel = await fetch(`${ctx.baseUrl}/api/sessions/bad;name`, {
      method: 'DELETE',
      headers: { Cookie: cookiePair },
    });
    assert.equal(badDel.status, 400);

    // 7. WebSocket rejects missing cookie, bad origin, and query token
    const wsNoCookie = await new Promise((resolve) => {
      const ws = new WebSocket(`${ctx.wsUrl}?session=valid_1`, {
        headers: { Origin: ctx.baseUrl },
      });
      ws.on('unexpected-response', (_req, res) => resolve(res.statusCode));
      ws.on('error', () => {});
    });
    assert.equal(wsNoCookie, 401);

    const wsBadOrigin = await new Promise((resolve) => {
      const ws = new WebSocket(`${ctx.wsUrl}?session=valid_1`, {
        headers: { Origin: 'https://evil.example', Cookie: cookiePair },
      });
      ws.on('unexpected-response', (_req, res) => resolve(res.statusCode));
      ws.on('error', () => {});
    });
    assert.equal(wsBadOrigin, 403);

    const wsQueryToken = await new Promise((resolve) => {
      const ws = new WebSocket(`${ctx.wsUrl}?session=valid_1&token=abc`, {
        headers: { Origin: ctx.baseUrl, Cookie: cookiePair },
      });
      ws.on('unexpected-response', (_req, res) => resolve(res.statusCode));
      ws.on('error', () => {});
    });
    assert.equal(wsQueryToken, 400);

    const wsInvalidMode = await new Promise((resolve) => {
      const ws = new WebSocket(`${ctx.wsUrl}?mode=invalid&session=valid_1`, {
        headers: { Origin: ctx.baseUrl, Cookie: cookiePair },
      });
      ws.on('unexpected-response', (_req, res) => resolve(res.statusCode));
      ws.on('error', () => {});
    });
    assert.equal(wsInvalidMode, 400);

    // 7b. Plain shell mode connects, echoes output, and closes cleanly without touching tmux
    const shellOutput = await new Promise((resolve, reject) => {
      const ws = new WebSocket(`${ctx.wsUrl}?mode=shell&session=shell-1&cols=80&rows=24`, {
        headers: { Origin: ctx.baseUrl, Cookie: cookiePair },
      });
      let output = '';
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error(`Timed out waiting for shell output. Got: ${output}`));
      }, 5000);
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'input', data: 'echo NXSHELL_OK_123 && exit\r' }));
      });
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString('utf8'));
        if (msg.type === 'output') {
          output += msg.data;
          if (output.includes('NXSHELL_OK_123')) {
            clearTimeout(timer);
            ws.close();
            resolve(output);
          }
        }
      });
      ws.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    assert.match(shellOutput, /NXSHELL_OK_123/);

    // 7c. Plain shell survives WS disconnect (simulating browser refresh) and replays buffer on reconnect
    await new Promise((resolve, reject) => {
      const ws1 = new WebSocket(`${ctx.wsUrl}?mode=shell&session=shell-persist&cols=80&rows=24`, {
        headers: { Origin: ctx.baseUrl, Cookie: cookiePair },
      });
      let out1 = '';
      const timer = setTimeout(() => {
        ws1.close();
        reject(new Error(`Timed out waiting for persistent shell output. Got: ${out1}`));
      }, 5000);
      ws1.on('open', () => {
        ws1.send(JSON.stringify({ type: 'input', data: 'echo PERSIST_KEEP_777\r' }));
      });
      ws1.on('message', (raw) => {
        const msg = JSON.parse(raw.toString('utf8'));
        if (msg.type === 'output') {
          out1 += msg.data;
          if (out1.includes('PERSIST_KEEP_777')) {
            clearTimeout(timer);
            ws1.close();
          }
        }
      });
      ws1.on('close', () => resolve());
      ws1.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    const shellsAfterDisconnect = await fetch(`${ctx.baseUrl}/api/shells`, {
      headers: { Cookie: cookiePair },
    });
    assert.equal(shellsAfterDisconnect.status, 200);
    assert.equal((await shellsAfterDisconnect.json()).shells.includes('shell-persist'), true);

    const replayMsg = await new Promise((resolve, reject) => {
      const ws2 = new WebSocket(`${ctx.wsUrl}?mode=shell&session=shell-persist&cols=80&rows=24`, {
        headers: { Origin: ctx.baseUrl, Cookie: cookiePair },
      });
      const timer = setTimeout(() => {
        ws2.close();
        reject(new Error('Timed out waiting for replay buffer'));
      }, 5000);
      ws2.on('message', (raw) => {
        const msg = JSON.parse(raw.toString('utf8'));
        if (msg.type === 'output' && msg.replay === true) {
          clearTimeout(timer);
          ws2.close();
          resolve(msg);
        }
      });
      ws2.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    assert.match(replayMsg.data, /PERSIST_KEEP_777/);

    // Rename plain shell and reject invalid / conflicting names
    const badRename = await fetch(`${ctx.baseUrl}/api/shells/shell-persist`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookiePair },
      body: JSON.stringify({ newName: 'bad name;' }),
    });
    assert.equal(badRename.status, 400);

    const renameOk = await fetch(`${ctx.baseUrl}/api/shells/shell-persist`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookiePair },
      body: JSON.stringify({ newName: 'api-shell' }),
    });
    assert.equal(renameOk.status, 200);
    const renamedList = await (await fetch(`${ctx.baseUrl}/api/shells`, { headers: { Cookie: cookiePair } })).json();
    assert.equal(renamedList.shells.includes('shell-persist'), false);
    assert.equal(renamedList.shells.includes('api-shell'), true);

    const closeShellRes = await fetch(`${ctx.baseUrl}/api/shells/api-shell`, {
      method: 'DELETE',
      headers: { Cookie: cookiePair },
    });
    assert.equal(closeShellRes.status, 200);
    const shellsAfterClose = await fetch(`${ctx.baseUrl}/api/shells`, {
      headers: { Cookie: cookiePair },
    });
    assert.equal((await shellsAfterClose.json()).shells.includes('api-shell'), false);

    // 8. Logout clears session
    const logoutRes = await fetch(`${ctx.baseUrl}/api/logout`, {
      method: 'POST',
      headers: { Cookie: cookiePair },
    });
    assert.equal(logoutRes.status, 200);
    assert.equal((await fetch(`${ctx.baseUrl}/api/me`, { headers: { Cookie: cookiePair } })).status, 401);

    // 9. Rate limiter triggers 429 after repeated failures (already 1 failure from root login above)
    for (let i = 0; i < 2; i += 1) {
      const failRes = await fetch(`${ctx.baseUrl}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'testuser', password: 'wrong' }),
      });
      assert.equal(failRes.status, 401);
    }
    const throttledRes = await fetch(`${ctx.baseUrl}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'testuser', password: 'wrong' }),
    });
    assert.equal(throttledRes.status, 429);
  } finally {
    await ctx.close();
  }
});

test('tmux helpers work cleanly on an isolated socket without touching user sessions', async () => {
  const socketName = `nxshell_test_${process.pid}`;
  const user = {
    username: process.env.USER || 'user',
    uid: process.getuid(),
    gid: process.getgid(),
    home: process.env.HOME || '/tmp',
    shell: '/bin/bash',
  };

  try {
    // Empty isolated server returns []
    assert.deepEqual(await listTmuxSessions(user, { socketName }), []);

    // Create two sessions sharing a prefix to verify exact '=' matching on kill
    const created1 = await createTmuxSession(user, 'alpha', { socketName });
    const created2 = await createTmuxSession(user, 'alpha2', { socketName });
    assert.equal(created1.created, true);
    assert.equal(created2.created, true);

    const dup = await createTmuxSession(user, 'alpha', { socketName });
    assert.equal(dup.created, false);

    const list = await listTmuxSessions(user, { socketName });
    assert.equal(list.includes('alpha'), true);
    assert.equal(list.includes('alpha2'), true);

    // Kill exact 'alpha' must NOT kill 'alpha2'
    await killTmuxSession(user, 'alpha', { socketName });
    assert.equal(await tmuxSessionExists(user, 'alpha', { socketName }), false);
    assert.equal(await tmuxSessionExists(user, 'alpha2', { socketName }), true);

    // Rename 'alpha2' -> 'beta', verify old name gone & new name exists
    const renamedTmux = await renameTmuxSession(user, 'alpha2', 'beta', { socketName });
    assert.equal(renamedTmux.session, 'beta');
    assert.equal(await tmuxSessionExists(user, 'alpha2', { socketName }), false);
    assert.equal(await tmuxSessionExists(user, 'beta', { socketName }), true);

    // Server-side tmux scroll handles down-when-not-in-mode safely and up enters copy-mode
    const downIdle = await scrollTmuxSession(user, 'beta', 'down', 5, { socketName });
    assert.equal(downIdle.ok, true);
    assert.equal(downIdle.inMode, false);
    const upRes = await scrollTmuxSession(user, 'beta', 'up', 5, { socketName });
    assert.equal(upRes.ok, true);
    assert.equal(upRes.inMode, true);
    await scrollTmuxSession(user, 'beta', 'down', 20, { socketName });

    await killTmuxSession(user, 'beta', { socketName });
    assert.deepEqual(await listTmuxSessions(user, { socketName }), []);
  } finally {
    // Ensure isolated test tmux server is completely removed
    await new Promise((resolve) => {
      execFile('tmux', ['-L', socketName, 'kill-server'], () => resolve());
    });
  }
});

