/**
 * AHP Form Studio — Google Apps Script Backend (Full CRUD: Multi-Form + Responses)
 *
 * Cara pasang / update:
 * 1. Buka 1 file Google Sheets Anda.
 * 2. Klik Extensions (Ekstensi) -> Apps Script.
 * 3. Hapus semua kode lama, tempel seluruh isi file ini, lalu Simpan (Ctrl+S).
 * 4. Klik Deploy -> New deployment (atau Manage deployments -> Edit -> New version) -> Type: Web app.
 * 5. Execute as: Me | Who has access: Anyone -> Deploy.
 * 6. Salin Web App URL dan tempel di menu Pengaturan Cloud pada AHP Form Studio.
 */

const CONFIG_SHEET_NAME = '_AHP_CONFIG';

function doGet(e) {
  const params = (e && e.parameter) || {};
  const cb = params.callback ? String(params.callback).replace(/[^a-zA-Z0-9_$.]/g, '') : '';
  try {
    const action = String(params.action || 'ping').trim();
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'ping') {
      return jsonOutput({
        ok: true,
        message: 'AHP Form Studio Google Sheets API aktif (CRUD v2)',
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl()
      }, cb);
    }

    if (action === 'list') {
      const configs = readAllConfigs_(ss);
      const list = configs.map(function (cfg) {
        const sh = ss.getSheetByName(cfg.sheetName);
        const rowCount = sh ? Math.max(0, sh.getLastRow() - 1) : 0;
        return Object.assign({}, cfg, { rowCount: rowCount });
      });
      return jsonOutput({
        ok: true,
        spreadsheetName: ss.getName(),
        sheets: list
      }, cb);
    }

    if (action === 'get') {
      const sheetName = sanitizeSheetName_(params.sheet || '');
      if (!sheetName) {
        return jsonOutput({ ok: false, error: 'Parameter sheet wajib diisi.' }, cb);
      }
      const sh = ss.getSheetByName(sheetName);
      if (!sh) {
        return jsonOutput({ ok: false, error: 'Tab "' + sheetName + '" tidak ditemukan di Google Sheets.' }, cb);
      }
      const values = sh.getDataRange().getValues();
      const headers = values.length > 0 ? values[0].map(String) : [];
      const rows = values.length > 1 ? values.slice(1).map(normalizeRowValues_) : [];
      const cfg = findConfig_(ss, sheetName);

      return jsonOutput({
        ok: true,
        sheetName: sheetName,
        config: cfg,
        headers: headers,
        rows: rows,
        rowCount: rows.length
      }, cb);
    }

    if (action === 'get_all') {
      const configs = readAllConfigs_(ss);
      const forms = configs.map(function (cfg) {
        const sh = ss.getSheetByName(cfg.sheetName);
        const values = sh ? sh.getDataRange().getValues() : [];
        const headers = values.length > 0 ? values[0].map(String) : [];
        const rows = values.length > 1 ? values.slice(1).map(normalizeRowValues_) : [];
        return {
          sheetName: cfg.sheetName,
          config: cfg,
          headers: headers,
          rows: rows,
          rowCount: rows.length
        };
      });
      return jsonOutput({
        ok: true,
        spreadsheetName: ss.getName(),
        forms: forms
      }, cb);
    }

    return jsonOutput({ ok: false, error: 'Action GET tidak dikenal: ' + action }, cb);
  } catch (err) {
    return jsonOutput({ ok: false, error: String(err && err.message ? err.message : err) }, cb);
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const raw = (e && e.postData && e.postData.contents) || '{}';
    const body = JSON.parse(raw);
    if (body._reqId) {
      const cache = CacheService.getScriptCache();
      if (cache.get(String(body._reqId))) {
        return jsonOutput({ ok: true, deduplicated: true });
      }
      cache.put(String(body._reqId), '1', 120);
    }
    const action = String(body.action || '').trim();
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // CREATE or UPDATE Questionnaire Form & Tab
    if (action === 'save_form' || action === 'create_sheet') {
      const sheetName = sanitizeSheetName_(body.sheetName || body.title || body.modelName || 'Kuesioner_Baru');
      const oldSheetName = body.oldSheetName ? sanitizeSheetName_(body.oldSheetName) : '';
      const headers = Array.isArray(body.headers) ? body.headers : [];
      const rows = Array.isArray(body.rows) ? body.rows : null;
      const replaceRows = Boolean(body.replaceRows || body.overwrite);

      let sh = null;
      if (oldSheetName && oldSheetName !== sheetName) {
        const oldSh = ss.getSheetByName(oldSheetName);
        if (oldSh && !ss.getSheetByName(sheetName)) {
          oldSh.setName(sheetName);
          sh = oldSh;
          deleteConfigEntry_(ss, oldSheetName);
        }
      }
      if (!sh) {
        sh = ss.getSheetByName(sheetName);
      }

      const isNewSheet = !sh;
      if (!sh) {
        sh = ss.insertSheet(sheetName);
      } else if (replaceRows) {
        sh.clearContents();
      }

      if (headers.length > 0) {
        const prevCols = sh.getLastColumn();
        if (prevCols > headers.length && sh.getLastRow() >= 1) {
          sh.getRange(1, headers.length + 1, 1, prevCols - headers.length).clearContent();
        }
        sh.getRange(1, 1, 1, headers.length).setValues([headers]);
        sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#f1f5f9');
        sh.setFrozenRows(1);
      }

      if ((isNewSheet || replaceRows) && Array.isArray(rows) && rows.length > 0 && headers.length > 0) {
        const paddedRows = rows.map(function (r) {
          return padRow_(r, headers.length);
        });
        sh.getRange(2, 1, paddedRows.length, headers.length).setValues(paddedRows);
      }

      const nowIso = new Date().toISOString();
      const existingCfg = findConfig_(ss, sheetName);
      const formObj = body.formConfig || {
        id: sheetName,
        sheetName: sheetName,
        title: String(body.title || body.modelName || sheetName),
        description: String(body.description || ''),
        goalLabel: String(body.goalLabel || body.title || sheetName),
        status: String(body.status || 'open'),
        strictMode: body.strictMode !== undefined ? Boolean(body.strictMode) : true,
        altEvalMode: String(body.altEvalMode || 'ratings'),
        profileQuestions: Array.isArray(body.profileQuestions) ? body.profileQuestions : [],
        criteria: Array.isArray(body.criteria) ? body.criteria : [],
        alternatives: Array.isArray(body.alternatives) ? body.alternatives : [],
        createdAt: (existingCfg && existingCfg.createdAt) || nowIso,
        updatedAt: nowIso
      };
      formObj.sheetName = sheetName;
      formObj.id = sheetName;
      formObj.updatedAt = nowIso;

      upsertConfig_(ss, formObj);

      return jsonOutput({
        ok: true,
        sheetName: sheetName,
        totalRows: Math.max(0, sh.getLastRow() - 1)
      });
    }

    // DELETE Questionnaire Form & Tab
    if (action === 'delete_form') {
      const sheetName = sanitizeSheetName_(body.sheetName || '');
      if (!sheetName) {
        return jsonOutput({ ok: false, error: 'sheetName wajib diisi.' });
      }
      getOrCreateConfigSheet_(ss);
      deleteConfigEntry_(ss, sheetName);

      const sh = ss.getSheetByName(sheetName);
      if (sh && ss.getSheets().length > 1) {
        ss.deleteSheet(sh);
      }
      return jsonOutput({ ok: true, deletedSheet: sheetName });
    }

    // CREATE Respondent Submission
    if (action === 'submit_response') {
      const sheetName = sanitizeSheetName_(body.sheetName || '');
      if (!sheetName) {
        return jsonOutput({ ok: false, error: 'sheetName wajib diisi.' });
      }
      const cfg = findConfig_(ss, sheetName);
      if (cfg && cfg.status === 'closed' && !body.bypassClosed) {
        return jsonOutput({ ok: false, error: 'Kuesioner ini sudah ditutup dan tidak menerima jawaban baru.' });
      }

      const row = Array.isArray(body.row) ? body.row : null;
      if (!row || row.length === 0) {
        return jsonOutput({ ok: false, error: 'Data jawaban (row) kosong.' });
      }

      let sh = ss.getSheetByName(sheetName);
      if (!sh) {
        const headers = Array.isArray(body.headers) ? body.headers : [];
        sh = ss.insertSheet(sheetName);
        if (headers.length > 0) {
          sh.getRange(1, 1, 1, headers.length).setValues([headers]);
          sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#f1f5f9');
          sh.setFrozenRows(1);
        }
      }

      sh.appendRow(row);

      return jsonOutput({
        ok: true,
        sheetName: sheetName,
        totalRows: Math.max(0, sh.getLastRow() - 1)
      });
    }

    // UPDATE Respondent Row (0-based rowIndex -> sheet rowIndex + 2)
    if (action === 'update_response') {
      const sheetName = sanitizeSheetName_(body.sheetName || '');
      const rowIndex = Number(body.rowIndex);
      const row = Array.isArray(body.row) ? body.row : null;
      if (!sheetName || !isFinite(rowIndex) || rowIndex < 0 || !row) {
        return jsonOutput({ ok: false, error: 'Parameter update_response tidak lengkap.' });
      }
      const sh = ss.getSheetByName(sheetName);
      if (!sh) {
        return jsonOutput({ ok: false, error: 'Tab "' + sheetName + '" tidak ditemukan.' });
      }
      const sheetRow = rowIndex + 2;
      if (sheetRow > sh.getLastRow()) {
        return jsonOutput({ ok: false, error: 'Baris responden #' + (rowIndex + 1) + ' tidak ditemukan di Sheet.' });
      }
      const colWidth = Math.max(sh.getLastColumn(), row.length);
      const padded = padRow_(row, colWidth);
      sh.getRange(sheetRow, 1, 1, colWidth).setValues([padded]);
      return jsonOutput({
        ok: true,
        sheetName: sheetName,
        updatedRowIndex: rowIndex,
        totalRows: Math.max(0, sh.getLastRow() - 1)
      });
    }

    // DELETE Respondent Row (0-based rowIndex -> sheet rowIndex + 2)
    if (action === 'delete_response') {
      const sheetName = sanitizeSheetName_(body.sheetName || '');
      const rowIndex = Number(body.rowIndex);
      if (!sheetName || !isFinite(rowIndex) || rowIndex < 0) {
        return jsonOutput({ ok: false, error: 'Parameter delete_response tidak lengkap.' });
      }
      const sh = ss.getSheetByName(sheetName);
      if (!sh) {
        return jsonOutput({ ok: false, error: 'Tab "' + sheetName + '" tidak ditemukan.' });
      }
      const sheetRow = rowIndex + 2;
      if (sheetRow > sh.getLastRow()) {
        return jsonOutput({ ok: false, error: 'Baris responden #' + (rowIndex + 1) + ' tidak ditemukan di Sheet.' });
      }
      sh.deleteRow(sheetRow);
      return jsonOutput({
        ok: true,
        sheetName: sheetName,
        deletedRowIndex: rowIndex,
        totalRows: Math.max(0, sh.getLastRow() - 1)
      });
    }

    return jsonOutput({ ok: false, error: 'Action POST tidak dikenal: ' + action });
  } catch (err) {
    return jsonOutput({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

function padRow_(r, len) {
  const out = new Array(len).fill('');
  for (let i = 0; i < Math.min(len, r.length); i++) {
    out[i] = r[i] === null || r[i] === undefined ? '' : r[i];
  }
  return out;
}

function getOrCreateConfigSheet_(ss) {
  let sh = ss.getSheetByName(CONFIG_SHEET_NAME);
  const headers = [
    'sheetName',
    'modelName',
    'goalLabel',
    'criteriaJson',
    'alternativesJson',
    'targetQuestion',
    'freqQuestion',
    'idQuestion',
    'createdAt',
    'formConfigJson'
  ];
  if (!sh) {
    sh = ss.insertSheet(CONFIG_SHEET_NAME);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#f1f5f9');
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < 10) {
    sh.getRange(1, 10).setValue('formConfigJson').setFontWeight('bold').setBackground('#f1f5f9');
  }
  return sh;
}

function readAllConfigs_(ss) {
  const sh = ss.getSheetByName(CONFIG_SHEET_NAME);
  if (!sh || sh.getLastRow() < 2) return [];
  const values = sh.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    if (!r[0]) continue;
    const sheetName = String(r[0]);
    const rich = r[9] ? safeJsonParse_(r[9], null) : null;
    if (rich && typeof rich === 'object') {
      rich.sheetName = sheetName;
      rich.id = sheetName;
      out.push(rich);
    } else {
      out.push({
        id: sheetName,
        sheetName: sheetName,
        title: String(r[1] || sheetName),
        modelName: String(r[1] || sheetName),
        description: '',
        goalLabel: String(r[2] || r[1] || sheetName),
        status: 'open',
        strictMode: true,
        altEvalMode: 'ratings',
        criteria: safeJsonParse_(r[3], []),
        alternatives: safeJsonParse_(r[4], []),
        targetQuestion: String(r[5] || ''),
        freqQuestion: String(r[6] || ''),
        idQuestion: String(r[7] || ''),
        createdAt: String(r[8] || '')
      });
    }
  }
  return out;
}

function findConfig_(ss, sheetName) {
  const all = readAllConfigs_(ss);
  for (let i = 0; i < all.length; i++) {
    if (all[i].sheetName === sheetName) return all[i];
  }
  return null;
}

function upsertConfig_(ss, formObj) {
  const sh = getOrCreateConfigSheet_(ss);
  const values = sh.getDataRange().getValues();
  const rowData = [
    formObj.sheetName,
    formObj.title || formObj.modelName || formObj.sheetName,
    formObj.goalLabel || formObj.title || formObj.sheetName,
    JSON.stringify(formObj.criteria || []),
    JSON.stringify(formObj.alternatives || []),
    '',
    '',
    '',
    formObj.createdAt || new Date().toISOString(),
    JSON.stringify(formObj)
  ];

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === formObj.sheetName) {
      sh.getRange(i + 1, 1, 1, rowData.length).setValues([rowData]);
      return;
    }
  }
  sh.appendRow(rowData);
}

function deleteConfigEntry_(ss, sheetName) {
  const sh = ss.getSheetByName(CONFIG_SHEET_NAME);
  if (!sh || sh.getLastRow() < 2) return;
  const values = sh.getDataRange().getValues();
  for (let i = values.length - 1; i >= 1; i--) {
    if (String(values[i][0]) === sheetName) {
      sh.deleteRow(i + 1);
    }
  }
}

function sanitizeSheetName_(name) {
  return String(name || '')
    .replace(/[\\/?*\[\]:]/g, '_')
    .trim()
    .slice(0, 90);
}

function safeJsonParse_(str, fallback) {
  try {
    return JSON.parse(String(str));
  } catch (e) {
    return fallback;
  }
}

function normalizeRowValues_(row) {
  return row.map(function (cell) {
    if (cell instanceof Date) {
      return Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
    }
    return cell;
  });
}

function jsonOutput(obj, callbackName) {
  const json = JSON.stringify(obj);
  if (callbackName) {
    return ContentService
      .createTextOutput(callbackName + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService
    .createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}
