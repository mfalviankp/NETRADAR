# NETRADAR

### Real-Time Network Intelligence & Observability Dashboard

![Version](https://img.shields.io/badge/version-0.5.0-cyan)
![Status](https://img.shields.io/badge/status-under%20development-orange)
![Platform](https://img.shields.io/badge/platform-Windows-blue)
![Python](https://img.shields.io/badge/Python-FastAPI-green)
![React](https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript-blue)

NETRADAR adalah aplikasi network monitoring berbasis web
untuk memantau kondisi jaringan lokal, trafik, konektivitas,
lingkungan wireless, dan inventaris perangkat secara real-time.

Project ini dikembangkan sebagai implementasi konsep
Network Engineering, Network Observability, dan
Network Automation.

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
| System Monitoring | Monitoring CPU, RAM, dan network interfaces |

## Technology Stack

**Backend**

- Python
- FastAPI
- Uvicorn
- Psutil
- WebSocket
- Windows Netsh & PowerShell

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
    B --> C[FastAPI Backend]
    C --> D[REST API]
    C --> E[WebSocket]
    D --> F[React Dashboard]
    E --> F
    F --> G[Network Intelligence]
    F --> H[Traffic Monitoring]
    F --> I[Device Discovery]
    F --> J[Network Topology]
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

| Endpoint | Description |
|---|---|
| `/api/health` | Backend health |
| `/api/system` | System information |
| `/api/network/interfaces` | Network interfaces |
| `/api/network/wifi` | Wi-Fi information |
| `/api/network/configuration` | Network configuration |
| `/api/network/traffic` | Network traffic |
| `/api/network/latency` | Latency measurements |
| `/api/network/telemetry` | Combined telemetry |
| `/api/network/ws` | Real-time WebSocket |
| `/api/analyzer/wifi` | Wi-Fi analyzer |
| `/api/analyzer/devices` | Local device inventory |

Device inventory requests require a matching
`X-Network-Identity` header.

## Performance & Reliability

- Network-aware API caching
- Automatic network change detection
- Shared real-time telemetry
- Visibility-aware polling
- Request cancellation
- Discovery lifecycle management
- Automatic retry and error handling

## Roadmap

- [x] Stage 1 — Project Initialization
- [x] Stage 2 — Wi-Fi Intelligence
- [x] Stage 3 — Real-Time Traffic Monitoring
- [x] Stage 4 — Dashboard UI/UX
- [x] Stage 5 — Wi-Fi Analyzer & Device Discovery
- [ ] Stage 6 — Network Diagnostics
- [ ] Stage 7 — Anomaly Detection & Alerting
- [ ] Stage 8 — Historical Data & Reporting
- [ ] Stage 9 — Final Testing & Release

## Limitations

- Saat ini mendukung Windows dengan interface Wi-Fi.
- Device discovery menggunakan passive IPv4 neighbor
  cache, bukan active network scanning.
- Inventaris tidak menjamin seluruh perangkat terdeteksi.
- Topologi merupakan representasi logis jaringan.
- Channel analysis menunjukkan potensi interference,
  bukan pengukuran interference secara langsung.
- Network identity validation bukan autentikasi pengguna.
- Gunakan hanya pada jaringan yang diizinkan.

## Current Version

**v0.5.0 — Wi-Fi Analyzer & Device Discovery**

## Author

**Muhammad Falvian Kemal Pasha**

Informatics Engineering — Universitas Brawijaya

- GitHub: https://github.com/mfalviankp
- LinkedIn: https://www.linkedin.com/in/falvian-pasha-729633322

---

**NETRADAR**

Know Your Network. Detect Anomalies. Stay Connected.
