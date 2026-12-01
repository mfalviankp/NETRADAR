# NETRADAR

### Real-Time Network Intelligence & Observability Dashboard

![Version](https://img.shields.io/badge/version-0.4.0-blue)
![Status](https://img.shields.io/badge/status-in%20development-yellow)
![Platform](https://img.shields.io/badge/platform-Windows-blue)
![Python](https://img.shields.io/badge/Python-3.13-3776AB)
![FastAPI](https://img.shields.io/badge/FastAPI-009688)
![React](https://img.shields.io/badge/React-61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6)
![Build](https://img.shields.io/badge/build-passing-brightgreen)

> Know Your Network. Detect Anomalies. Stay Connected.

## 📖 About

NETRADAR adalah aplikasi Network Intelligence & Observability berbasis web untuk memantau kondisi jaringan, koneksi Wi-Fi, trafik bandwidth, kualitas koneksi, dan sumber daya perangkat secara real-time.

Aplikasi ini menggunakan data aktual dari sistem operasi Windows yang dikumpulkan melalui network collectors, diproses menggunakan FastAPI, dan divisualisasikan melalui dashboard React dengan integrasi REST API dan WebSocket.

Proyek ini dikembangkan sebagai personal project dalam bidang Network Engineering, Network Monitoring, dan Network Observability.

## ✨ Features

| Module | Features |
|---|---|
| Network Overview | Ringkasan kondisi jaringan dan sistem secara real-time |
| Wi-Fi Intelligence | SSID, BSSID, RSSI, signal strength, channel, frequency, security, dan link rate |
| Network Configuration | IP address, gateway, DNS, subnet mask, dan CIDR |
| Traffic Analytics | Download, upload, peak, average, minimum throughput, dan grafik real-time |
| Network Quality | Latency, jitter, packet loss, dan ICMP reachability |
| Data Consumption | Total received, sent, packet counters, errors, dan dropped packets |
| System Monitoring | CPU, RAM, dan informasi sistem operasi |
| Network Interfaces | Informasi adapter, pencarian, dan filter status |
| Real-Time Telemetry | WebSocket streaming dan automatic reconnection |
| Dashboard UI/UX | Interactive sidebar, responsive layout, dan dynamic gauges |

## 🛠️ Technology Stack

**Backend**

- Python
- FastAPI
- Uvicorn
- psutil
- Asyncio
- PowerShell & Windows Netsh
- WebSocket

**Frontend**

- React
- TypeScript
- Vite
- Tailwind CSS
- Recharts
- Axios
- Lucide React

**Planned**

- SQLite
- Anomaly Detection Engine
- Alerting System

## 🏗️ System Architecture

```mermaid
flowchart TD
    A[Windows Operating System]
    A --> B[Network Collectors]
    B --> C[Telemetry Service]
    B --> D[FastAPI Backend]
    C --> D
    D --> E[REST API]
    D --> F[WebSocket]
    E --> G[React Dashboard]
    F --> G
    G --> H[Network Overview]
    G --> I[Wi-Fi Intelligence]
    G --> J[Traffic Analytics]
    G --> K[System and Interfaces]
```

## 📁 Project Structure

```text
NETRADAR/
├── backend/
│   ├── app/
│   │   ├── collectors/
│   │   ├── routes/
│   │   └── main.py
│   └── requirements.txt
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── services/
│   │   ├── App.tsx
│   │   └── index.css
│   └── package.json
│
├── .gitignore
└── README.md
```

## ⚡ Performance Optimization

- Shared Wi-Fi polling.
- Single WebSocket connection per dashboard tab.
- Reusable polling hook.
- Component memoization using React.memo.
- Viewport-based chart rendering using IntersectionObserver.
- Shared telemetry history buffer.
- Automatic connection recovery.
- Modular frontend architecture.

## 🚀 Getting Started

### Prerequisites

- Windows
- Python 3.13
- Node.js dan npm
- Git

### Clone Repository

```bash
git clone https://github.com/mfalviankp/NETRADAR.git
cd NETRADAR
```

### Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Frontend Setup

Buka terminal baru dari root repository.

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

### Access Application

| Service | URL |
|---|---|
| Dashboard | http://127.0.0.1:5173 |
| Backend | http://127.0.0.1:8000 |
| Swagger API | http://127.0.0.1:8000/docs |

## 🔌 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/health | Backend status |
| GET | /api/system | System information |
| GET | /api/network/interfaces | Network interfaces |
| GET | /api/network/wifi | Wi-Fi information |
| GET | /api/network/configuration | Network configuration |
| GET | /api/network/traffic | Traffic statistics |
| GET | /api/network/latency | Connection quality |
| GET | /api/network/telemetry | Combined telemetry |
| WS | /api/network/ws | Real-time telemetry streaming |

## 🗺️ Development Roadmap

- [x] Stage 1 — Project Planning & Environment Setup
- [x] Stage 2 — Wi-Fi Intelligence Collector
- [x] Stage 3 — Real-Time Traffic Monitoring
- [x] Stage 4 — Professional Dashboard UI/UX
- [ ] Stage 5 — Wi-Fi Analyzer & Device Discovery
- [ ] Stage 6 — Network Diagnostics
- [ ] Stage 7 — Anomaly Detection & Alerting
- [ ] Stage 8 — History & Reporting
- [ ] Stage 9 — Testing & Final Release

## 📊 Project Status

| Parameter | Status |
|---|---|
| Version | v0.4.0 |
| Development Stage | 4 of 9 |
| Backend | Operational |
| Frontend | Operational |
| Production Build | Passed |
| Platform | Windows |

## 🔒 Security & Limitations

NETRADAR dirancang untuk monitoring jaringan lokal yang dimiliki atau telah memperoleh izin.

- Backend berjalan pada localhost.
- Tidak mengumpulkan password Wi-Fi atau packet payload.
- Histori telemetri masih terbatas pada 60 sampel.
- Persistent storage dan anomaly detection masih dalam pengembangan.
- Final runtime validation dan performance profiling masih diperlukan.

## 👨‍💻 Developer

**Muhammad Falvian Kemal Pasha**

Informatics Engineering Student — Universitas Brawijaya

Interests: Network Engineering, Network Security, Infrastructure, and Network Observability.

- GitHub: [mfalviankp](https://github.com/mfalviankp)
- LinkedIn: [Falvian Pasha](https://www.linkedin.com/in/falvian-pasha-729633322)

---

**NETRADAR © 2026**

Know Your Network. Detect Anomalies. Stay Connected.
