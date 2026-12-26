<p align="center">
  <img src="public/icons/icon.svg" alt="SHEPIL logo" width="88" height="88" />
</p>

<h1 align="center">SHEPIL</h1>

<p align="center">
  Lightweight self-hosted web multi-terminal for Ubuntu (<code>tmux</code> &amp; persistent plain shells) with real Linux PAM authentication.<br />
  A product of <a href="https://pilkupil.my.id/">pilkupil.my.id</a>.
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-blue.svg" /></a>
  <img alt="Node.js 18+" src="https://img.shields.io/badge/Node.js-18%2B-339933.svg" />
  <img alt="Platform: Ubuntu / Linux" src="https://img.shields.io/badge/Platform-Ubuntu%20%2F%20Linux-E95420.svg" />
  <img alt="Auth: Linux PAM" src="https://img.shields.io/badge/Auth-Linux%20PAM-2f81f7.svg" />
</p>

---

## Overview

**SHEPIL** lets you access and manage multiple Ubuntu terminal sessions from any desktop or mobile browser—with zero heavy frontend frameworks and zero external CDNs (`@xterm/xterm`, `@xterm/addon-fit`, and `@xterm/addon-search` are served locally from `node_modules`).

- **Two Terminal Modes:**
  - **`tmux` Sessions (Persistent at OS level):** Stay alive across browser refreshes, dropped connections, logouts, and server restarts. Automatically configured for 256-color output (`screen-256color`) even without `~/.tmux.conf`.
  - **Plain Shells (Persistent across browser refresh):** Managed in an authenticated per-session server pool with bounded scrollback replay (`256 KB`), so hitting `F5` / `Ctrl+Shift+R` keeps all open shells intact until you run `exit`, close them, or log out.
- **Real Ubuntu Login (Linux PAM):** Verifies actual system username and password via a minimal built-in Node-API C addon (`native/pam_auth.c`, linked directly against `libpam0g` — zero deprecated wrappers), blocks `root` by default, rejects non-interactive shells, and stores session state strictly in `HttpOnly; SameSite=Strict` cookies (no tokens in URLs or `localStorage`).
- **Modern Desktop & Mobile UX:**
  - Clean minimalist SVG icon toolbar, Dark/Light mode (`GitHub Dark`, `GitHub Light`, `Tokyo Night`, `Dracula`, `Monokai`), and adjustable font size (`A-` / `A+` / `Reset`).
  - Bilingual UI switch (**English** default / **Bahasa Indonesia**).
  - Mobile-friendly drawer sidebar, `visualViewport` keyboard sizing, PWA installable manifest, toggleable extra-keys toolbar (`Ctrl+C`, `Ctrl+Shift+C`, `Ctrl+Shift+V`, arrows, sticky `CTRL`/`ALT`, etc.), and native **Select Text** mode for easy copy on iOS/Android.
  - Auto-reconnect with exponential backoff, in-terminal search (`Ctrl+Shift+F`), inline rename (`tmux` & plain shells), multi-line paste confirmation, URL hash restore (`#tmux=<name>` / `#shell=<name>`), and automatic `visibilitychange` sync.

---

## Screenshots

| Login (Dark Mode) | Desktop Workspace (Dark Mode) |
| :---: | :---: |
| ![SHEPIL Login](docs/screenshots/login.png) | ![SHEPIL Desktop Dark](docs/screenshots/desktop-dark.png) |

| Desktop Workspace (Light Mode) | Mobile & Extra Keys Grid |
| :---: | :---: |
| ![SHEPIL Desktop Light](docs/screenshots/desktop-light.png) | <img src="docs/screenshots/mobile.png" alt="SHEPIL Mobile" width="240" /> |

---

## Project Structure

```text
shepil/
├── docs/
│   └── screenshots/             # README preview images
├── .env.example                 # Environment variable template
├── .gitignore                   # Excludes node_modules, .env, logs, TLS keys
├── LICENSE                      # MIT License
├── package.json                 # Dependencies and scripts (start, check, test)
├── deploy/
│   ├── nxshell.pam              # Minimal /etc/pam.d/nxshell profile
│   └── nxshell.service          # systemd unit template (auto-start on boot)
├── server/
│   ├── config.js                # .env loader & strict validators
│   ├── auth.js                  # Linux PAM, getent lookup, rate limiter, cookies
│   ├── sessions.js              # Safe execFile tmux wrapper & 256-color setup
│   ├── pty.js                   # WebSocket upgrade guard, node-pty & shell pool
│   └── index.js                 # Express app, CSP headers, local vendor serving
├── public/
│   ├── index.html               # Login screen, workspace, modals
│   ├── favicon.ico              # Browser favicon (32x32)
│   ├── manifest.webmanifest     # PWA manifest (standalone mode)
│   ├── icons/                   # Local SVG & PNG app icons
│   ├── css/style.css            # Dark & Light theme styles + responsive layout
│   └── js/
│       ├── i18n.js              # EN / ID translations (default: EN)
│       ├── api.js               # Same-origin REST client
│       ├── modal.js             # Custom Kill / Detach confirmation dialog
│       ├── terminal-manager.js  # Multi-session xterm.js pool, themes, search, retry
│       └── app.js               # UI controller
└── test/
    └── smoke.test.js            # Automated tests (safe isolated tmux socket)
```

