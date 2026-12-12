/* Google Sheets & Local Multi-Questionnaire Store API (CRUD v2) */
(function (root) {
  'use strict';

  const STORAGE_KEY_URL = 'ahp_studio_gs_url';
  const STORAGE_KEY_FORMS = 'ahp_studio_forms_store_v2';
  const STORAGE_KEY_ACTIVE_ID = 'ahp_studio_active_form_id_v1';
  const STORAGE_KEY_PIN = 'ahp_studio_admin_pin_v1';
  const SESSION_KEY_UNLOCKED = 'ahp_studio_admin_unlocked_v1';
  const DEFAULT_SHEET_NAME = 'Kelompok_5_Ojol_UHO_2024';
  const DEFAULT_GS_URL = '';

  function getStoredUrl() {
    try {
      return localStorage.getItem(STORAGE_KEY_URL) || DEFAULT_GS_URL || '';
    } catch (e) {
      return DEFAULT_GS_URL || '';
    }
  }

  function setStoredUrl(url) {
    try {
      const clean = String(url || '').trim();
      if (clean) {
        localStorage.setItem(STORAGE_KEY_URL, clean);
      } else {
        localStorage.removeItem(STORAGE_KEY_URL);
      }
      return clean;
    } catch (e) {
      return '';
    }
  }

  function getAdminPin() {
    try {
      return localStorage.getItem(STORAGE_KEY_PIN) || '';
    } catch (e) {
      return '';
    }
  }

  function setAdminPin(pin) {
    try {
      const clean = String(pin || '').trim();
      if (clean) {
        localStorage.setItem(STORAGE_KEY_PIN, clean);
        sessionStorage.setItem(SESSION_KEY_UNLOCKED, '1');
      } else {
        localStorage.removeItem(STORAGE_KEY_PIN);
        sessionStorage.removeItem(SESSION_KEY_UNLOCKED);
      }
      return clean;
    } catch (e) {
      return '';
    }
  }

  function isSessionUnlocked() {
    const pin = getAdminPin();
    if (!pin) return true;
    try {
      return sessionStorage.getItem(SESSION_KEY_UNLOCKED) === '1';
    } catch (e) {
      return false;
    }
  }

  function unlockSessionWithPin(inputPin) {
    const pin = getAdminPin();
    if (!pin || String(inputPin || '').trim() === pin) {
      try {
        sessionStorage.setItem(SESSION_KEY_UNLOCKED, '1');
      } catch (e) {}
      return true;
    }
    return false;
  }

  function lockSession() {
    try {
      sessionStorage.removeItem(SESSION_KEY_UNLOCKED);
    } catch (e) {}
  }

  function loadStoredForms() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_FORMS);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function saveStoredForms(forms) {
    try {
      localStorage.setItem(STORAGE_KEY_FORMS, JSON.stringify(forms));
      return true;
    } catch (e) {
      return false;
    }
  }

  function getActiveFormId() {
    try {
      return localStorage.getItem(STORAGE_KEY_ACTIVE_ID) || '';
    } catch (e) {
      return '';
    }
  }

  function setActiveFormId(id) {
    try {
      if (id) localStorage.setItem(STORAGE_KEY_ACTIVE_ID, String(id));
      else localStorage.removeItem(STORAGE_KEY_ACTIVE_ID);
    } catch (e) {}
  }

  function extractGasId(url) {
    const m = String(url || '').match(/script\.google\.com\/macros\/s\/([^/?#]+)\/exec/i);
    return m ? m[1] : '';
  }

  function expandGasParam(val) {
    const s = String(val || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    return 'https://script.google.com/macros/s/' + s + '/exec';
  }

  function sanitizeSheetName(name) {
    return String(name || '')
      .replace(/[\\/?*\[\]:]/g, '_')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 90) || 'Kuesioner_Baru';
  }

  function formatTimestampNow() {
    const d = new Date();
    const pad = function (n) { return String(n).padStart(2, '0'); };
    return (
      d.getFullYear() + '-' +
      pad(d.getMonth() + 1) + '-' +
      pad(d.getDate()) + ' ' +
      pad(d.getHours()) + ':' +
      pad(d.getMinutes()) + ':' +
      pad(d.getSeconds())
    );
  }

  function buildHeadersFromForm(form) {
    const headers = ['Timestamp'];
    const pqs = Array.isArray(form.profileQuestions) ? form.profileQuestions : [];
    pqs.forEach(function (q) {
      headers.push(q.label || 'Pertanyaan Profil');
    });

    const criteria = Array.isArray(form.criteria) ? form.criteria : [];
    const alternatives = Array.isArray(form.alternatives) ? form.alternatives : [];

    for (let i = 0; i < criteria.length; i++) {
      for (let j = i + 1; j < criteria.length; j++) {
        headers.push(criteria[i].name + ' atau ' + criteria[j].name + '?');
      }
    }

    for (let c = 0; c < criteria.length; c++) {
      const prompt = criteria[c].ratingPrompt
        ? (criteria[c].name + ': ' + criteria[c].ratingPrompt)
        : (criteria[c].name + ': Penilaian');
      for (let a = 0; a < alternatives.length; a++) {
        headers.push(prompt + ' [' + alternatives[a].name + ']');
      }
    }

    return headers;
  }

  function validateWebAppUrl(baseUrl) {
    const u = String(baseUrl || '').trim();
    if (!u) {
      throw new Error('URL Google Apps Script belum diisi.');
    }
    if (/docs\.google\.com\/spreadsheets/i.test(u)) {
      throw new Error('Itu adalah link Google Sheets, bukan URL Web App Apps Script. Salin URL yang berakhiran /exec dari menu Deploy -> Kelola deployment.');
    }
    if (/\/dev(\?|$)/i.test(u)) {
      throw new Error('URL berakhiran /dev hanya untuk tes internal. Gunakan URL produksi yang berakhiran /exec dari menu Deploy.');
    }
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec/i.test(u)) {
      throw new Error('Format URL Web App tidak valid. Harus diawali https://script.google.com/macros/s/... dan diakhiri /exec');
    }
  }

  function requestJsonp(baseUrl, params) {
    return new Promise(function (resolve, reject) {
      const cbName = '__ahpJsonpCb_' + Date.now() + '_' + Math.floor(Math.random() * 100000);
      const urlObj = new URL(baseUrl);
      Object.keys(params || {}).forEach(function (k) {
        urlObj.searchParams.set(k, params[k]);
      });
      urlObj.searchParams.set('callback', cbName);

      const script = document.createElement('script');
      let done = false;

      const timer = setTimeout(function () {
        if (done) return;
        done = true;
        cleanup();
        reject(new Error('Waktu koneksi ke Google Apps Script habis (timeout).'));
      }, 20000);

      function cleanup() {
        clearTimeout(timer);
        try { delete root[cbName]; } catch (e) { root[cbName] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
      }

      root[cbName] = function (data) {
        if (done) return;
        done = true;
        cleanup();
        if (data && data.ok === false) {
          reject(new Error(data.error || 'Terjadi kesalahan pada Google Apps Script'));
        } else {
          resolve(data);
        }
      };

      script.onerror = function () {
        if (done) return;
        done = true;
        cleanup();
        reject(new Error('Akses ditolak oleh Google Apps Script. Pastikan di menu Deploy -> Kelola deployment: "Siapa yang memiliki akses" dipilih "Siapa saja" (Anyone), dan kode Code.gs terbaru sudah di-Deploy versi baru.'));
      };

      script.src = urlObj.toString();
      document.head.appendChild(script);
    });
  }

  async function requestGet(baseUrl, params) {
    validateWebAppUrl(baseUrl);
    const urlObj = new URL(baseUrl);
    Object.keys(params || {}).forEach(function (k) {
      urlObj.searchParams.set(k, params[k]);
    });
    try {
      const res = await fetch(urlObj.toString(), {
        method: 'GET',
        redirect: 'follow'
      });
      if (!res.ok) {
        throw new Error('HTTP ' + res.status + ' dari Google Apps Script');
      }
      const data = await res.json();
      if (data && data.ok === false) {
        throw new Error(data.error || 'Terjadi kesalahan pada Google Apps Script');
      }
      return data;
    } catch (err) {
      // Fallback ke JSONP bila dijalankan via file:/// atau diblokir Brave Shields CORS
      const msg = String(err && err.message ? err.message : err);
      if (/failed to fetch|networkerror|load failed/i.test(msg)) {
        return requestJsonp(baseUrl, params);
      }
      throw err;
    }
  }

  async function requestPost(baseUrl, payload) {
    validateWebAppUrl(baseUrl);
    const enriched = Object.assign({
      _reqId: 'req_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9)
    }, payload);
    const bodyStr = JSON.stringify(enriched);
    const isFileProtocol = typeof window !== 'undefined' && window.location && window.location.protocol === 'file:';

    if (isFileProtocol) {
      try {
        await fetch(baseUrl, {
          method: 'POST',
          mode: 'no-cors',
          headers: {
            'Content-Type': 'text/plain;charset=utf-8'
          },
          body: bodyStr
        });
        return { ok: true, opaqueFallback: true };
      } catch (errFile) {
        throw new Error('Browser memblokir koneksi ke Google Script. Jika memakai Brave, matikan ikon Singa (Brave Shields) di kanan alamat URL, dan pastikan internet aktif.');
      }
    }

    try {
      const res = await fetch(baseUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8'
        },
        body: bodyStr
      });
      if (!res.ok) {
        throw new Error('HTTP ' + res.status + ' dari Google Apps Script');
      }
      const data = await res.json();
      if (data && data.ok === false) {
        throw new Error(data.error || 'Terjadi kesalahan pada Google Apps Script');
      }
      return data;
    } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      if (/failed to fetch|networkerror|load failed/i.test(msg)) {
        try {
          await fetch(baseUrl, {
            method: 'POST',
            mode: 'no-cors',
            headers: {
              'Content-Type': 'text/plain;charset=utf-8'
            },
            body: bodyStr
          });
          return { ok: true, opaqueFallback: true };
        } catch (err2) {
          throw new Error('Gagal menghubungi Google Apps Script. Pastikan Brave Shields tidak memblokir halaman ini dan akses Web App disetel ke "Siapa saja" (Anyone).');
        }
      }
      throw err;
    }
  }

  function ping(url) {
    return requestGet(url, { action: 'ping' });
  }

  function listForms(url) {
    return requestGet(url, { action: 'list' });
  }

  function getFormData(url, sheetName) {
    return requestGet(url, { action: 'get', sheet: sheetName });
  }

  function getAllForms(url) {
    return requestGet(url, { action: 'get_all' });
  }

  function saveForm(url, payload) {
    return requestPost(url, Object.assign({ action: 'save_form' }, payload));
  }

  function deleteForm(url, sheetName) {
    return requestPost(url, { action: 'delete_form', sheetName: sheetName });
  }

  function submitResponse(url, payload) {
    return requestPost(url, Object.assign({ action: 'submit_response' }, payload));
  }

  function updateResponse(url, payload) {
    return requestPost(url, Object.assign({ action: 'update_response' }, payload));
  }

  function deleteResponse(url, payload) {
    return requestPost(url, Object.assign({ action: 'delete_response' }, payload));
  }

  root.AHPSheetsAPI = {
    DEFAULT_SHEET_NAME: DEFAULT_SHEET_NAME,
    DEFAULT_GS_URL: DEFAULT_GS_URL,
    getStoredUrl: getStoredUrl,
    setStoredUrl: setStoredUrl,
    getAdminPin: getAdminPin,
    setAdminPin: setAdminPin,
    isSessionUnlocked: isSessionUnlocked,
    unlockSessionWithPin: unlockSessionWithPin,
    lockSession: lockSession,
    loadStoredForms: loadStoredForms,
    saveStoredForms: saveStoredForms,
    getActiveFormId: getActiveFormId,
    setActiveFormId: setActiveFormId,
    extractGasId: extractGasId,
    expandGasParam: expandGasParam,
    sanitizeSheetName: sanitizeSheetName,
    formatTimestampNow: formatTimestampNow,
    buildHeadersFromForm: buildHeadersFromForm,
    ping: ping,
    listForms: listForms,
    listSheets: listForms,
    getFormData: getFormData,
    getSheetData: getFormData,
    getAllForms: getAllForms,
    saveForm: saveForm,
    createSheet: saveForm,
    deleteForm: deleteForm,
    submitResponse: submitResponse,
    updateResponse: updateResponse,
    deleteResponse: deleteResponse
  };
})(typeof window !== 'undefined' ? window : globalThis);
