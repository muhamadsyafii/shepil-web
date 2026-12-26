'use strict';

const { execFile } = require('child_process');
const { SESSION_NAME_RE } = require('./config');

const DEFAULT_PATH = '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';

function isValidSessionName(name) {
  return typeof name === 'string' && SESSION_NAME_RE.test(name);
}

function buildSocketArgs(socketName) {
  if (!socketName) return [];
  if (!SESSION_NAME_RE.test(socketName)) {
    throw new Error('Invalid tmux socket name.');
  }
  return ['-L', socketName];
}

function buildUserEnv(user, extra = {}) {
  const env = {
    HOME: user.home || '/',
    USER: user.username,
    LOGNAME: user.username,
    SHELL: user.shell || '/bin/bash',
    PATH: process.env.PATH || DEFAULT_PATH,
    LANG: process.env.LANG || 'C.UTF-8',
    TERM: extra.TERM || 'xterm-256color',
    COLORTERM: 'truecolor',
  };

  // Preserve XDG_RUNTIME_DIR only when staying under the same user
  if (
    typeof process.getuid === 'function' &&
    process.getuid() === user.uid &&
    process.env.XDG_RUNTIME_DIR
  ) {
    env.XDG_RUNTIME_DIR = process.env.XDG_RUNTIME_DIR;
  }

  return env;
}

function buildUserExecOptions(user) {
  const options = {
    cwd: user.home || '/',
    env: buildUserEnv(user),
    timeout: 5000,
    maxBuffer: 1024 * 1024,
  };

  if (typeof process.getuid === 'function' && process.getuid() === 0 && user.uid !== 0) {
    options.uid = user.uid;
    options.gid = user.gid;
  }

  return options;
}

function execTmux(user, args, options = {}) {
  const fullArgs = [...buildSocketArgs(options.socketName), ...args];
  const execOptions = buildUserExecOptions(user);

  return new Promise((resolve, reject) => {
    execFile('tmux', fullArgs, execOptions, (err, stdout, stderr) => {
      if (err) {
        err.stdout = stdout;
        err.stderr = stderr;
        return reject(err);
      }
      return resolve({ stdout, stderr });
    });
  });
}

function isNoServerError(err) {
  const msg = String((err && (err.stderr || err.message)) || '').toLowerCase();
  return (
    msg.includes('no server running') ||
    msg.includes('error connecting to') ||
    msg.includes('no such file or directory')
  );
}

function isSessionNotFoundError(err) {
  const msg = String((err && (err.stderr || err.message)) || '').toLowerCase();
  return msg.includes("can't find session") || msg.includes('session not found') || isNoServerError(err);
}

function isDuplicateSessionError(err) {
  const msg = String((err && (err.stderr || err.message)) || '').toLowerCase();
  return msg.includes('duplicate session');
}

async function listTmuxSessions(user, options = {}) {
  try {
    const { stdout } = await execTmux(user, ['list-sessions', '-F', '#{session_name}'], options);
    return stdout
      .split('\n')
      .map((line) => line.trim())
      .filter((name) => name && isValidSessionName(name));
  } catch (err) {
    if (isNoServerError(err)) {
      return [];
    }
    throw err;
  }
}

async function tmuxSessionExists(user, sessionName, options = {}) {
  if (!isValidSessionName(sessionName)) {
    throw new Error('Nama sesi tmux tidak valid.');
  }
  try {
    await execTmux(user, ['has-session', '-t', `=${sessionName}`], options);
    return true;
  } catch (err) {
    if (isSessionNotFoundError(err)) {
      return false;
    }
    throw err;
  }
}

async function createTmuxSession(user, sessionName, options = {}) {
  if (!isValidSessionName(sessionName)) {
    const err = new Error('Nama sesi tmux harus 1–32 karakter (huruf, angka, _, -).');
    err.statusCode = 400;
    throw err;
  }
  try {
    // Enable 256-color terminal inside tmux so Ubuntu's bashrc enables color_prompt
    await ensureTmux256Color(user, options);
    await execTmux(user, ['-2', 'new-session', '-d', '-s', sessionName], options);
    return { session: sessionName, created: true };
  } catch (err) {
    if (isDuplicateSessionError(err)) {
      return { session: sessionName, created: false };
    }
    throw err;
  }
}

