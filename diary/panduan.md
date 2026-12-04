# Panduan Instalasi Aplikasi Diary (Blogspot + Google Sheets + Apps Script)

Panduan ini menjelaskan langkah demi langkah cara menyiapkan database Google Sheets, memasang API Google Apps Script (`Code.gs`), dan menayangkan halaman aplikasi (`Index.html`) di Blogspot.

---

## 1. Persiapan Google Spreadsheet (Database)

1. Buka [Google Sheets](https://sheets.google.com) dan buat spreadsheet baru (misalnya beri nama **Database Diary**).
2. Buat atau ubah nama sheet (tab di bagian bawah) menjadi **`Diary`** *(huruf besar/kecil harus sama)*.
3. Isi **Baris ke-1 (Header)** dengan kolom berikut:

| Kolom | Nama Header | Keterangan |
| :---: | :--- | :--- |
| **A** | `id` | ID unik otomatis (UUID) |
| **B** | `tanggal` | Tanggal catatan (`YYYY-MM-DD`) |
| **C** | `judul` | Judul catatan diary |
| **D** | `isi` | Isi lengkap cerita |
| **E** | `mood` | Mood (`Bahagia`, `Semangat`, `Tenang`, `Biasa`, `Sedih`, `Marah`) |
| **F** | `kategori` | Kategori (`Pribadi`, `Pekerjaan`, `Keluarga`, `Ide`, `Lainnya`) |
| **G** | `created_at` | Waktu pembuatan (ISO timestamp) |
| **H** | `updated_at` | Waktu terakhir diubah (ISO timestamp) |

> **Catatan:** Jika Anda lupa membuat sheet `Diary` atau headernya, `Code.gs` sudah dilengkapi fitur otomatis untuk membuat sheet dan header tersebut saat pertama kali diakses.

---

## 2. Pemasangan Google Apps Script (API)

1. Buka [Google Apps Script](https://script.google.com) dan buat proyek baru (atau dari Spreadsheet klik **Extensions → Apps Script**).
2. Hapus kode bawaan di file `Code.gs`, lalu **copy-paste** seluruh isi file `Code.gs` dari folder `diary/`.
3. Pada bagian `CONFIG`:
   - Isi `SPREADSHEET_ID` dengan ID dari URL Google Spreadsheet Anda:
     ```text
     https://docs.google.com/spreadsheets/d/[SPREADSHEET_ID_ADA_DI_SINI]/edit
     ```
   - Ubah nilai `API_KEY` sesuai keinginan Anda (misal `'DIARY_SAYA_2026'`).
4. Klik ikon **Save (Simpan)** (`Ctrl + S`).

### Deploy sebagai Web App
1. Klik tombol **Deploy** (kanan atas) → pilih **New deployment**.
2. Klik ikon roda gigi di samping *Select type* → pilih **Web app**.
3. Isi pengaturan berikut:
   - **Description**: `API Diary v1`
   - **Execute as**: `Me` (email Anda)
   - **Who has access**: `Anyone` *(wajib agar bisa diakses dari Blogspot)*
4. Klik **Deploy**.
5. Jika muncul permintaan izin (*Authorize access*):
   - Pilih akun Google Anda.
   - Jika muncul peringatan *"Google hasn't verified this app"*, klik **Advanced** → **Go to ... (unsafe)** → **Allow**.
6. **Salin Web App URL** yang muncul (berakhiran `/exec`).

---

## 3. Pemasangan di Halaman Blogspot (Frontend)

1. Buka [Blogger Dashboard](https://www.blogger.com/).
2. Masuk ke menu **Pages (Halaman)** → klik **New Page (Halaman Baru)**.
3. Beri judul halaman, misalnya: **Diary Harian**.
4. Ubah mode editor dari *Compose view* ke **HTML view** (ikon pensil di kiri atas editor).
5. **Copy-paste** seluruh isi file `Index.html` dari folder `diary/`.
6. Cari bagian **KONFIGURASI** di bagian bawah kode:
   ```javascript
   const API_URL = 'PASTE_URL_WEB_APP_APPS_SCRIPT_DI_SINI';
   const API_KEY = 'DIARY_RAHASIA_123';
   ```
   - Ganti `API_URL` dengan Web App URL dari Langkah 2.
   - Pastikan `API_KEY` sama persis dengan yang ada di `Code.gs`.
7. Klik **Publish (Publikasikan)**, lalu buka halaman tersebut untuk mulai menggunakan aplikasi.

---

## 4. Tips & Troubleshooting

- **Mengubah kode `Code.gs` di kemudian hari:**
  Setiap kali Anda mengedit `Code.gs`, Anda **wajib** melakukan **Deploy → Manage deployments → Edit (ikon pensil) → pilih "New version" → Deploy** agar perubahan aktif.
- **Error "Unauthorized: API Key tidak valid":**
  Pastikan `API_KEY` di `Code.gs` dan `Index.html` sama persis (termasuk huruf besar/kecil dan tanpa spasi).
- **Tampilan terpotong oleh tema Blogspot:**
  Beberapa tema Blogspot memiliki sidebar atau container yang sempit. Untuk tampilan paling maksimal (*full-width*), gunakan tema Blogspot yang bersih/minimalis atau sembunyikan sidebar pada halaman statis.
