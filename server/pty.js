'use strict';

const path = require('path');
const { WebSocketServer, WebSocket } = require('ws');
const pty = require('node-pty');
const { getSessionFromRequest, canProcessAccessUser } = require('./auth');
const { isValidSessionName, buildUserEnv, scrollTmuxSession } = require('./sessions');

const MIN_COLS = 2;
const MAX_COLS = 500;
const MIN_ROWS = 2;
const MAX_ROWS = 200;
const HEARTBEAT_INTERVAL_MS = 30 * 1000;
const MAX_MESSAGE_BYTES = 128 * 1024;
const MAX_SHELL_BUFFER_BYTES = 256 * 1024;
const ALLOWED_MODES = new Set(['tmux', 'shell']);
const LOGIN_FLAG_SHELLS = new Set(['bash', 'zsh', 'fish', 'ksh', 'mksh']);

function appendBoundedBuffer(current, chunk, maxBytes = MAX_SHELL_BUFFER_BYTES) {
  const combined = current + chunk;
  if (Buffer.byteLength(combined, 'utf8') <= maxBytes) {
    return combined;
  }
  // Trim from the front roughly to maxBytes without breaking too many bytes
  const targetChars = Math.floor(maxBytes * 0.85);
  return combined.length > targetChars ? combined.slice(combined.length - targetChars) : combined;
}

function isValidMode(mode) {
  return typeof mode === 'string' && ALLOWED_MODES.has(mode);
}

function resolveShellLaunch(user) {
  const shellPath = user.shell || '/bin/bash';
  const baseName = path.basename(shellPath);
  const args = LOGIN_FLAG_SHELLS.has(baseName) ? ['-l'] : [];
  return { file: shellPath, args };
}

function clampDimension(value, min, max, fallback) {
  const num = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function getEffectiveHost(req, trustProxy) {
  if (trustProxy && req.headers['x-forwarded-host']) {
    const forwarded = String(req.headers['x-forwarded-host']).split(',')[0].trim();
    if (forwarded) return forwarded.toLowerCase();
  }
  return String(req.headers.host || '').trim().toLowerCase();
}

function isAllowedOrigin(req, config) {
  const originHeader = req.headers.origin;
  if (!originHeader || typeof originHeader !== 'string') {
    return false;
  }

  let parsedOrigin;
  try {
    parsedOrigin = new URL(originHeader);
  } catch {
    return false;
  }

  if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
    return false;
  }

  if (config.allowedOrigins.size > 0) {
    return config.allowedOrigins.has(parsedOrigin.origin);
  }

  const effectiveHost = getEffectiveHost(req, config.trustProxy);
  if (!effectiveHost) {
    return false;
  }

  return parsedOrigin.host.toLowerCase() === effectiveHost;
}

function rejectUpgrade(socket, statusCode, statusText) {
  if (socket.destroyed) return;
  socket.write(
    `HTTP/1.1 ${statusCode} ${statusText}\r\n` +
      'Content-Type: text/plain; charset=utf-8\r\n' +
      'Connection: close\r\n\r\n' +
      `${statusText}\n`
  );
  socket.destroy();
}