---

## Requirements

- Ubuntu / Debian Linux (with `libpam0g-dev`)
- Node.js **>= 18**
- `build-essential`, `python3`, `libpam0g-dev`, and `tmux`

```bash
sudo apt update
sudo apt install -y build-essential python3 libpam0g-dev tmux
node --version && npm --version
```

---

## Quick Start (Local Development / Testing)

```bash
git clone https://github.com/<your-username>/<your-repo>.git shepil
cd shepil
npm install
cp .env.example .env
```

Edit `.env` to restrict login to your Ubuntu account:

```env
HOST=127.0.0.1
PORT=3000
COOKIE_SECURE=false
PAM_SERVICE=login
ALLOW_ROOT_LOGIN=false
ALLOWED_USERS=your_ubuntu_username
```

Start the server:

```bash
npm start
```

Open `http://127.0.0.1:3000` and sign in with your Ubuntu username and password.

> **Important:** When deploying to another Ubuntu PC, do **not** copy `node_modules/`, `build/`, or `.env`. Always run `npm install` on the target host so native addons (`node-pty` and `native/pam_auth.c`) compile against that machine's Node.js version and architecture.

---

## Configuration (`.env`)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `HOST` | `127.0.0.1` | Bind address. Keep loopback-only behind an HTTPS reverse proxy or tunnel. |
| `PORT` | `3000` | Internal HTTP port. |
| `COOKIE_SECURE` | `false` | Set **`true`** when served over HTTPS / Cloudflare Tunnel. |
| `TRUST_PROXY` | `false` | Set **`true`** only behind a trusted reverse proxy (Caddy/Nginx/cloudflared). |
| `ALLOWED_ORIGINS` | *(empty)* | Optional comma-separated exact origins for WebSocket `Origin` checks (e.g. `https://shepil.pilkupil.my.id`). When empty, `Origin` host must exactly match request `Host`. |
| `SESSION_COOKIE_NAME` | `nxshell_sid` | Name of the `HttpOnly; SameSite=Strict` session cookie. |
| `SESSION_TTL_HOURS` | `12` | Session lifetime in hours (`1–168`). |
| `PAM_SERVICE` | `login` | Service name under `/etc/pam.d/`. Using `nxshell` with `deploy/nxshell.pam` is recommended. |
| `ALLOW_ROOT_LOGIN` | `false` | Blocks `root` login when `false`. |
| `ALLOWED_USERS` | *(empty)* | Optional comma-separated Ubuntu usernames allowed to sign in. Strongly recommended in single-user setups. |
| `LOGIN_RATE_LIMIT_MAX` | `5` | Maximum failed login attempts per IP / IP+username before returning `429`. |
| `LOGIN_RATE_LIMIT_WINDOW_MS` | `600000` | Rate-limit window in milliseconds (default: 10 minutes). |
| `MAX_WS_CONNECTIONS` | `20` | Maximum concurrent WebSocket connections server-wide. |
| `MAX_WS_PER_USER` | `10` | Maximum concurrent WebSocket connections (and live plain shells) per user. |

---

## Linux PAM & Privilege Model

### Option A — Single-User Mode (Recommended)

1. Install the minimal PAM profile (only `@include common-auth` and `@include common-account`, avoiding TTY-only rules in `/etc/pam.d/login`):
   ```bash
   sudo cp deploy/nxshell.pam /etc/pam.d/nxshell
   sudo chmod 644 /etc/pam.d/nxshell
   ```
2. Set `PAM_SERVICE=nxshell` and `ALLOWED_USERS=<your_user>` in `.env`.
3. Run the server **as `<your_user>`** (not `root`). On Ubuntu, `/usr/sbin/unix_chkpwd` is `setgid shadow`, so `pam_unix.so` can verify the running user's own password without elevating Node.js to `root`.

### Option B — Multi-User Mode

- SHEPIL resolves `uid`, `gid`, `HOME`, and `shell` via `getent passwd`, rejects non-interactive shells, and drops privileges (`uid`/`gid`) when spawning `tmux` and `node-pty`.
- Verifying passwords for *other* users via PAM and switching UIDs requires running the service with appropriate OS privileges. Always combine multi-user mode with `ALLOWED_USERS`, `ALLOW_ROOT_LOGIN=false`, `HOST=127.0.0.1`, strict rate limiting, and HTTPS.
- If a non-root process receives a login attempt for a different UID, the server explicitly rejects it with `403`.

---

## Production Deployment

### 1. Auto-Start on Boot with `systemd`

Check the exact Node.js binary path (important if installed via `nvm`):

```bash
which node
```

Copy and edit the provided unit template:

```bash
sudo cp deploy/nxshell.service /etc/systemd/system/shepil.service
sudo nano /etc/systemd/system/shepil.service
```

Update these fields to match your target PC:

