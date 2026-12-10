# NETRADAR

NETRADAR adalah dashboard observabilitas jaringan lokal untuk Windows. Proyek ini menggabungkan kolektor native Windows, API FastAPI, dan dashboard React untuk memantau Wi-Fi, throughput, latensi, dan kondisi host. Riwayat disimpan di SQLite dan dapat diekspor sebagai CSV atau PDF.

**Versi kode di branch ini: 1.0.0**

## Fitur

| Area | Kemampuan |
| --- | --- |
| Pemantauan | Telemetri lewat WebSocket dengan fallback REST, informasi Wi-Fi, trafik, latensi, dan antarmuka |
| Analisis | Analisis kanal Wi-Fi, penemuan perangkat lokal, dan diagnostik jaringan |
| Anomali | Ambang statis, baseline adaptif trafik, acknowledgment, pemulihan, dan histori alert |
| Pengaturan | Interval kolektor, ambang anomali, notifikasi desktop per severity, dan tema gelap, terang, atau sistem |
| Penyimpanan | Retensi 7, 14, atau 30 hari, status SQLite dan antrean, pembersihan manual, dan hapus riwayat dengan konfirmasi |
| Laporan | Grafik historis serta ekspor CSV dan PDF |

## Arsitektur

```mermaid
flowchart LR
    Windows[Kolektor Windows] --> Telemetry[Telemetri]
    Telemetry --> Engine[Mesin anomali]
    Telemetry --> Queue[Antrean SQLite]
    Engine --> Queue
    Queue --> SQLite[(SQLite WAL)]
    SQLite --> API[FastAPI]
    Engine --> API
    Telemetry --> API
    API --> UI[React]
    UI --> Settings[Pengaturan]
    Settings --> API
```

## Menjalankan di Windows

Gunakan Windows, Python 3.13, Node.js 22.12+ atau 24, dan Git. Untuk instalasi baru, mulai dengan menyalin repositori.

```powershell
git clone https://github.com/mfalviankp/NETRADAR.git
cd NETRADAR
python -m venv backend/.venv
backend/.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
./scripts/start-netradar.ps1
```

Dashboard tersedia di [127.0.0.1:5173](http://127.0.0.1:5173/). API tersedia di [127.0.0.1:8000](http://127.0.0.1:8000/api/health). Tekan Ctrl+C untuk menghentikan peluncur. Jalankan build lagi setelah mengubah frontend.

Untuk menjalankan saat login Windows, gunakan Task Scheduler dengan pemicu **At log on** untuk akun pengguna saat ini. Arahkan aksi ke PowerShell dengan argumen `-NoProfile -File "C:\path\NETRADAR\scripts\start-netradar.ps1"` dan gunakan pengaturan **Run only when user is logged on** serta **Do not start a new instance**. Pendaftaran tugas bersifat opsional dan dilakukan dari akun pengguna sendiri.

## Penggunaan sehari-hari

- Buka **Anomaly Alerts** untuk melihat alert aktif, acknowledgment, dan riwayat kejadian.
- Buka **History & Reports** untuk memfilter riwayat dan membuat ekspor CSV atau PDF.
- Buka **Settings** untuk mengubah interval kolektor, ambang anomali, preferensi notifikasi, retensi, dan tema. Klik **Save Changes** untuk menerapkan perubahan. Tab **Storage** menampilkan status database dan antrean.

## Docker

Dockerfile mengemas **frontend**. Jalankan backend FastAPI secara native di Windows supaya kolektor Wi-Fi bisa menggunakan akses NIC dari Windows. Backend tetap terikat pada loopback. Jalankan frontend Docker sebagai pengganti frontend Windows pada port 5173.

```powershell
# Terminal backend, dari root checkout
Push-Location backend
./.venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```powershell
# Terminal Docker, dari root checkout
docker build -t netradar-frontend:1.0.0 .
docker run --rm -p 127.0.0.1:5173:80 netradar-frontend:1.0.0
```

Browser di host Windows mengakses API melalui loopback host. Linux container memakai antarmuka virtualnya sendiri dan tidak dapat mengakses kolektor native Wi-Fi Windows melalui konfigurasi ini.

## Data dan privasi

Backend menyimpan konfigurasi di `config/settings.json` dan telemetri di `database/netradar.sqlite3`. SQLite dapat memiliki file pendamping WAL/SHM. Perubahan konfigurasi disimpan secara atomik. Untuk backup yang konsisten, hentikan backend sebelum menyalin direktori data dan konfigurasi.

Retensi berlaku untuk sampel trafik, Wi-Fi, latensi, dan kejadian alert. Penyimpanan memeriksa data kedaluwarsa setelah startup, saat kebijakan berubah, dan secara berkala. Pengurangan masa retensi dan operasi penghapusan manual meminta konfirmasi. Setelah **Clear all history**, koleksi baru bisa langsung mengisi database. Ukuran file SQLite dapat tetap sama setelah penghapusan karena SQLite dapat menggunakan kembali ruang yang sudah dialokasikan.

API membatasi akses ke loopback dan memeriksa host serta origin. Aksi pengaturan dan pemeliharaan database membutuhkan header aksi. Notifikasi desktop memerlukan izin browser dan dashboard yang terbuka. Ekspor merupakan salinan yang dikelola secara terpisah di lokasi yang dipilih pengguna.

## Pengujian

```powershell
Push-Location backend
./.venv/Scripts/python.exe -m unittest discover -s tests
Pop-Location
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
```

Untuk menguji notifikasi pada Windows dengan Chrome terpasang, jalankan ini setelah build.

```powershell
$env:NETRADAR_BROWSER_CHANNEL = 'chrome'
npm.cmd --prefix frontend run test:browser
```

Workflow **Verify release** menguji image Docker, suite backend, notifikasi Chrome, dan peluncur dari Task Scheduler pada runner GitHub. Tes penghapusan memakai SQLite sementara. [Catatan verifikasi rilis](docs/release-v1.0.0.md)
