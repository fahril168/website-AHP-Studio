/* AHP Studio Auth & Backend API Client (Auto-switches between Supabase & XAMPP PHP API) */
(function (root) {
  'use strict';

  const STORAGE_KEY_API_BASE = 'ahp_studio_api_base_v1';
  const STORAGE_KEY_TOKEN = 'ahp_studio_auth_token_v1';
  const STORAGE_KEY_USER = 'ahp_studio_auth_user_v1';
  const DEFAULT_API_BASE = 'http://localhost/ahp-api';

  function getSupabaseConfig() {
    const cfg = root.__AHP_SUPABASE__ || {};
    const url = String(cfg.url || '').trim().replace(/\/+$/, '');
    const anonKey = String(cfg.anonKey || '').trim();
    return { url: url, anonKey: anonKey };
  }

  function isSupabaseMode() {
    const sb = getSupabaseConfig();
    return Boolean(sb.url && sb.anonKey);
  }

  function getApiBase() {
    try {
      return (localStorage.getItem(STORAGE_KEY_API_BASE) || DEFAULT_API_BASE).replace(/\/+$/, '');
    } catch (e) {
      return DEFAULT_API_BASE;
    }
  }

  function setApiBase(url) {
    const clean = String(url || '').trim().replace(/\/+$/, '') || DEFAULT_API_BASE;
    try {
      localStorage.setItem(STORAGE_KEY_API_BASE, clean);
    } catch (e) {}
    return clean;
  }

  function getToken() {
    try {
      return localStorage.getItem(STORAGE_KEY_TOKEN) || '';
    } catch (e) {
      return '';
    }
  }

  function getCurrentUser() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_USER);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveSession(token, user) {
    try {
      if (token) localStorage.setItem(STORAGE_KEY_TOKEN, token);
      if (user) localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
    } catch (e) {}
  }

  function clearSession() {
    try {
      localStorage.removeItem(STORAGE_KEY_TOKEN);
      localStorage.removeItem(STORAGE_KEY_USER);
      localStorage.removeItem('ahp_studio_forms_store_v2');
      localStorage.removeItem('ahp_studio_active_form_id_v1');
      localStorage.removeItem('ahp_studio_forms_owner_v1');
    } catch (e) {}
  }

  async function sbRequest(path, options) {
    const sb = getSupabaseConfig();
    const opts = options || {};
    const token = opts.useAnonOnly ? '' : getToken();
    const baseHeaders = {
      'Content-Type': 'application/json',
      apikey: sb.anonKey,
    };
    if (token) {
      baseHeaders['Authorization'] = 'Bearer ' + token;
    } else if (sb.anonKey && sb.anonKey.indexOf('sb_publishable_') !== 0) {
      baseHeaders['Authorization'] = 'Bearer ' + sb.anonKey;
    }
    const headers = Object.assign(baseHeaders, opts.headers || {});

    const res = await fetch(sb.url + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });

    if (res.status === 204) return null;

    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch (e) {
      data = null;
    }

    if (!res.ok) {
      const msg =
        (data && (data.error_description || data.msg || data.message || data.error)) ||
        'Permintaan ke Supabase gagal (' + res.status + ').';
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function apiRequest(path, options) {
    const opts = options || {};
    const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    const token = getToken();
    if (token) {
      headers['Authorization'] = 'Bearer ' + token;
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(function () { controller.abort(); }, 10000) : null;

    let res;
    try {
      res = await fetch(getApiBase() + path, {
        method: opts.method || 'GET',
        headers: headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        signal: controller ? controller.signal : undefined,
      });
    } catch (err) {
      if (timer) clearTimeout(timer);
      if (err && err.name === 'AbortError') {
        throw new Error('Koneksi ke server lokal (XAMPP) timeout. Pastikan Apache & MySQL aktif atau gunakan Supabase.');
      }
      throw new Error('Tidak dapat terhubung ke server lokal (' + getApiBase() + '). Pastikan XAMPP aktif.');
    }
    if (timer) clearTimeout(timer);

    const data = await res.json().catch(function () {
      return { ok: false, error: 'Respons server tidak valid.' };
    });

    if (!res.ok || data.ok === false) {
      const err = new Error(data.error || 'Terjadi kesalahan pada server.');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function fetchSupabaseProfile(userId, fallbackEmail, fallbackName) {
    try {
      const rows = await sbRequest(
        '/rest/v1/profiles?id=eq.' + encodeURIComponent(userId) + '&select=name,role&limit=1'
      );
      const prof = Array.isArray(rows) && rows[0] ? rows[0] : null;
      return {
        id: userId,
        name: (prof && prof.name) || fallbackName || (fallbackEmail ? fallbackEmail.split('@')[0] : 'User'),
        email: fallbackEmail || '',
        role: (prof && prof.role) || 'user',
      };
    } catch (e) {
      return {
        id: userId,
        name: fallbackName || (fallbackEmail ? fallbackEmail.split('@')[0] : 'User'),
        email: fallbackEmail || '',
        role: 'user',
      };
    }
  }

  async function ping() {
    if (isSupabaseMode()) {
      const sb = getSupabaseConfig();
      const headers = { apikey: sb.anonKey };
      if (sb.anonKey && sb.anonKey.indexOf('sb_publishable_') !== 0) {
        headers['Authorization'] = 'Bearer ' + sb.anonKey;
      }
      const res = await fetch(sb.url + '/rest/v1/', { headers: headers });
      if (!res.ok) throw new Error('Supabase tidak merespons.');
      return { ok: true, service: 'supabase' };
    }
    return apiRequest('/auth.php?action=ping');
  }

  async function login(email, password) {
    if (isSupabaseMode()) {
      const data = await sbRequest('/auth/v1/token?grant_type=password', {
        method: 'POST',
        useAnonOnly: true,
        body: { email: String(email || '').trim(), password: String(password || '') },
      });
      const token = data && data.access_token;
      const u = data && data.user;
      if (!token || !u) throw new Error('Email atau password salah.');
      saveSession(token, { id: u.id, email: u.email, name: (u.user_metadata && u.user_metadata.name) || u.email, role: 'user' });
      const profileUser = await fetchSupabaseProfile(u.id, u.email, u.user_metadata && u.user_metadata.name);
      saveSession(token, profileUser);
      return profileUser;
    }

    const data = await apiRequest('/auth.php?action=login', {
      method: 'POST',
      body: { email: email, password: password },
    });
    saveSession(data.token, data.user);
    return data.user;
  }

  async function register(name, email, password) {
    if (isSupabaseMode()) {
      const cleanName = String(name || '').trim();
      const cleanEmail = String(email || '').trim();
      const data = await sbRequest('/auth/v1/signup', {
        method: 'POST',
        useAnonOnly: true,
        body: {
          email: cleanEmail,
          password: String(password || ''),
          data: { name: cleanName },
        },
      });
      const token = data && data.access_token;
      const u = data && (data.user || data);
      if (!token) {
        throw new Error('Pendaftaran berhasil! Silakan cek email Anda untuk verifikasi sebelum masuk.');
      }
      const userObj = {
        id: u.id,
        name: cleanName || (cleanEmail ? cleanEmail.split('@')[0] : 'User'),
        email: u.email || cleanEmail,
        role: 'user',
      };
      saveSession(token, userObj);
      return userObj;
    }

    const data = await apiRequest('/auth.php?action=register', {
      method: 'POST',
      body: { name: name, email: email, password: password },
    });
    saveSession(data.token, data.user);
    return data.user;
  }

  async function fetchMe() {
    if (isSupabaseMode()) {
      const u = await sbRequest('/auth/v1/user');
      if (!u || !u.id) throw new Error('Sesi berakhir.');
      const profileUser = await fetchSupabaseProfile(u.id, u.email, u.user_metadata && u.user_metadata.name);
      saveSession(getToken(), profileUser);
      return profileUser;
    }

    const data = await apiRequest('/auth.php?action=me');
    if (data.user) {
      saveSession(getToken(), data.user);
    }
    return data.user;
  }

  async function logout(redirectUrl) {
    try {
      if (getToken()) {
        if (isSupabaseMode()) {
          await sbRequest('/auth/v1/logout', { method: 'POST' });
        } else {
          await apiRequest('/auth.php?action=logout', { method: 'POST' });
        }
      }
    } catch (e) {
      // Ignore network errors during logout
    } finally {
      clearSession();
      if (redirectUrl) {
        window.location.href = redirectUrl;
      }
    }
  }

  function requireAuth(options) {
    const opts = options || {};
    const user = getCurrentUser();
    const token = getToken();
    if (!user || !token) {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.href = (opts.loginUrl || '/login.html') + '?next=' + next;
      return null;
    }
    return user;
  }

  async function listForms() {
    if (isSupabaseMode()) {
      const user = getCurrentUser();
      if (!user) return [];
      const filter = user.role === 'admin' ? '' : '&owner_id=eq.' + encodeURIComponent(user.id);
      const rows = await sbRequest(
        '/rest/v1/forms?select=id,owner_id,title,form_json,updated_at' + filter + '&order=updated_at.desc'
      );
      return (rows || []).map(function (row) {
        return {
          id: row.id,
          owner_id: row.owner_id,
          title: row.title,
          updated_at: row.updated_at,
          form: row.form_json,
        };
      });
    }

    const data = await apiRequest('/forms.php');
    return data.forms || [];
  }

  async function getForm(id, isPublic) {
    if (isSupabaseMode()) {
      const rows = await sbRequest(
        '/rest/v1/forms?id=eq.' + encodeURIComponent(id) + '&select=id,owner_id,title,form_json,updated_at&limit=1',
        { useAnonOnly: Boolean(isPublic) }
      );
      const row = Array.isArray(rows) && rows[0] ? rows[0] : null;
      if (!row) throw new Error('Kuesioner tidak ditemukan.');
      return {
        ok: true,
        form: row.form_json,
        meta: {
          id: row.id,
          owner_id: row.owner_id,
          updated_at: row.updated_at,
        },
      };
    }

    const qs = '?id=' + encodeURIComponent(id) + (isPublic ? '&public=1' : '');
    return apiRequest('/forms.php' + qs);
  }

  async function saveForm(formObj) {
    if (isSupabaseMode()) {
      const user = getCurrentUser();
      if (!user || !formObj || !formObj.id) return { ok: false };
      await sbRequest('/rest/v1/forms?on_conflict=id', {
        method: 'POST',
        headers: {
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: {
          id: String(formObj.id),
          owner_id: user.id,
          title: String(formObj.title || 'Kuesioner Tanpa Judul'),
          form_json: formObj,
          updated_at: new Date().toISOString(),
        },
      });
      return { ok: true, id: formObj.id };
    }

    return apiRequest('/forms.php', {
      method: 'POST',
      body: { form: formObj },
    });
  }

  async function deleteForm(id) {
    if (isSupabaseMode()) {
      await sbRequest('/rest/v1/forms?id=eq.' + encodeURIComponent(id), {
        method: 'DELETE',
      });
      return { ok: true };
    }

    return apiRequest('/forms.php?id=' + encodeURIComponent(id), {
      method: 'DELETE',
    });
  }

  async function submitResponse(formId, payload) {
    if (isSupabaseMode()) {
      await sbRequest('/rest/v1/responses', {
        method: 'POST',
        useAnonOnly: true,
        headers: { Prefer: 'return=minimal' },
        body: {
          form_id: String(formId),
          respondent_name: String((payload && payload.respondentName) || 'Responden'),
          response_json: payload,
        },
      });
      return { ok: true };
    }

    return apiRequest('/responses.php?form_id=' + encodeURIComponent(formId), {
      method: 'POST',
      body: { response: payload },
    });
  }

  async function getResponses(formId) {
    if (isSupabaseMode()) {
      const rows = await sbRequest(
        '/rest/v1/responses?form_id=eq.' + encodeURIComponent(formId) + '&select=id,respondent_name,response_json,created_at&order=id.desc'
      );
      return (rows || []).map(function (r) {
        return {
          id: r.id,
          respondent_name: r.respondent_name,
          created_at: r.created_at,
          data: r.response_json,
        };
      });
    }

    const data = await apiRequest('/responses.php?form_id=' + encodeURIComponent(formId));
    return data.responses || [];
  }

  function mountTopbarUserBadge(containerId) {
    const container = document.getElementById(containerId || 'topbar-right');
    const user = getCurrentUser();
    if (!container || !user) return;
    if (document.getElementById('auth-user-pill')) return;

    const pill = document.createElement('div');
    pill.id = 'auth-user-pill';
    pill.style.cssText =
      'display:inline-flex;align-items:center;gap:6px;max-width:100%;padding:4px 6px 4px 10px;border-radius:999px;border:1px solid rgba(15,23,42,0.12);background:#ffffff;font-size:12.5px;box-shadow:0 2px 8px rgba(15,23,42,0.08);';

    const roleColor = user.role === 'admin' ? '#ea580c' : '#06b6d4';
    const roleText = user.role === 'admin' ? '#ffffff' : '#0f172a';
    const roleLabel = user.role === 'admin' ? 'Admin' : 'User';

    pill.innerHTML =
      '<span style="font-weight:700;color:#0f172a;min-width:0;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' +
      escapeHtml(user.name) +
      '</span>' +
      '<span style="flex-shrink:0;padding:2px 8px;border-radius:999px;background:' +
      roleColor +
      ';color:' +
      roleText +
      ';font-size:11px;font-weight:700;">' +
      roleLabel +
      '</span>' +
      '<button type="button" id="btn-auth-logout" style="flex-shrink:0;padding:4px 10px;border-radius:999px;border:1px solid #cbd5e1;background:#f1f5f9;color:#0f172a;font-size:11.5px;font-weight:700;cursor:pointer;font-family:inherit;">Keluar</button>';

    container.appendChild(pill);

    const btn = document.getElementById('btn-auth-logout');
    if (btn) {
      btn.addEventListener('click', function () {
        logout('/login.html');
      });
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  root.AHPAuthAPI = {
    isSupabaseMode: isSupabaseMode,
    getApiBase: getApiBase,
    setApiBase: setApiBase,
    getToken: getToken,
    getCurrentUser: getCurrentUser,
    clearSession: clearSession,
    ping: ping,
    login: login,
    register: register,
    fetchMe: fetchMe,
    logout: logout,
    requireAuth: requireAuth,
    listForms: listForms,
    getForm: getForm,
    saveForm: saveForm,
    deleteForm: deleteForm,
    submitResponse: submitResponse,
    getResponses: getResponses,
    mountTopbarUserBadge: mountTopbarUserBadge,
  };
})(typeof window !== 'undefined' ? window : globalThis);
