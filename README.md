# NETRADAR

### Real-Time Network Intelligence & Observability Dashboard

![Version](https://img.shields.io/badge/version-0.7.0-cyan)
![Status](https://img.shields.io/badge/status-under%20development-orange)
![Platform](https://img.shields.io/badge/platform-Windows-blue)
![Python](https://img.shields.io/badge/Python-FastAPI-green)
![React](https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript-blue)

NETRADAR adalah aplikasi network monitoring, diagnostics, dan anomaly
detection berbasis web untuk memantau kondisi jaringan secara real-time,
menganalisis konektivitas, serta mendeteksi kondisi jaringan yang abnormal.

Project ini dikembangkan sebagai implementasi konsep Network Engineering,
Network Observability, Network Diagnostics, dan Network Automation.

## Features

| Feature | Description |
|---|---|
| Network Overview | Ringkasan kondisi jaringan dan sistem |
| Wi-Fi Intelligence | SSID, BSSID, RSSI, channel, dan konfigurasi jaringan |
| Traffic Monitor | Monitoring download, upload, latency, jitter, dan packet loss |
| Wi-Fi Analyzer | Observasi access point dan frequency band |
| Channel Intelligence | Analisis channel occupancy dan potensi interference |
| Device Discovery | Inventaris perangkat melalui passive neighbor cache |
| Network Topology | Visualisasi topologi logis jaringan |
| Ping Diagnostics | Pengukuran RTT, jitter, packet loss, dan ICMP probe |
| Traceroute Analyzer | Visualisasi network hop dan RTT |
| DNS Diagnostics | DNS lookup, TTL, dan record inspection |
| TCP Connectivity | Pengujian konektivitas TCP |
| Network Health Assessment | Analisis kesehatan jaringan berbasis aturan |
| Anomaly Detection | Static threshold dan adaptive Z-score detection |
| Alert Management | Severity, acknowledgment, cooldown, dan recovery |
| Browser Notifications | Notifikasi alert baru dan eskalasi severity |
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
- Python Statistics & Socket

**Frontend**

- React
- TypeScript
- Vite
- Tailwind CSS
- Recharts
- Axios
- Lucide React
- Browser Notification API

## Architecture

```mermaid
flowchart TD
    A[Windows Host] --> B[Network Collectors]
    B --> C[Telemetry Service]
    C --> D[FastAPI Backend]
    C --> E[Anomaly Detection Engine]
    E --> F[Static Threshold]
    E --> G[Adaptive Z-score]
    F --> H[Alert Manager]
    G --> H
    H --> D
    I[Diagnostics Collectors] --> D
    D --> J[REST API]
    D --> K[WebSocket]
    J <--> L[React Dashboard]
    K --> L
    L --> M[Network Monitoring]
    L --> N[Network Diagnostics]
    L --> O[Anomaly Alerts]
    O --> P[Browser Notifications]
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

npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Dashboard: http://127.0.0.1:5173

API Documentation: http://127.0.0.1:8000/docs

## API Endpoints

### Network Monitoring

| Method | Endpoint |
|---|---|
| GET | `/api/health` |
| GET | `/api/system` |
| GET | `/api/network/interfaces` |
| GET | `/api/network/wifi` |
| GET | `/api/network/configuration` |
| GET | `/api/network/traffic` |
| GET | `/api/network/latency` |
| GET | `/api/network/telemetry` |
| WS | `/api/network/ws` |
| GET | `/api/analyzer/wifi` |
| GET | `/api/analyzer/devices` |

### Network Diagnostics

| Method | Endpoint |
|---|---|
| POST | `/api/diagnostics/ping` |
| POST | `/api/diagnostics/traceroute` |
| POST | `/api/diagnostics/dns` |
| POST | `/api/diagnostics/tcp` |
| POST | `/api/diagnostics/health-assessment` |

### Anomaly Detection

| Method | Endpoint |
|---|---|
| GET | `/api/anomalies` |
| POST | `/api/anomalies/{alert_id}/acknowledge` |
| WS | `/api/anomalies/ws` |

## Anomaly Detection Engine

NETRADAR menggunakan pendekatan hybrid berbasis statistik dan aturan.

- Static threshold detection untuk latency, jitter,
  packet loss, dan Wi-Fi RSSI.
- Adaptive Z-score untuk download dan upload traffic spike.
- Rolling baseline dengan minimum 30 sampel.
- Consecutive violation detection.
- Warning dan critical severity classification.
- Alert deduplication, acknowledgment, dan cooldown.
- Automatic recovery detection.
- Network session-aware baseline reset.
- Real-time alert visualization dan browser notifications.

## Security, Performance & Reliability

- Local-only diagnostic and anomaly access.
- Diagnostic target allowlist.
- Request validation dan concurrency control.
- Network-aware API caching.
- Shared real-time telemetry.
- Visibility-aware polling.
- WebSocket reconnection dan REST fallback.
- Request cancellation dan error handling.
- Bounded in-memory alert history.

Device discovery memerlukan header `X-Network-Identity`.

Diagnostics memerlukan header `X-NETRADAR-Diagnostics: 1`
dan konfirmasi izin.

Alert acknowledgment memerlukan header `X-NETRADAR-Anomaly: 1`.

## Testing

```powershell
cd backend

.\.venv\Scripts\python.exe -m unittest discover -s tests -p "test_anomaly.py" -v
```

## Roadmap

- [x] Stage 1 — Project Initialization
- [x] Stage 2 — Wi-Fi Intelligence
- [x] Stage 3 — Real-Time Traffic Monitoring
- [x] Stage 4 — Dashboard UI/UX
- [x] Stage 5 — Wi-Fi Analyzer & Device Discovery
- [x] Stage 6 — Network Diagnostics
- [x] Stage 7 — Anomaly Detection & Alerting
- [ ] Stage 8 — Historical Data & Reporting
- [ ] Stage 9 — Final Testing & Release

## Limitations

- Saat ini mendukung Windows dengan interface Wi-Fi.
- Device discovery menggunakan passive IPv4 neighbor cache.
- Network topology merupakan representasi logis jaringan.
- Channel analysis menunjukkan potensi interference.
- Network Health Assessment menggunakan rule-based analysis.
- Anomaly detection tidak membuktikan terjadinya cyberattack.
- Adaptive threshold membutuhkan penyesuaian terhadap pola trafik.
- Alert history dan baseline disimpan sementara dalam memori backend.
- Browser notifications membutuhkan izin dan dukungan browser.
- Local access policy bukan autentikasi pengguna.
- Gunakan hanya pada jaringan dan destination yang diizinkan.

## Current Version

**v0.7.0 — Anomaly Detection & Alerting**

## Author

**Muhammad Falvian Kemal Pasha**

Informatics Engineering — Universitas Brawijaya

- GitHub: https://github.com/mfalviankp
- LinkedIn: https://www.linkedin.com/in/falvian-pasha-729633322

---

**NETRADAR**

Know Your Network. Detect Anomalies. Stay Connected.