async function ensureTmux256Color(user, options = {}) {
  try {
    const { stdout } = await execTmux(user, ['show-options', '-gv', 'default-terminal'], options);
    const current = stdout.trim();
    if (current === 'screen' || current === 'xterm' || !current) {
      await execTmux(user, ['set-option', '-g', 'default-terminal', 'screen-256color'], options);
    }
  } catch (err) {
    if (isNoServerError(err)) {
      // Server not running yet; start-server & set default-terminal before first pane spawns
      try {
        await execTmux(
          user,
          ['-2', 'start-server', ';', 'set-option', '-g', 'default-terminal', 'screen-256color'],
          options
        );
      } catch {
        // Non-fatal fallback; tmux will still run normally.
      }
    }
  }
}

async function renameTmuxSession(user, oldName, newName, options = {}) {
  if (!isValidSessionName(oldName) || !isValidSessionName(newName)) {
    const err = new Error('Nama sesi tmux harus 1–32 karakter (huruf, angka, _, -).');
    err.statusCode = 400;
    throw err;
  }
  if (oldName === newName) {
    return { ok: true, oldName, session: newName };
  }
  if (await tmuxSessionExists(user, newName, options)) {
    const conflict = new Error(`Sesi "${newName}" sudah ada.`);
    conflict.statusCode = 409;
    throw conflict;
  }
  try {
    await execTmux(user, ['rename-session', '-t', `=${oldName}`, newName], options);
    return { ok: true, oldName, session: newName };
  } catch (err) {
    if (isSessionNotFoundError(err)) {
      const notFound = new Error(`Sesi "${oldName}" tidak ditemukan.`);
      notFound.statusCode = 404;
      throw notFound;
    }
    throw err;
  }
}

async function scrollTmuxSession(user, sessionName, direction, lines = 3, options = {}) {
  if (!isValidSessionName(sessionName)) {
    throw new Error('Nama sesi tmux tidak valid.');
  }
  const safeLines = Math.min(40, Math.max(1, Number.parseInt(String(lines || 3), 10) || 3));
  const target = `=${sessionName}:`;
  const isUp = direction !== 'down';
  const knownInMode = Boolean(options.knownInMode);

  let inMode = knownInMode;
  if (!knownInMode) {
    try {
      const { stdout } = await execTmux(user, ['display-message', '-p', '-t', target, '#{pane_in_mode}'], options);
      inMode = stdout.trim() === '1';
    } catch (err) {
      if (isSessionNotFoundError(err)) return { ok: false, reason: 'not_found', inMode: false };
      throw err;
    }
  }

  if (!isUp && !inMode) {
    return { ok: true, inMode: false };
  }

  try {
    if (isUp && !inMode) {
      await execTmux(
        user,
        ['copy-mode', '-e', '-t', target, ';', 'send-keys', '-t', target, '-X', '-N', String(safeLines), 'scroll-up'],
        options
      );
      return { ok: true, inMode: true };
    }
    if (direction === 'bottom') {
      await execTmux(user, ['send-keys', '-t', target, '-X', 'cancel'], options);
      return { ok: true, inMode: false };
    }
    const { stdout } = await execTmux(
      user,
      [
        'send-keys',
        '-t',
        target,
        '-X',
        '-N',
        String(safeLines),
        isUp ? 'scroll-up' : 'scroll-down',
        ';',
        'display-message',
        '-p',
        '-t',
        target,
        '#{pane_in_mode}',
      ],
      options
    );
    return { ok: true, inMode: stdout.trim().endsWith('1') };
  } catch (err) {
    if (isSessionNotFoundError(err)) return { ok: false, reason: 'not_found', inMode: false };
    return { ok: false, reason: 'scroll_error', inMode: false };
  }
}

async function killTmuxSession(user, sessionName, options = {}) {
  if (!isValidSessionName(sessionName)) {
    const err = new Error('Nama sesi tmux harus 1–32 karakter (huruf, angka, _, -).');
    err.statusCode = 400;
    throw err;
  }
  try {
    await execTmux(user, ['kill-session', '-t', `=${sessionName}`], options);
    return { ok: true };
  } catch (err) {
    if (isSessionNotFoundError(err)) {
      const notFound = new Error(`Sesi "${sessionName}" tidak ditemukan.`);
      notFound.statusCode = 404;
      throw notFound;
    }
    throw err;
  }
}

module.exports = {
  isValidSessionName,
  buildSocketArgs,
  buildUserEnv,
  buildUserExecOptions,
  listTmuxSessions,
  tmuxSessionExists,
  ensureTmux256Color,
  createTmuxSession,
  renameTmuxSession,
  scrollTmuxSession,
  killTmuxSession,
};

