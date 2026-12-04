/**
 * API Backend Aplikasi Diary + Login (Google Apps Script + Google Sheets)
 * 
 * Fitur:
 * - Auto-create sheet "Diary" dan "Users" (akun default: admin / admin123)
 * - Mendukung JSON & JSONP (bebas CORS redirect di semua browser)
 * - CRUD Diary (list, create, update, delete) + Login
 */

const CONFIG = {
  SPREADSHEET_ID: '1dOee_CPstJVoIxI8oJH8kdChw6TSM2Z1WwSpLuPEBms',
  SHEET_NAME: 'Diary',
  USERS_SHEET: 'Users',
  API_KEY: 'DIARY_RAHASIA_123', // Samakan dengan API_KEY di Index.html (kosongkan '' jika tidak ingin pakai kunci)
  HEADERS: ['id', 'tanggal', 'judul', 'isi', 'mood', 'kategori', 'created_at', 'updated_at'],
  USER_HEADERS: ['username', 'password_hash', 'salt', 'nama', 'created_at']
};

/**
 * Mengambil Spreadsheet berdasarkan SPREADSHEET_ID
 */
function getSpreadsheet() {
  if (!CONFIG.SPREADSHEET_ID || CONFIG.SPREADSHEET_ID === 'PASTE_SPREADSHEET_ID_DI_SINI') {
    throw new Error('SPREADSHEET_ID belum diisi di CONFIG Code.gs.');
  }
  return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
}

/**
 * Mengambil atau membuat Sheet "Diary" beserta header secara otomatis
 */
function getDiarySheet() {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG.SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEET_NAME);
    sheet.appendRow(CONFIG.HEADERS);
    sheet.getRange(1, 1, 1, CONFIG.HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(CONFIG.HEADERS);
    sheet.getRange(1, 1, 1, CONFIG.HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }

  return sheet;
}

/**
 * Mengambil atau membuat Sheet "Users" secara otomatis (tanpa akun default)
 */
function getUsersSheet() {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(CONFIG.USERS_SHEET);

  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.USERS_SHEET);
    sheet.appendRow(CONFIG.USER_HEADERS);
    sheet.getRange(1, 1, 1, CONFIG.USER_HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(CONFIG.USER_HEADERS);
    sheet.getRange(1, 1, 1, CONFIG.USER_HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }

  return sheet;
}

/**
 * Enkripsi / Hash password menggunakan SHA-256 + Salt
 */
function hashPassword(password, salt) {
  const raw = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(salt) + ':' + String(password),
    Utilities.Charset.UTF_8
  );
  return raw.map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
}

/**
 * Helper untuk membuat response JSON / JSONP standar
 */
