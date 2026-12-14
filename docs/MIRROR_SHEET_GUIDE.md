# Panduan Setup Mirror Sheet & Jana UNIQ ID (`PPP00 + NOID`)

Dokumen ini menyimpan langkah-langkah lengkap dan kod Google Apps Script rasmi (`/gas/MirrorSheet.gs` serta terbina dalam `Code.gs`) untuk:
1. Menjana **UNIQ ID** format `"PPP00" + NOID` daripada senarai nama baharu.
2. Membuat **Mirror Sheet** ke helaian Google Sheet yang **sudah dinamakan oleh anda** (nama sheet Mirror dibiarkan kosong `""` di dalam kod supaya anda isi secara manual).
3. Menyusun semua data pada helaian Mirror mengikut urutan semula jadi **UNIQ ID** (`PPP001`, `PPP002`, ..., `PPP0010`).

---

## Ringkasan Fail di Dalam Projek
- **Skrip Standalone Mirror & UNIQ ID:** `/gas/MirrorSheet.gs`
- **Templat Utama `Code.gs` (juga menyokong auto-mirror setiap kali borang dihantar):** `/src/data/gasCodeTemplate.ts`

---

## Langkah demi Langkah (Step-by-Step)

### Langkah 1: Namakan Helaian (Tab) Mirror di Google Sheets
1. Buka fail **Google Sheets** jadual tugas anda.
2. Cipta satu tab helaian baharu (klik ikon **`+`** di bahagian bawah kiri) atau pilih tab helaian Mirror sedia ada yang anda mahu gunakan.
3. Namakan tab tersebut mengikut pilihan anda (contoh: `MIRROR JADUAL` atau `MIRROR PPPU5`).
4. Pastikan juga anda mempunyai helaian senarai nama (lalai: `Senarai Nama PPPU5`) yang mempunyai senarai nama staf (dan lajur `NO` / `NO ID` jika anda menetapkan nombor ID sendiri).

---

### Langkah 2: Buka Google Apps Script & Masukkan Kod
1. Di Google Sheets, klik menu **Extensions → Apps Script**.
2. Anda boleh memilih salah satu cara berikut:
   - **Cara A (Fail berasingan — Disyorkan untuk Mirror sahaja):** Klik **`+` → Script**, namakan fail sebagai `MirrorSheet`, kemudian tampal keseluruhan kod daripada `/gas/MirrorSheet.gs`.
   - **Cara B (Guna `Code.gs` Bersepadu):** Salin kod penuh `Code.gs` terkini daripada **Panel Admin → Kod Script G.A.S** (fungsi Mirror & UNIQ ID sudah terbina sekali dan akan auto-sync setiap kali pemohon menghantar borang).

---

### Langkah 3: Isi Nama Sheet Mirror Secara Manual di Dalam Kod
Di bahagian paling atas kod, pemboleh ubah `MIRROR_SHEET_NAME` **sengaja dikosongkan (`""`)**. Tukar nilainya kepada **nama tepat** tab helaian Mirror yang anda telah namakan pada Langkah 1:

```javascript
// >>> [TUKAR DI SINI] TETAPAN MANUAL NAMA SHEET MIRROR (WAJIB DIISI) <<<
var MIRROR_SHEET_NAME = "MIRROR JADUAL"; // <-- Ganti dengan nama tab Mirror anda

// >>> [PILIHAN] NAMA SHEET SUMBER DATA JADUAL TUGAS <<<
// Biarkan "" untuk kesan helaian 'TUGAS PPPU5 ...' aktif/terkini secara automatik,
// atau masukkan nama helaian sumber secara manual.
var MIRROR_SOURCE_SHEET_NAME = "";

// >>> NAMA SHEET SENARAI NAMA YANG MENGANDUNGI / UNTUK DIJANA UNIQ ID <<<
var MIRROR_STAFF_LIST_SHEET_NAME = "Senarai Nama PPPU5";
```

> **Nota Penting:** Jika `MIRROR_SHEET_NAME` masih dibiarkan kosong `""`, skrip akan memaparkan mesej peringatan supaya anda mengisi nama helaian Mirror terlebih dahulu.

---

### Langkah 4: Jana `UNIQ ID` (`PPP00 + NOID`) daripada Senarai Nama
1. Di bar atas Google Apps Script Editor, pilih fungsi **`janaUniqIdDariListNama`** dan klik **Run** (luluskan kebenaran Google Sheets jika diminta kali pertama).
2. Skrip akan menyemak helaian `Senarai Nama PPPU5`:
   - Jika terdapat lajur **`NO`** / **`NO ID`** / **`BIL`**, ia mengambil nombor tersebut sebagai `NOID`.
   - Jika tiada lajur nombor, ia menggunakan nombor turutan baris senarai (`1, 2, 3, ...`).
   - Jika lajur **`UNIQ ID`** belum wujud, skrip menciptanya secara automatik dan mengisi nilai format **`PPP001`**, **`PPP002`**, **`PPP0010`**, dan seterusnya.

---

### Langkah 5: Jalankan Mirror & Aktifkan Auto-Sync
1. Pilih fungsi **`syncMirrorSheetByUniqId`** di Apps Script Editor → klik **Run**.
2. Buka tab Mirror anda di Google Sheets dan sahkan semua rekod sudah disalin serta disusun mengikut **`UNIQ ID`** (`PPP001`, `PPP002`, ..., `PPP0010`).
3. Untuk memastikan helaian Mirror dikemaskini secara automatik apabila anda mengedit Google Sheet secara manual, pilih fungsi **`setupAutoMirrorTrigger`** → klik **Run** (sekali sahaja).
4. Selepas menyegarkan (`Refresh`) Google Sheets, menu pantas **Menu Mirror PPP U5** juga akan muncul pada bar menu atas dengan 3 butang 1-klik:
   - `1. Jana UNIQ ID (PPP00+NOID)`
   - `2. Kemaskini Sheet Mirror Sekarang`
   - `3. Aktifkan Auto-Mirror Trigger`

---

## Tetapan Pilihan Tambahan
- `MIRROR_INCLUDE_UNSUBMITTED_STAFF = true`
  - **`true`**: Memaparkan kesemua nama daripada `Senarai Nama PPPU5` ikut susunan `UNIQ ID` (baris staf yang belum menghantar borang akan memaparkan `UNIQ ID` dan `Nama` dengan lajur syif kosong).
  - **`false`**: Hanya memaparkan pemohon yang sudah menghantar borang, disusun ikut `UNIQ ID`.
- Jika anda menggunakan **`Code.gs` bersepadu** dan sudah mengisi `MIRROR_SHEET_NAME`, setiap permohonan baharu yang dihantar melalui borang web akan terus mengemaskini helaian Mirror anda secara automatik.