function sendJson(ws, payload) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function attachWebSocketServer({ server, sessionStore, config }) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_MESSAGE_BYTES,
  });

  // Track active connections for limits, logout teardown, and session kill cleanup
  const clientsBySid = new Map();
  const countByUser = new Map();
  const allClients = new Set();

  // Persistent-in-RAM plain shell PTY pool scoped strictly per auth session (sid)
  // key: `${sid}:${sessionName}`
  const shellPool = new Map();

  function makeShellKey(sid, sessionName) {
    return `${sid}:${sessionName}`;
  }

  function countShellsForSid(sid) {
    let count = 0;
    for (const rec of shellPool.values()) {
      if (rec.sid === sid && !rec.exited) count += 1;
    }
    return count;
  }

  function listShellsForSid(sid) {
    const names = [];
    for (const rec of shellPool.values()) {
      if (rec.sid === sid && !rec.exited) {
        names.push(rec.sessionName);
      }
    }
    return names;
  }

  function destroyShellRecord(rec) {
    if (!rec || rec.exited) return false;
    rec.exited = true;
    shellPool.delete(rec.key);

    if (rec.activeWs) {
      const ws = rec.activeWs;
      rec.activeWs = null;
      sendJson(ws, { type: 'status', state: 'closed', mode: 'shell', reason: 'closed' });
      try {
        ws.close(1000, 'Shell closed');
      } catch {
        ws.terminate();
      }
    }

    if (rec.ptyProcess) {
      try {
        rec.ptyProcess.kill();
      } catch {
        // Ignore if already exited.
      }
      rec.ptyProcess = null;
    }
    return true;
  }

  function closeShellForSid(sid, sessionName) {
    const rec = shellPool.get(makeShellKey(sid, sessionName));
    if (!rec) return false;
    return destroyShellRecord(rec);
  }

  function renameShellForSid(sid, oldName, newName) {
    const oldKey = makeShellKey(sid, oldName);
    const rec = shellPool.get(oldKey);
    if (!rec || rec.exited) {
      return { ok: false, reason: 'not_found' };
    }
    if (oldName === newName) {
      return { ok: true, oldName, shell: newName };
    }
    const newKey = makeShellKey(sid, newName);
    if (shellPool.has(newKey)) {
      return { ok: false, reason: 'conflict' };
    }
    shellPool.delete(oldKey);
    rec.key = newKey;
    rec.sessionName = newName;
    shellPool.set(newKey, rec);

    for (const entry of allClients) {
      if (entry.sid === sid && entry.mode === 'shell' && entry.sessionName === oldName) {
        entry.sessionName = newName;
      }
    }
    return { ok: true, oldName, shell: newName };
  }

  function renameClientsForUserTmuxSession(username, oldName, newName) {
    for (const entry of allClients) {
      if (entry.mode === 'tmux' && entry.username === username && entry.sessionName === oldName) {
        entry.sessionName = newName;
      }
    }
  }

  function destroyShellsForSid(sid) {
    for (const rec of Array.from(shellPool.values())) {
      if (rec.sid === sid) {
        destroyShellRecord(rec);
      }
    }
  }

  function registerClient(entry) {
    allClients.add(entry);

    let sidSet = clientsBySid.get(entry.sid);
    if (!sidSet) {
      sidSet = new Set();
      clientsBySid.set(entry.sid, sidSet);
    }
    sidSet.add(entry);

    countByUser.set(entry.username, (countByUser.get(entry.username) || 0) + 1);
  }

  function unregisterClient(entry) {
    if (!allClients.has(entry)) return;
    allClients.delete(entry);

    const sidSet = clientsBySid.get(entry.sid);
    if (sidSet) {
      sidSet.delete(entry);
      if (sidSet.size === 0) clientsBySid.delete(entry.sid);
    }

    const nextCount = (countByUser.get(entry.username) || 1) - 1;
    if (nextCount <= 0) {
      countByUser.delete(entry.username);
    } else {
      countByUser.set(entry.username, nextCount);
    }
  }

  function cleanupEntry(entry) {
    if (entry.cleaned) return;
    entry.cleaned = true;
    unregisterClient(entry);

    if (entry.mode === 'shell') {
      // Detach WS only; keep plain shell PTY alive in RAM across browser refresh
      if (entry.shellRecord && entry.shellRecord.activeWs === entry.ws) {
        entry.shellRecord.activeWs = null;
        entry.shellRecord.lastActiveAt = Date.now();
      }
      entry.shellRecord = null;
      entry.ptyProcess = null;
      return;
    }

    if (entry.ptyProcess) {
      try {
        // Kills only the local tmux client PTY; the tmux session keeps running.
        entry.ptyProcess.kill();
      } catch {
        // Ignore if already exited.
      }
      entry.ptyProcess = null;
    }
  }

  function closeSessionsForSid(sid, code = 4001, reason = 'Logged out') {
    const sidSet = clientsBySid.get(sid);
    if (sidSet) {
      for (const entry of Array.from(sidSet)) {
        try {
          entry.ws.close(code, reason);
        } catch {
          entry.ws.terminate();
        }
        cleanupEntry(entry);
      }
    }
    // Logout explicitly terminates plain shells belonging to that login session (tmux stays alive)
    destroyShellsForSid(sid);
  }

  function closeClientsForUserSession(username, sessionName, code = 4002, reason = 'Session killed') {
    for (const entry of Array.from(allClients)) {
      if (entry.mode === 'tmux' && entry.username === username && entry.sessionName === sessionName) {
        sendJson(entry.ws, { type: 'status', state: 'closed', mode: 'tmux', reason: 'killed' });
        try {
          entry.ws.close(code, reason);
        } catch {
          entry.ws.terminate();
        }
        cleanupEntry(entry);
      }
    }
  }

  function handleUpgrade(req, socket, head) {
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      return rejectUpgrade(socket, 400, 'Bad Request');
    }

    if (url.pathname !== '/ws') {
      return rejectUpgrade(socket, 404, 'Not Found');
    }

    // Refuse query-string tokens explicitly
    if (url.searchParams.has('token')) {
      return rejectUpgrade(socket, 400, 'Token query parameter is not allowed');
    }

    if (!isAllowedOrigin(req, config)) {
      return rejectUpgrade(socket, 403, 'Forbidden Origin');
    }

    const authSession = getSessionFromRequest(req, sessionStore, config);
    if (!authSession) {
      return rejectUpgrade(socket, 401, 'Unauthorized');
    }

    const mode = url.searchParams.get('mode') || 'tmux';
    if (!isValidMode(mode)) {
      return rejectUpgrade(socket, 400, 'Invalid terminal mode');
    }

    const sessionName = url.searchParams.get('session') || '';
    if (!isValidSessionName(sessionName)) {
      return rejectUpgrade(socket, 400, 'Invalid session name');
    }

    const user = authSession.user;
    if (!canProcessAccessUser(user)) {
      return rejectUpgrade(socket, 403, 'Forbidden User Context');
    }

    if (allClients.size >= config.maxWsConnections) {
      return rejectUpgrade(socket, 429, 'Too Many Connections');
    }

    const userConnections = countByUser.get(user.username) || 0;
    if (userConnections >= config.maxWsPerUser) {
      return rejectUpgrade(socket, 429, 'Too Many Connections For User');
    }

    const initialCols = clampDimension(url.searchParams.get('cols'), MIN_COLS, MAX_COLS, 80);
    const initialRows = clampDimension(url.searchParams.get('rows'), MIN_ROWS, MAX_ROWS, 24);

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req, {
        authSession,
        mode,
        sessionName,
        initialCols,
        initialRows,
      });
    });
  }

  wss.on('connection', (ws, _req, ctx) => {
    const { authSession, mode, sessionName, initialCols, initialRows } = ctx;
    const { sid, user } = authSession;

    const entry = {
      ws,
      sid,
      mode,
      username: user.username,
      sessionName,
      ptyProcess: null,
      shellRecord: null,
      isAlive: true,
      cleaned: false,
    };

    registerClient(entry);

    ws.on('pong', () => {
      entry.isAlive = true;
    });

    const ptyOptions = {
      name: 'xterm-256color',
      cols: initialCols,
      rows: initialRows,
      cwd: user.home || '/',
      env: buildUserEnv(user, { TERM: 'xterm-256color' }),
    };

    if (typeof process.getuid === 'function' && process.getuid() === 0 && user.uid !== 0) {
      ptyOptions.uid = user.uid;
      ptyOptions.gid = user.gid;
    }

    if (mode === 'shell') {
      const shellKey = makeShellKey(sid, sessionName);
      let shellRecord = shellPool.get(shellKey);

      if (shellRecord && !shellRecord.exited && shellRecord.ptyProcess) {
        // Replace previous WS cleanly (e.g. browser refresh) without killing the shell PTY
        if (shellRecord.activeWs && shellRecord.activeWs !== ws) {
          const prevWs = shellRecord.activeWs;
          shellRecord.activeWs = null;
          try {
            prevWs.close(4003, 'Replaced by newer connection');
          } catch {
            prevWs.terminate();
          }
        }
        shellRecord.activeWs = ws;
        shellRecord.lastActiveAt = Date.now();
        entry.shellRecord = shellRecord;
        entry.ptyProcess = shellRecord.ptyProcess;

        try {
          shellRecord.ptyProcess.resize(initialCols, initialRows);
        } catch {
          // Ignore resize race.
        }

        sendJson(ws, { type: 'status', state: 'connected', mode: 'shell', session: sessionName });
        if (shellRecord.buffer) {
          sendJson(ws, { type: 'output', data: shellRecord.buffer, replay: true });
        }
      } else {
        if (countShellsForSid(sid) >= config.maxWsPerUser) {
          sendJson(ws, { type: 'error', message: 'Batas maksimum Terminal Biasa aktif telah tercapai.' });
          cleanupEntry(entry);
          ws.close(1013, 'Too many shell sessions');
          return;
        }

        const launch = resolveShellLaunch(user);
        let ptyProcess;
        try {
          ptyProcess = pty.spawn(launch.file, launch.args, ptyOptions);
        } catch (err) {
          console.error(`[ws] Failed to spawn shell PTY for ${user.username}/${sessionName}:`, err.message);
          sendJson(ws, { type: 'error', message: 'Gagal menjalankan terminal shell.' });
          cleanupEntry(entry);
          ws.close(1011, 'PTY spawn failed');
          return;
        }

        shellRecord = {
          key: shellKey,
          sid,
          username: user.username,
          sessionName,
          ptyProcess,
          buffer: '',
          activeWs: ws,
          createdAt: Date.now(),
          lastActiveAt: Date.now(),
          exited: false,
        };
        shellPool.set(shellKey, shellRecord);
        entry.shellRecord = shellRecord;
        entry.ptyProcess = ptyProcess;

        sendJson(ws, { type: 'status', state: 'connected', mode: 'shell', session: sessionName });

        ptyProcess.onData((data) => {
          if (shellRecord.exited) return;
          shellRecord.buffer = appendBoundedBuffer(shellRecord.buffer, data);
          if (shellRecord.activeWs && shellRecord.activeWs.readyState === WebSocket.OPEN) {
            sendJson(shellRecord.activeWs, { type: 'output', data });
          }
        });

        ptyProcess.onExit(({ exitCode, signal }) => {
          if (shellRecord.exited) return;
          shellRecord.exited = true;
          shellRecord.ptyProcess = null;
          shellPool.delete(shellRecord.key);
          const activeWs = shellRecord.activeWs;
          shellRecord.activeWs = null;
          if (activeWs) {
            sendJson(activeWs, { type: 'status', state: 'closed', mode: 'shell', code: exitCode, signal });
            if (activeWs.readyState === WebSocket.OPEN) {
              activeWs.close(1000, 'Terminal exited');
            }
          }
        });
      }
    } else {
      let ptyProcess;
      try {
        ptyProcess = pty.spawn('tmux', ['-2', 'new-session', '-A', '-s', sessionName], ptyOptions);
      } catch (err) {
        console.error(`[ws] Failed to spawn tmux PTY for ${user.username}/${sessionName}:`, err.message);
        sendJson(ws, { type: 'error', message: 'Gagal menjalankan proses tmux PTY.' });
        cleanupEntry(entry);
        ws.close(1011, 'PTY spawn failed');
        return;
      }

      entry.ptyProcess = ptyProcess;
      sendJson(ws, { type: 'status', state: 'connected', mode: 'tmux', session: sessionName });

      ptyProcess.onData((data) => {
        sendJson(ws, { type: 'output', data });
      });

      ptyProcess.onExit(({ exitCode, signal }) => {
        entry.ptyProcess = null;
        sendJson(ws, { type: 'status', state: 'closed', mode: 'tmux', code: exitCode, signal });
        if (ws.readyState === WebSocket.OPEN) {
          ws.close(1000, 'Terminal exited');
        }
        cleanupEntry(entry);
      });
    }

      ws.on('message', (raw, isBinary) => {
      if (isBinary) return;
      let msg;
      try {
        msg = JSON.parse(raw.toString('utf8'));
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'input' && typeof msg.data === 'string' && entry.ptyProcess) {
        if (entry.mode === 'tmux' && entry.tmuxInCopyMode) {
          // Auto-exit tmux copy-mode when user starts typing so input never feels frozen
          entry.tmuxInCopyMode = false;
          entry.pendingScrollDelta = 0;
          sendJson(ws, { type: 'scroll_state', inMode: false });
          scrollTmuxSession(user, entry.sessionName, 'bottom', 1).catch(() => {});
        }
        entry.ptyProcess.write(msg.data);
        return;
      }

      if (msg.type === 'resize' && entry.ptyProcess) {
        const cols = clampDimension(msg.cols, MIN_COLS, MAX_COLS, 80);
        const rows = clampDimension(msg.rows, MIN_ROWS, MAX_ROWS, 24);
        try {
          entry.ptyProcess.resize(cols, rows);
        } catch {
          // Ignore resize race while PTY is exiting.
        }
        return;
      }

      if (msg.type === 'scroll' && entry.mode === 'tmux') {
        if (msg.direction === 'bottom') {
          entry.pendingScrollDelta = 0;
          entry.tmuxInCopyMode = false;
          sendJson(ws, { type: 'scroll_state', inMode: false });
          scrollTmuxSession(user, entry.sessionName, 'bottom', 1, { knownInMode: true }).catch(() => {});
          return;
        }
        const dir = msg.direction === 'down' ? 1 : -1;
        const lines = clampDimension(msg.lines, 1, 20, 3);
        entry.pendingScrollDelta = (entry.pendingScrollDelta || 0) + dir * lines;
        flushTmuxScroll();
        return;
      }

      if (msg.type === 'ping') {
        sendJson(ws, { type: 'pong' });
      }
    });

    function flushTmuxScroll() {
      if (entry.scrolling || !entry.pendingScrollDelta) return;
      const delta = entry.pendingScrollDelta;
      entry.pendingScrollDelta = 0;
      const direction = delta < 0 ? 'up' : 'down';
      const lines = Math.min(40, Math.abs(delta));
      entry.scrolling = true;
      scrollTmuxSession(user, entry.sessionName, direction, lines, {
        knownInMode: Boolean(entry.tmuxInCopyMode),
      })
        .then((res) => {
          const nextInMode = Boolean(res && res.inMode);
          if (entry.tmuxInCopyMode !== nextInMode) {
            entry.tmuxInCopyMode = nextInMode;
            sendJson(ws, { type: 'scroll_state', inMode: nextInMode });
          }
        })
        .catch(() => {})
        .finally(() => {
          entry.scrolling = false;
          if (entry.pendingScrollDelta) {
            flushTmuxScroll();
          }
        });
    }

    ws.on('close', () => {
      cleanupEntry(entry);
    });

    ws.on('error', () => {
      cleanupEntry(entry);
    });
  });

  const heartbeat = setInterval(() => {
    for (const entry of Array.from(allClients)) {
      if (!entry.isAlive) {
        entry.ws.terminate();
        cleanupEntry(entry);
        continue;
      }
      entry.isAlive = false;
      try {
        entry.ws.ping();
      } catch {
        cleanupEntry(entry);
      }
    }

    // Reap plain shell PTYs whose login session has expired
    for (const rec of Array.from(shellPool.values())) {
      if (!sessionStore.get(rec.sid)) {
        destroyShellRecord(rec);
      }
    }
  }, HEARTBEAT_INTERVAL_MS);
  heartbeat.unref();

  server.on('upgrade', handleUpgrade);

  function closeAll() {
    clearInterval(heartbeat);
    for (const rec of Array.from(shellPool.values())) {
      destroyShellRecord(rec);
    }
    for (const entry of Array.from(allClients)) {
      try {
        entry.ws.close(1001, 'Server shutting down');
      } catch {
        entry.ws.terminate();
      }
      cleanupEntry(entry);
    }
    wss.close();
  }

  return {
    wss,
    closeSessionsForSid,
    closeClientsForUserSession,
    renameClientsForUserTmuxSession,
    listShellsForSid,
    closeShellForSid,
    renameShellForSid,
    closeAll,
    getActiveCount: () => allClients.size,
  };
}

module.exports = {
  isValidMode,
  resolveShellLaunch,
  clampDimension,
  isAllowedOrigin,
  attachWebSocketServer,
};

