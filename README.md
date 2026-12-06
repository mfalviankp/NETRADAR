# NETRADAR

### Real-Time Network Intelligence & Observability Dashboard

![Version](https://img.shields.io/badge/version-0.6.0-cyan)
![Status](https://img.shields.io/badge/status-under%20development-orange)
![Platform](https://img.shields.io/badge/platform-Windows-blue)
![Python](https://img.shields.io/badge/Python-FastAPI-green)
![React](https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript-blue)

NETRADAR adalah aplikasi network monitoring dan diagnostics berbasis web
untuk memantau kondisi jaringan lokal, trafik, konektivitas,
lingkungan wireless, serta melakukan troubleshooting jaringan secara interaktif.

Project ini dikembangkan sebagai implementasi konsep Network Engineering,
Network Observability, Network Diagnostics, dan Network Automation.

## Features

| Feature | Description |
|---|---|
| Network Overview | Ringkasan kondisi jaringan dan sistem |
| Wi-Fi Intelligence | SSID, BSSID, RSSI, channel, dan konfigurasi jaringan |
| Traffic Monitor | Monitoring download, upload, latency, jitter, dan packet loss |
| Wi-Fi Analyzer | Observasi access point dan distribusi frequency band |
| Channel Intelligence | Analisis channel occupancy dan potensi interference |
| Device Discovery | Inventaris perangkat melalui passive neighbor cache |
| Network Topology | Visualisasi topologi logis jaringan secara interaktif |
| Ping Diagnostics | Pengukuran RTT, jitter, packet loss, dan ICMP probe |
| Traceroute Analyzer | Visualisasi jalur jaringan, hop, dan RTT |
| DNS Diagnostics | DNS lookup, record inspection, TTL, dan query duration |
| TCP Connectivity | Pengujian konektivitas TCP terhadap endpoint yang diizinkan |
| Network Health Assessment | Analisis kesehatan jaringan berbasis aturan dan rekomendasi troubleshooting |
| System Monitoring | Monitoring CPU, RAM, dan network interfaces |

## Technology Stack

**Backend**

- Python
- FastAPI
- Uvicorn
- Psutil
- Pydantic
- WebSocket
- Windows Netsh & PowerShell
- Python Socket

**Frontend**

- React
- TypeScript
- Vite
- Tailwind CSS
- Recharts
- Axios
- Lucide React

## Architecture

```mermaid
flowchart TD
    A[Windows Host] --> B[Network Collectors]
    A --> C[Diagnostics Collectors]

    B --> D[FastAPI Backend]
    C --> E[Diagnostics Service]
    E --> D

    D --> F[REST API]
    D --> G[WebSocket]

    F <--> H[React Dashboard]
    G --> H

    H --> I[Network Intelligence]
    H --> J[Traffic Monitoring]
    H --> K[Device Discovery]
    H --> L[Network Topology]
    H --> M[Network Diagnostics]

    M --> N[Ping]
    M --> O[Traceroute]
    M --> P[DNS]
    M --> Q[TCP Connectivity]
    M --> R[Health Assessment]
```

## Getting Started

### Backend

```powershell
cd backend

python -m venv .venv

.\.venv\Scripts\python.exe -m pip install -r requirements.txt

.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### Frontend

Buka terminal baru dari root project.

```powershell
cd frontend

npm.cmd install

npm.cmd run dev
```

Dashboard: http://127.0.0.1:5173

API Documentation: http://127.0.0.1:8000/docs

## API Endpoints

### Monitoring & Network Intelligence

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Backend health |
| GET | `/api/system` | System information |
| GET | `/api/network/interfaces` | Network interfaces |
| GET | `/api/network/wifi` | Wi-Fi information |
| GET | `/api/network/configuration` | Network configuration |
| GET | `/api/network/traffic` | Network traffic |
| GET | `/api/network/latency` | Latency measurements |
| GET | `/api/network/telemetry` | Combined telemetry |
| WS | `/api/network/ws` | Real-time WebSocket |
| GET | `/api/analyzer/wifi` | Wi-Fi analyzer |
| GET | `/api/analyzer/devices` | Local device inventory |

### Network Diagnostics

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/diagnostics/ping` | ICMP ping diagnostics |
| POST | `/api/diagnostics/traceroute` | Network path analysis |
| POST | `/api/diagnostics/dns` | DNS resolution diagnostics |
| POST | `/api/diagnostics/tcp` | TCP connectivity testing |
| POST | `/api/diagnostics/health-assessment` | Network health assessment |

Device inventory requests memerlukan header `X-Network-Identity`
yang sesuai dengan jaringan aktif.

Diagnostics requests memerlukan header `X-NETRADAR-Diagnostics: 1`,
konfirmasi izin, dan target yang sesuai dengan kebijakan backend.

## Network Health Assessment

NETRADAR menggunakan rule-based assessment untuk menggabungkan
hasil beberapa pengujian konektivitas:

- Local Loopback
- Default Gateway
- Internet ICMP
- DNS Resolution
- TCP Connectivity

Hasil assessment diklasifikasikan menjadi:

| Status | Description |
|---|---|
| Healthy | Seluruh pemeriksaan yang dikonfigurasi berhasil |
| Warning | Terdapat indikasi gangguan atau penurunan kualitas |
| Critical | Pengujian DNS dan TCP eksternal sama-sama gagal |
| Unknown | Bukti diagnostik belum mencukupi |

Assessment dilengkapi diagnostic evidence, findings,
dan rekomendasi troubleshooting.

## Security, Performance & Reliability

- Local-only diagnostic access
- Diagnostic target allowlist
- User authorization confirmation
- Request and parameter validation
- Single active diagnostic operation per backend process
- Network-aware API caching
- Automatic network change detection
- Shared real-time telemetry
- Visibility-aware polling
- Request cancellation
- Discovery lifecycle management
- Configurable diagnostic timeout
- Centralized error handling

## Roadmap

- [x] Stage 1 — Project Initialization
- [x] Stage 2 — Wi-Fi Intelligence
- [x] Stage 3 — Real-Time Traffic Monitoring
- [x] Stage 4 — Dashboard UI/UX
- [x] Stage 5 — Wi-Fi Analyzer & Device Discovery
- [x] Stage 6 — Network Diagnostics
- [ ] Stage 7 — Anomaly Detection & Alerting
- [ ] Stage 8 — Historical Data & Reporting
- [ ] Stage 9 — Final Testing & Release

## Limitations

- Saat ini mendukung Windows dengan interface Wi-Fi.
- Device discovery menggunakan passive IPv4 neighbor cache,
  bukan active network scanning.
- Inventaris tidak menjamin seluruh perangkat terdeteksi.
- Topologi merupakan representasi logis jaringan.
- Channel analysis menunjukkan potensi interference,
  bukan pengukuran interference secara langsung.
- Traceroute tidak merepresentasikan topologi fisik secara pasti.
- TCP diagnostics tidak melakukan application-level testing.
- Network Health Assessment merupakan analisis berbasis aturan,
  bukan kepastian akar penyebab gangguan.
- Pembatalan request frontend tidak otomatis menghentikan
  operasi diagnostics di backend.
- Network identity dan authorization confirmation
  bukan autentikasi pengguna.
- Gunakan hanya pada jaringan dan destination yang diizinkan.

## Current Version

**v0.6.0 — Network Diagnostics & Health Assessment**

## Author

**Muhammad Falvian Kemal Pasha**

Informatics Engineering — Universitas Brawijaya

- GitHub: https://github.com/mfalviankp
- LinkedIn: https://www.linkedin.com/in/falvian-pasha-729633322

---

**NETRADAR**

Know Your Network. Detect Anomalies. Stay Connected.
