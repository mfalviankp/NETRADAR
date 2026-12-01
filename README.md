# 📡 NETRADAR

### Real-Time Wi-Fi Intelligence & Network Monitoring Dashboard

> Kenali Jaringanmu. Deteksi Anomali. Tetap Terhubung.

## 📖 Deskripsi Project

NETRADAR merupakan aplikasi Network Observability
berbasis web yang dirancang untuk memantau kondisi
koneksi Wi-Fi, antarmuka jaringan, sumber daya perangkat,
dan performa jaringan secara real-time.

Aplikasi ini menggunakan data aktual yang diperoleh
langsung dari sistem operasi Windows tanpa memerlukan
perangkat jaringan tambahan.

NETRADAR dikembangkan untuk membantu pengguna memahami
kondisi jaringan, melakukan network troubleshooting,
serta mendeteksi gangguan dan anomali jaringan.

## 🎯 Tujuan Pengembangan

- Memantau kondisi jaringan secara real-time.
- Mengidentifikasi informasi koneksi Wi-Fi.
- Menganalisis kualitas dan performa jaringan.
- Mempermudah network troubleshooting.
- Mendeteksi anomali jaringan secara otomatis.
- Mengimplementasikan konsep Network Observability.

## 🛠️ Technology Stack

| Teknologi | Kegunaan |
|---|---|
| Python | Pengumpulan dan pengolahan data |
| FastAPI | Backend dan REST API |
| React | Frontend dashboard |
| TypeScript | Bahasa pemrograman frontend |
| Vite | Development server dan build tool |
| Tailwind CSS | Desain antarmuka |
| Psutil | Monitoring sistem dan jaringan |
| Axios | Komunikasi API |
| Windows PowerShell | Pengambilan konfigurasi jaringan |
| Netsh | Pengambilan informasi wireless |
| Recharts | Visualisasi grafik trafik real-time |
| WebSocket | Streaming data telemetri |
| Asyncio | Pengambilan data secara asynchronous |
| .NET Ping | Pengukuran latency berbasis ICMP |
| SQLite | Penyimpanan histori (direncanakan) |

## ✅ Fitur yang Telah Diimplementasikan

### 1. System Monitoring

- Monitoring penggunaan CPU.
- Monitoring penggunaan RAM.
- Informasi hostname.
- Informasi sistem operasi.
- Informasi arsitektur perangkat.
- Monitoring status backend.
- Pembaruan data otomatis.

### 2. Network Interface Monitoring

- Deteksi network interface.
- Monitoring status interface UP/DOWN.
- Informasi alamat IPv4.
- Informasi link speed.
- Informasi MTU.
- Deteksi interface fisik dan virtual.

### 3. Wi-Fi Intelligence

- Deteksi SSID.
- Deteksi BSSID.
- Informasi wireless adapter.
- Informasi MAC address.
- Monitoring signal strength.
- Monitoring RSSI dalam dBm.
- Deteksi frequency band.
- Deteksi Wi-Fi channel.
- Informasi receive rate.
- Informasi transmit rate.
- Deteksi radio type.
- Informasi authentication protocol.
- Informasi encryption.
- Informasi network type.
- Informasi connection mode.
- Monitoring status koneksi Wi-Fi.

### 4. Network Configuration

- IPv4 Address.
- Default Gateway.
- DNS Server.
- Subnet Mask.
- Prefix Length.
- Network Address.
- Broadcast Address.
- CIDR.
- IP Assignment.
- Total IP Addresses.
- Interface Index.

### 5. Real-Time Traffic Monitoring

- Monitoring download dan upload aktual dalam Mbps.
- Monitoring total data received dan sent.
- Monitoring penggunaan data kumulatif interface.
- Monitoring jumlah paket jaringan.
- Monitoring network errors dan dropped packets.
- Grafik bandwidth real-time.
- Visualisasi 60 sampel trafik terakhir.

### 6. Network Quality Monitoring

- Pengukuran latency menuju default gateway.
- Pengukuran latency menuju internet (1.1.1.1).
- Monitoring minimum dan maximum RTT.
- Perhitungan jitter.
- Perhitungan packet loss berbasis ICMP.
- Deteksi default gateway secara otomatis.
- Monitoring keterjangkauan target jaringan.

### 7. Real-Time Telemetry

- Centralized telemetry sampling.
- Independent traffic and latency collectors.
- Telemetry data caching.
- WebSocket data streaming.
- Automatic WebSocket reconnection.
- Pencegahan duplikasi sampel grafik.
- Penanganan kondisi disconnect dan reconnect.
- Visualisasi data menggunakan Recharts.

## 🔄 Mekanisme Monitoring

| Data | Jeda Pembaruan |
|---|---|
| CPU dan RAM | 3 detik |
| Network Interfaces | 3 detik |
| Wi-Fi Information | 5 detik |
| Network Configuration | 20 detik |

