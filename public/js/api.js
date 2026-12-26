(function (global) {
  'use strict';

  async function request(url, options = {}) {
    const fetchOptions = {
      method: options.method || 'GET',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(options.headers || {}),
      },
    };

    if (options.body !== undefined) {
      fetchOptions.headers['Content-Type'] = 'application/json';
      fetchOptions.body = JSON.stringify(options.body);
    }

    const res = await fetch(url, fetchOptions);
    let data = null;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        data = await res.json();
      } catch {
        data = null;
      }
    }

    if (!res.ok) {
      const err = new Error((data && data.error) || `Permintaan gagal (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }

    return data;
  }

  global.NxApi = {
    getMe() {
      return request('/api/me');
    },
    getNetStats() {
      return request('/api/net-stats');
    },
    login(username, password) {
      return request('/api/login', {
        method: 'POST',
        body: { username, password },
      });
    },
    logout() {
      return request('/api/logout', { method: 'POST' });
    },
    listSessions() {
      return request('/api/sessions');
    },
    createSession(name) {
      return request('/api/sessions', {
        method: 'POST',
        body: { name },
      });
    },
    killSession(name) {
      return request(`/api/sessions/${encodeURIComponent(name)}`, {
        method: 'DELETE',
      });
    },
    renameSession(oldName, newName) {
      return request(`/api/sessions/${encodeURIComponent(oldName)}`, {
        method: 'PATCH',
        body: { newName },
      });
    },
    listShells() {
      return request('/api/shells');
    },
    renameShell(oldName, newName) {
      return request(`/api/shells/${encodeURIComponent(oldName)}`, {
        method: 'PATCH',
        body: { newName },
      });
    },
    closeShell(name) {
      return request(`/api/shells/${encodeURIComponent(name)}`, {
        method: 'DELETE',
      });
    },
  };
})(window);

