# 📡 NETRADAR

### Real-Time Wi-Fi Intelligence & Network Monitoring Dashboard

> Kenali Jaringanmu. Deteksi Anomali. Tetap Terhubung.

## 📖 Deskripsi Project

NETRADAR merupakan aplikasi monitoring jaringan berbasis web yang dirancang untuk memantau kondisi koneksi Wi-Fi, antarmuka jaringan, penggunaan sumber daya perangkat, serta performa jaringan secara real-time.

Aplikasi ini dikembangkan untuk membantu pengguna memahami kondisi jaringan yang sedang digunakan, mengidentifikasi gangguan konektivitas, dan mendeteksi anomali jaringan melalui dashboard yang informatif dan interaktif.

NETRADAR menggunakan data aktual yang diperoleh langsung dari perangkat pengguna tanpa memerlukan infrastruktur jaringan tambahan.

## 🎯 Tujuan Pengembangan

- Memantau kondisi jaringan secara real-time.
- Menampilkan informasi koneksi Wi-Fi secara detail.
- Menganalisis performa dan kualitas koneksi jaringan.
- Mendeteksi anomali serta gangguan jaringan.
- Mempermudah proses network troubleshooting.
- Mengembangkan implementasi Network Observability.

## 🛠️ Teknologi yang Digunakan

| Teknologi | Kegunaan |
|---|---|
| Python | Pengumpulan dan pengolahan data jaringan |
| FastAPI | Pengembangan backend dan REST API |
| React | Pengembangan antarmuka pengguna |
| TypeScript | Bahasa pemrograman frontend |
| Vite | Development server dan build tool |
| Tailwind CSS | Desain antarmuka dashboard |
| Psutil | Pengambilan statistik sistem dan jaringan |
| Axios | Komunikasi frontend dan backend |
| Recharts | Visualisasi grafik jaringan (direncanakan) |
| SQLite | Penyimpanan histori monitoring (direncanakan) |

## ✅ Fitur yang Telah Diimplementasikan

- Monitoring penggunaan CPU secara real-time.
- Monitoring penggunaan RAM secara real-time.
- Informasi sistem operasi dan arsitektur perangkat.
- Deteksi antarmuka jaringan.
- Monitoring status interface UP/DOWN.
- Informasi alamat IPv4.
- Informasi Link Speed.
- Informasi Maximum Transmission Unit (MTU).
- Monitoring status backend.
- Pembaruan data otomatis setiap 3 detik.
- Integrasi frontend dan backend melalui REST API.

## 🚀 Rencana Pengembangan Fitur

- Wi-Fi Intelligence Collector.
- Monitoring SSID dan BSSID.
- Monitoring kekuatan sinyal Wi-Fi.
- Analisis frekuensi dan channel Wi-Fi.
- Monitoring trafik download dan upload.
- Monitoring latency, jitter, dan packet loss.
- Wi-Fi Analyzer.
- Network Device Discovery.
- Speed Test.
- Ping dan Traceroute.
- DNS Lookup.
- Network Anomaly Detection.
- Sistem peringatan otomatis.
- Riwayat monitoring jaringan.
- Ekspor laporan jaringan.

## 📁 Struktur Project

NETRADAR/
├── backend/
│   ├── app/
│   │   ├── collectors/
│   │   ├── detectors/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   └── main.py
│   ├── tests/
│   └── requirements.txt
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── vite.config.ts
├── database/
├── docs/
├── scripts/
├── .gitignore
└── README.md

## 📋 Roadmap Pengembangan

- [x] Tahap 1 - Project Planning & Environment Setup
- [ ] Tahap 2 - Wi-Fi Intelligence Collector
- [ ] Tahap 3 - Real-Time Traffic Monitoring
- [ ] Tahap 4 - Professional Dashboard UI/UX
- [ ] Tahap 5 - Wi-Fi Analyzer & Device Discovery
- [ ] Tahap 6 - Network Diagnostics
- [ ] Tahap 7 - Anomaly Detection & Alerting
- [ ] Tahap 8 - History & Reporting
- [ ] Tahap 9 - Testing & Final Release

## ⚙️ Panduan Menjalankan Aplikasi

### Prasyarat

Pastikan perangkat telah memiliki:

- Windows 10/11
- Python 3.13
- Node.js 22 atau versi yang kompatibel
- npm
- Git

### 1. Clone Repository

```bash
git clone https://github.com/mfalviankp/NETRADAR.git
cd NETRADAR
```

### 2. Menjalankan Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Backend dapat diakses melalui:

http://127.0.0.1:8000

Dokumentasi API:

http://127.0.0.1:8000/docs

### 3. Menjalankan Frontend

Buka terminal baru dari direktori utama NETRADAR.

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

### 4. Membuka Dashboard

Buka alamat yang ditampilkan pada terminal Vite.

http://localhost:5173

Pastikan backend dan frontend berjalan secara bersamaan.

## 🔒 Privasi dan Keamanan

NETRADAR dirancang untuk melakukan monitoring jaringan secara lokal.

Pengumpulan informasi jaringan dilakukan pada perangkat pengguna. Pemindaian aktif terhadap perangkat lain hanya boleh dilakukan pada jaringan yang dimiliki atau telah memperoleh izin dari pengelola jaringan.

Aplikasi ini dikembangkan untuk tujuan edukasi, penelitian, monitoring, dan troubleshooting jaringan.

## 📊 Status Pengembangan

- Versi: 0.1.0
- Status: Dalam Pengembangan
- Tahap Selesai: 1 dari 9
- Platform Utama: Windows

Project ini akan terus dikembangkan secara bertahap hingga menjadi aplikasi Network Observability yang lebih lengkap.

## 👨‍💻 Pengembang

**Muhammad Falvian Kemal Pasha**

Mahasiswa Teknik Informatika
Universitas Brawijaya

Peminatan Jaringan Komputer

- GitHub: https://github.com/mfalviankp
- LinkedIn: https://www.linkedin.com/in/falvian-pasha-729633322

---

**NETRADAR — Know Your Network. Detect Anomalies. Stay Connected.**