function jsonResponse(status, data, message, callback) {
  const payload = JSON.stringify({
    status: status,
    data: data !== undefined ? data : null,
    message: message || ''
  });

  if (callback) {
    const safeCallback = String(callback).replace(/[^a-zA-Z0-9_$]/g, '');
    return ContentService
      .createTextOutput(safeCallback + '(' + payload + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  return ContentService
    .createTextOutput(payload)
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Validasi API Key
 */
function isAuthorized(key) {
  if (!CONFIG.API_KEY) return true;
  return key === CONFIG.API_KEY;
}

/**
 * Menangani HTTP GET (list & login, mendukung JSON & JSONP bebas CORS)
 */
function doGet(e) {
  const params = (e && e.parameter) || {};
  const callback = params.callback || '';

  try {
    if (!isAuthorized(params.apiKey)) {
      return jsonResponse('error', null, 'Unauthorized: API Key tidak valid.', callback);
    }

    const action = params.action || 'list';

    if (action === 'check_users') {
      const sheet = getUsersSheet();
      const hasUsers = sheet.getLastRow() > 1;
      return jsonResponse('success', { hasUsers: hasUsers }, 'Status user berhasil dicek.', callback);
    }

    if (action === 'register') {
      const user = registerUser(params.username, params.password, params.nama);
      return jsonResponse('success', user, 'Pendaftaran berhasil.', callback);
    }

    if (action === 'login') {
      const user = authenticateUser(params.username, params.password);
      return jsonResponse('success', user, 'Login berhasil.', callback);
    }

    if (action === 'list') {
      const entries = getAllEntries();
      return jsonResponse('success', entries, 'Data berhasil dimuat.', callback);
    }

    return jsonResponse('error', null, 'Action GET tidak dikenali.', callback);
  } catch (err) {
    return jsonResponse('error', null, err.message, callback);
  }
}

/**
 * Menangani HTTP POST (Create, Update, Delete)
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    if (!e.postData || !e.postData.contents) {
      return jsonResponse('error', null, 'Body request kosong.');
    }

    const body = JSON.parse(e.postData.contents);

    if (!isAuthorized(body.apiKey)) {
      return jsonResponse('error', null, 'Unauthorized: API Key tidak valid.');
    }

    const action = body.action;
    const payload = body.payload || {};

    if (action === 'create') {
      const created = createEntry(payload);
      return jsonResponse('success', created, 'Catatan diary berhasil disimpan.');
    }

    if (action === 'update') {
      const updated = updateEntry(payload);
      return jsonResponse('success', updated, 'Catatan diary berhasil diperbarui.');
    }

    if (action === 'delete') {
      deleteEntry(payload.id);
      return jsonResponse('success', { id: payload.id }, 'Catatan diary berhasil dihapus.');
    }

    return jsonResponse('error', null, 'Action POST tidak dikenali.');
  } catch (err) {
    return jsonResponse('error', null, 'Server error: ' + err.message);
  } finally {
    lock.releaseLock();
  }
}

/**
 * Pendaftaran user baru dengan password terenkripsi (SHA-256 + Salt)
 */
function registerUser(username, password, nama) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    const cleanUser = String(username || '').trim();
    const cleanPass = String(password || '');
    const cleanNama = String(nama || '').trim() || cleanUser;

    if (!cleanUser || cleanUser.length < 3) {
      throw new Error('Username minimal 3 karakter.');
    }
    if (!cleanPass || cleanPass.length < 6) {
      throw new Error('Password minimal 6 karakter.');
    }

    const sheet = getUsersSheet();
    const lastRow = sheet.getLastRow();

    if (lastRow > 1) {
      const existingUsers = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (let i = 0; i < existingUsers.length; i++) {
        if (String(existingUsers[i][0]).trim().toLowerCase() === cleanUser.toLowerCase()) {
          throw new Error('Username sudah terdaftar. Gunakan username lain.');
        }
      }
    }

    const salt = Utilities.getUuid();
    const passwordHash = hashPassword(cleanPass, salt);
    const now = new Date().toISOString();

    sheet.appendRow([cleanUser, passwordHash, salt, cleanNama, now]);

    return {
      username: cleanUser,
      nama: cleanNama
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Autentikasi user berdasarkan sheet "Users" (verifikasi hash SHA-256 + Salt)
 */
function authenticateUser(username, password) {
  if (!username || !password) {
    throw new Error('Username dan password wajib diisi.');
  }

  const sheet = getUsersSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    throw new Error('Belum ada akun terdaftar. Silakan daftar terlebih dahulu.');
  }

  const rows = sheet.getRange(2, 1, lastRow - 1, CONFIG.USER_HEADERS.length).getValues();
  const inputUser = String(username).trim().toLowerCase();
  const inputPass = String(password);

  for (let i = 0; i < rows.length; i++) {
    const u = String(rows[i][0]).trim().toLowerCase();
    const storedHash = String(rows[i][1]);
    const salt = String(rows[i][2]);
    if (u === inputUser && hashPassword(inputPass, salt) === storedHash) {
      return {
        username: String(rows[i][0]).trim(),
        nama: String(rows[i][3] || rows[i][0]).trim()
      };
    }
  }

  throw new Error('Username atau password salah.');
}

/**
 * Ambil semua catatan diary
 */
function getAllEntries() {
  const sheet = getDiarySheet();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, CONFIG.HEADERS.length).getValues();
  const tz = Session.getScriptTimeZone();

  const entries = values
    .filter(row => row[0] !== '')
    .map(row => {
      let tanggal = row[1];
      if (tanggal instanceof Date) {
        tanggal = Utilities.formatDate(tanggal, tz, 'yyyy-MM-dd');
      } else {
        tanggal = String(tanggal);
      }

      return {
        id: String(row[0]),
        tanggal: tanggal,
        judul: String(row[2]),
        isi: String(row[3]),
        mood: String(row[4] || 'Biasa'),
        kategori: String(row[5] || 'Pribadi'),
        created_at: String(row[6]),
        updated_at: String(row[7])
      };
    });

  entries.sort((a, b) => {
    if (b.tanggal !== a.tanggal) return b.tanggal.localeCompare(a.tanggal);
    return b.created_at.localeCompare(a.created_at);
  });

  return entries;
}

/**
 * Tambah catatan diary baru
 */
function createEntry(payload) {
  if (!payload.judul || !payload.isi) {
    throw new Error('Judul dan isi catatan wajib diisi.');
  }

  const sheet = getDiarySheet();
  const now = new Date().toISOString();
  const tz = Session.getScriptTimeZone();
  const tanggal = payload.tanggal || Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');

  const newEntry = {
    id: payload.id ? String(payload.id) : Utilities.getUuid(),
    tanggal: tanggal,
    judul: String(payload.judul).trim(),
    isi: String(payload.isi).trim(),
    mood: String(payload.mood || 'Biasa'),
    kategori: String(payload.kategori || 'Pribadi'),
    created_at: now,
    updated_at: now
  };

  sheet.appendRow([
    newEntry.id,
    "'" + newEntry.tanggal,
    newEntry.judul,
    newEntry.isi,
    newEntry.mood,
    newEntry.kategori,
    newEntry.created_at,
    newEntry.updated_at
  ]);

  return newEntry;
}

/**
 * Perbarui catatan diary berdasarkan ID
 */
function updateEntry(payload) {
  if (!payload.id) throw new Error('ID catatan tidak ditemukan.');
  if (!payload.judul || !payload.isi) throw new Error('Judul dan isi catatan wajib diisi.');

  const sheet = getDiarySheet();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) throw new Error('Data tidak ditemukan.');

  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  let targetRow = -1;

  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(payload.id)) {
      targetRow = i + 2;
      break;
    }
  }

  if (targetRow === -1) {
    throw new Error('Catatan dengan ID tersebut tidak ditemukan.');
  }

  const now = new Date().toISOString();
  const existingCreatedAt = sheet.getRange(targetRow, 7).getValue();

  const updatedEntry = {
    id: String(payload.id),
    tanggal: String(payload.tanggal),
    judul: String(payload.judul).trim(),
    isi: String(payload.isi).trim(),
    mood: String(payload.mood || 'Biasa'),
    kategori: String(payload.kategori || 'Pribadi'),
    created_at: String(existingCreatedAt),
    updated_at: now
  };

  sheet.getRange(targetRow, 1, 1, CONFIG.HEADERS.length).setValues([[
    updatedEntry.id,
    "'" + updatedEntry.tanggal,
    updatedEntry.judul,
    updatedEntry.isi,
    updatedEntry.mood,
    updatedEntry.kategori,
    updatedEntry.created_at,
    updatedEntry.updated_at
  ]]);

  return updatedEntry;
}

/**
 * Hapus catatan diary berdasarkan ID
 */
function deleteEntry(id) {
  if (!id) throw new Error('ID catatan wajib disertakan.');

  const sheet = getDiarySheet();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) throw new Error('Data tidak ditemukan.');

  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  let targetRow = -1;

  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) {
      targetRow = i + 2;
      break;
    }
  }

  if (targetRow === -1) {
    throw new Error('Catatan dengan ID tersebut tidak ditemukan.');
  }

  sheet.deleteRow(targetRow);
}