```ini
User=your_ubuntu_user
Group=your_ubuntu_user
WorkingDirectory=/opt/shepil
EnvironmentFile=/opt/shepil/.env
ExecStart=/usr/bin/node /opt/shepil/server/index.js
```

Keep `PrivateTmp=false` (so SHEPIL can access `/tmp/tmux-<uid>/default`) and `RestrictSUIDSGID=false` (so `pam_unix.so` can invoke `/usr/sbin/unix_chkpwd`).

Enable and start the service:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now shepil
sudo systemctl status shepil
```

Useful commands:

```bash
sudo journalctl -u shepil -f      # Follow live logs
sudo systemctl restart shepil     # Restart after updates / .env changes
sudo systemctl stop shepil        # Stop temporarily
sudo systemctl disable shepil     # Disable auto-start
```

### 2. HTTPS Reverse Proxy (Required for Remote / LAN / Mobile Access)

Because the login form accepts real Ubuntu passwords, **never expose port `3000` over plain HTTP**. Keep `HOST=127.0.0.1` and place SHEPIL behind TLS:

#### Caddy (Automatic HTTPS & WebSockets)

```caddyfile
shepil.pilkupil.my.id {
    reverse_proxy 127.0.0.1:3000
}
```

#### Nginx

```nginx
server {
    listen 443 ssl http2;
    server_name shepil.pilkupil.my.id;

    ssl_certificate     /etc/letsencrypt/live/shepil.pilkupil.my.id/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/shepil.pilkupil.my.id/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 3600s;
    }
}
```

#### Cloudflare Tunnel (`cloudflared`)

Point your tunnel hostname (e.g. `shepil.pilkupil.my.id`) to `http://127.0.0.1:3000`. Optionally wrap it with **Cloudflare Access** for an extra layer of authentication.

In all three HTTPS setups, update `.env`:

```env
COOKIE_SECURE=true
TRUST_PROXY=true
ALLOWED_ORIGINS=https://shepil.pilkupil.my.id
```

Then restart the service: `sudo systemctl restart shepil`.

---

## REST & WebSocket API

| Endpoint | Method | Auth | Description |
| :--- | :--- | :--- | :--- |
| `/api/login` | `POST` | Public (rate-limited) | Verify `{ username, password }` via Linux PAM and set session cookie. |
| `/api/logout` | `POST` | Session cookie | Destroy login session, clear cookie, close WS & plain shell PTYs (`tmux` stays alive). |
| `/api/me` | `GET` | Required | Return `{ username, hostname, maxWsPerUser }`. |
| `/api/sessions` | `GET` | Required | List active `tmux` sessions for the logged-in user. |
| `/api/sessions` | `POST` | Required | Create a detached `tmux` session (`{ name }`). |
| `/api/sessions/:name` | `PATCH` | Required | Rename a `tmux` session (`{ newName }`). |
| `/api/sessions/:name` | `DELETE` | Required | Kill a `tmux` session permanently (exact match `=<name>`). |
| `/api/shells` | `GET` | Required | List live plain shell tabs for the current login session. |
| `/api/shells/:name` | `PATCH` | Required | Rename a live plain shell tab (`{ newName }`). |
| `/api/shells/:name` | `DELETE` | Required | Terminate a live plain shell PTY. |
| `/ws?mode=<tmux\|shell>&session=<name>` | `WS` | Cookie + `Origin` | Bidirectional PTY stream (`input`, `output`, `resize`, `status`, `ping`/`pong`). |

---

## Security Highlights

- Strict **input validation** (`^[a-zA-Z0-9_-]{1,32}$` for session/shell names, `^[a-z_][a-z0-9_-]{0,31}$` for usernames).
- **Zero shell string interpolation** (`execFile` and `pty.spawn` use argument arrays only, with `=<name>` exact targeting in `tmux`).
- **No `innerHTML` / `localStorage` / external CDN scripts** — strict `Content-Security-Policy` locked to `'self'`.
- **Login brute-force rate limiting**, `root` login blocked by default, `HttpOnly; SameSite=Strict` cookies, WebSocket `Origin` validation, query-token rejection, and active connection caps.

---

## Customizing the Logo & Icons

All icons are local under `public/` so SHEPIL works offline on LAN:

- `public/icons/icon.svg` — Main vector logo & favicon
- `public/icons/favicon-32.png` & `public/favicon.ico` — Browser favicons
- `public/icons/icon-192.png` & `public/icons/icon-512.png` — PWA & Apple touch icons

To replace them with your own `pilkupil.my.id` branding, simply overwrite those files with matching dimensions.

---

## Verification & Testing

Automated tests run safely against an isolated temporary `tmux -L` socket and never affect your active sessions:

```bash
npm run check
npm test
```

---

## Contributing

1. Fork the repository and create a feature branch.
2. Run `npm run check && npm test` before submitting a pull request.
3. Ensure no secrets, `.env`, or external CDN dependencies are introduced.

## License

Licensed under the [MIT License](LICENSE) — © 2026 [pilkupil.my.id](https://pilkupil.my.id/).