Jeda pembaruan dihitung setelah request sebelumnya
selesai diproses.

Seluruh data diperoleh dari perangkat pengguna
melalui REST API tanpa menggunakan data dummy.

## 🔌 API Endpoints

## API Endpoints

| Protocol | Endpoint | Fungsi |
|---|---|---|
| GET | / | Informasi aplikasi |
| GET | /api/health | Status backend |
| GET | /api/system | Informasi sistem |
| GET | /api/network/interfaces | Informasi interface |
| GET | /api/network/wifi | Informasi Wi-Fi |
| GET | /api/network/configuration | Konfigurasi jaringan |
| GET | /api/network/traffic | Statistik trafik |
| GET | /api/network/latency | Kualitas koneksi |
| GET | /api/network/telemetry | Gabungan data telemetri |
| WS | /api/network/ws | Real-time telemetry streaming |

Dokumentasi API tersedia melalui Swagger UI:

http://127.0.0.1:8000/docs

## 📁 Struktur Project

```text
NETRADAR/
├── backend/
│   ├── app/
│   │   ├── collectors/
│   │   │   ├── wifi_collector.py
│   │   │   └── network_collector.py
│   │   ├── detectors/
│   │   ├── models/
│   │   ├── routes/
│   │   │   └── network_routes.py
│   │   ├── services/
│   │   └── main.py
│   ├── tests/
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   └── WifiPanel.tsx
│   │   ├── services/
│   │   │   └── api.ts
│   │   ├── App.tsx
│   │   ├── index.css
│   │   └── main.tsx
│   ├── public/
│   ├── package.json
│   └── vite.config.ts
├── .gitignore
└── README.md
```

## 📋 Roadmap Pengembangan

## Roadmap Pengembangan

- [x] Tahap 1 - Project Planning & Environment Setup
- [x] Tahap 2 - Wi-Fi Intelligence Collector
- [x] Tahap 3 - Real-Time Traffic Monitoring
- [ ] Tahap 4 - Professional Dashboard UI/UX
- [ ] Tahap 5 - Wi-Fi Analyzer & Device Discovery
- [ ] Tahap 6 - Network Diagnostics
- [ ] Tahap 7 - Anomaly Detection & Alerting
- [ ] Tahap 8 - History & Reporting
- [ ] Tahap 9 - Testing & Final Release

## ⚙️ Panduan Instalasi

### Prasyarat

- Windows 10/11
- Python 3.13
- Node.js 22.12+ atau versi yang kompatibel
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

### 3. Menjalankan Frontend

Buka terminal baru dari direktori utama project.

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

### 4. Mengakses Dashboard

Buka alamat yang ditampilkan pada terminal Vite.

http://127.0.0.1:5173

Pastikan backend dan frontend berjalan secara bersamaan.

## 🧪 Pengujian

Production build frontend berhasil dijalankan
menggunakan TypeScript dan Vite.

```powershell
npm.cmd run build
```

Pengujian kondisi disconnect, reconnect, dan recovery
dilakukan secara bertahap selama pengembangan.

## 🔒 Privasi dan Keamanan

NETRADAR dirancang untuk melakukan monitoring
secara lokal pada perangkat pengguna.

Backend berjalan pada alamat loopback 127.0.0.1.

Data seperti SSID, BSSID, MAC address, hostname,
dan konfigurasi IP tidak boleh dipublikasikan
tanpa pertimbangan privasi.

Pemindaian aktif terhadap jaringan lain hanya boleh
dilakukan dengan izin pemilik atau pengelola jaringan.

## ⚠️ Batasan Aplikasi

- Saat ini dioptimalkan untuk Windows.
- Link speed berbeda dengan kecepatan internet aktual.
- Informasi jaringan bergantung pada akses dan
  kemampuan sistem operasi.
- Monitoring tidak mencakup seluruh trafik pengguna
  lain dalam jaringan.
- Informasi konfigurasi IP dapat memiliki jeda
  pembaruan ketika pengguna berpindah jaringan.
- Dukungan Windows dengan bahasa selain Inggris
  belum divalidasi.

## Status Pengembangan

- Versi pengembangan: 0.3.0
- Tahap implementasi: 3 dari 9
- Status: Dalam Pengembangan
- Platform utama: Windows
- Data source: Real Network Telemetry
- Communication: REST API & WebSocket

## 👨‍💻 Pengembang

**Muhammad Falvian Kemal Pasha**

Mahasiswa Teknik Informatika

Universitas Brawijaya

Peminatan Jaringan Komputer

- GitHub: https://github.com/mfalviankp
- LinkedIn: https://www.linkedin.com/in/falvian-pasha-729633322

---

**NETRADAR**

Know Your Network. Detect Anomalies. Stay Connected.
