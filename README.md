# NETRADAR

### Real-Time Network Intelligence & Observability Dashboard

![Version](https://img.shields.io/badge/Version-0.8.0-blue)
![Python](https://img.shields.io/badge/Python-3.13-yellow)
![FastAPI](https://img.shields.io/badge/FastAPI-Backend-green)
![React](https://img.shields.io/badge/React-Frontend-blue)
![SQLite](https://img.shields.io/badge/Database-SQLite-lightgrey)
![Platform](https://img.shields.io/badge/Platform-Windows-blue)

## Overview

NETRADAR adalah aplikasi Network Observability berbasis web untuk memantau kondisi jaringan, menganalisis konektivitas Wi-Fi, melakukan network diagnostics, dan mendeteksi anomali secara real-time.

Aplikasi ini dilengkapi penyimpanan data historis, analisis performa jaringan, serta pembuatan laporan dalam format CSV dan PDF.

## Features

| Feature | Description |
|---|---|
| Network Overview | Ringkasan kondisi jaringan secara real-time |
| Wi-Fi Intelligence | Informasi Wi-Fi, RSSI, IP, Gateway, dan DNS |
| Traffic Monitor | Monitoring download dan upload secara real-time |
| Wi-Fi Analyzer | Analisis access point, channel, dan signal strength |
| Network Devices | Device discovery dan visualisasi topologi jaringan |
| Diagnostics | Ping, Traceroute, DNS, TCP, dan Health Assessment |
| Anomaly Alerts | Static threshold dan adaptive anomaly detection |
| History & Reports | Historical charts, statistik, dan filtering |
| CSV & PDF Export | Export data dan laporan performa jaringan |
| System & Interfaces | Monitoring CPU, RAM, dan network interface |

## Technology Stack

- **Backend:** Python, FastAPI, Uvicorn, psutil
- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Visualization:** Recharts, Lucide React
- **Communication:** REST API & WebSocket
- **Database:** SQLite (WAL Mode)
- **Reporting:** ReportLab
- **Platform:** Windows

## Architecture

```mermaid
flowchart TD
    A[Network Collectors] --> B[Telemetry Service]
    B --> C[Anomaly Engine]
    C --> D[Alert Manager]
    C --> E[History Storage]
    D --> E
    E --> F[(SQLite Database)]
    F --> G[History Analytics]
    G --> H[Report Generator]
    B --> I[FastAPI]
    D --> I
    G --> I
    H --> I
    I --> J[React Dashboard]
```

## Installation

### Prerequisites

- Python 3.13
- Node.js & npm
- Git
- Windows

### Clone Repository

```powershell
git clone https://github.com/mfalviankp/NETRADAR.git
cd NETRADAR
```

### Backend

```powershell
cd backend
python -m venv .venv

.\.venv\Scripts\python.exe -m pip install -r requirements.txt

.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### Frontend

Buka terminal baru dari folder utama project.

```powershell
cd frontend
npm.cmd install
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

### Access Application

- Dashboard: http://127.0.0.1:5173
- Backend: http://127.0.0.1:8000
- API Documentation: http://127.0.0.1:8000/docs

## Historical Data & Reporting

- Persistent SQLite storage.
- Automatic 30-day data retention.
- Historical traffic, latency, jitter, packet loss, dan RSSI.
- Average, Minimum, Maximum, dan P95 statistics.
- Historical anomaly events.
- Custom date range filtering.
- Rule-based network recommendations.
- CSV dan PDF export.

## Project Structure

```text
NETRADAR/
├── backend/
│   ├── app/
│   │   ├── anomaly/
│   │   ├── collectors/
│   │   ├── diagnostics/
│   │   ├── history/
│   │   ├── routes/
│   │   ├── services/
│   │   └── main.py
│   ├── tests/
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   └── services/
│   └── package.json
├── .gitignore
└── README.md
```

## Development Roadmap

- [x] Stage 1 — Project Foundation
- [x] Stage 2 — Wi-Fi Intelligence
- [x] Stage 3 — Real-Time Telemetry
- [x] Stage 4 — Dashboard Development
- [x] Stage 5 — Wi-Fi Analyzer & Network Discovery
- [x] Stage 6 — Network Diagnostics
- [x] Stage 7 — Anomaly Detection & Alerts
- [x] Stage 8 — Historical Data & Reporting
- [ ] Stage 9 — Final Optimization & Release v1.0.0

## Privacy & Limitations

NETRADAR dirancang untuk monitoring lokal. Network discovery dan diagnostics hanya digunakan pada jaringan yang diizinkan.

Data monitoring pribadi tidak disertakan dalam repository. Anomaly detection menggunakan pendekatan statistik dan rule-based, bukan sistem intrusion detection.

## Developer

**Muhammad Falvian Kemal Pasha**

Informatics Engineering — Universitas Brawijaya

Computer Networking | Network Engineering | Network Observability

- GitHub: https://github.com/mfalviankp
- LinkedIn: https://www.linkedin.com/in/falvian-pasha-729633322

---

**Know Your Network. Detect Anomalies. Stay Connected.**
# NETRADAR

### Real-Time Network Intelligence & Observability Dashboard

![Version](https://img.shields.io/badge/Version-0.8.0-blue)
![Python](https://img.shields.io/badge/Python-3.13-yellow)
![FastAPI](https://img.shields.io/badge/FastAPI-Backend-green)
![React](https://img.shields.io/badge/React-Frontend-blue)
![SQLite](https://img.shields.io/badge/Database-SQLite-lightgrey)
![Platform](https://img.shields.io/badge/Platform-Windows-blue)

## Overview

NETRADAR adalah aplikasi Network Observability berbasis web untuk memantau kondisi jaringan, menganalisis konektivitas Wi-Fi, melakukan network diagnostics, dan mendeteksi anomali secara real-time.

Aplikasi ini dilengkapi penyimpanan data historis, analisis performa jaringan, serta pembuatan laporan dalam format CSV dan PDF.

## Features

| Feature | Description |
|---|---|
| Network Overview | Ringkasan kondisi jaringan secara real-time |
| Wi-Fi Intelligence | Informasi Wi-Fi, RSSI, IP, Gateway, dan DNS |
| Traffic Monitor | Monitoring download dan upload secara real-time |
| Wi-Fi Analyzer | Analisis access point, channel, dan signal strength |
| Network Devices | Device discovery dan visualisasi topologi jaringan |
| Diagnostics | Ping, Traceroute, DNS, TCP, dan Health Assessment |
| Anomaly Alerts | Static threshold dan adaptive anomaly detection |
| History & Reports | Historical charts, statistik, dan filtering |
| CSV & PDF Export | Export data dan laporan performa jaringan |
| System & Interfaces | Monitoring CPU, RAM, dan network interface |

## Technology Stack

- **Backend:** Python, FastAPI, Uvicorn, psutil
- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Visualization:** Recharts, Lucide React
- **Communication:** REST API & WebSocket
- **Database:** SQLite (WAL Mode)
- **Reporting:** ReportLab
- **Platform:** Windows

## Architecture

```mermaid
flowchart TD
    A[Network Collectors] --> B[Telemetry Service]
    B --> C[Anomaly Engine]
    C --> D[Alert Manager]
    C --> E[History Storage]
    D --> E
    E --> F[(SQLite Database)]
    F --> G[History Analytics]
    G --> H[Report Generator]
    B --> I[FastAPI]
    D --> I
    G --> I
    H --> I
    I --> J[React Dashboard]
```

## Installation

### Prerequisites

- Python 3.13
- Node.js & npm
- Git
- Windows

### Clone Repository

```powershell
git clone https://github.com/mfalviankp/NETRADAR.git
cd NETRADAR
```

### Backend

```powershell
cd backend
python -m venv .venv

.\.venv\Scripts\python.exe -m pip install -r requirements.txt

.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### Frontend

Buka terminal baru dari folder utama project.

```powershell
cd frontend
npm.cmd install
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

### Access Application

- Dashboard: http://127.0.0.1:5173
- Backend: http://127.0.0.1:8000
- API Documentation: http://127.0.0.1:8000/docs

## Historical Data & Reporting

- Persistent SQLite storage.
- Automatic 30-day data retention.
- Historical traffic, latency, jitter, packet loss, dan RSSI.
- Average, Minimum, Maximum, dan P95 statistics.
- Historical anomaly events.
- Custom date range filtering.
- Rule-based network recommendations.
- CSV dan PDF export.

## Project Structure

```text
NETRADAR/
├── backend/
│   ├── app/
│   │   ├── anomaly/
│   │   ├── collectors/
│   │   ├── diagnostics/
│   │   ├── history/
│   │   ├── routes/
│   │   ├── services/
│   │   └── main.py
│   ├── tests/
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   └── services/
│   └── package.json
├── .gitignore
└── README.md
```

## Development Roadmap

- [x] Stage 1 — Project Foundation
- [x] Stage 2 — Wi-Fi Intelligence
- [x] Stage 3 — Real-Time Telemetry
- [x] Stage 4 — Dashboard Development
- [x] Stage 5 — Wi-Fi Analyzer & Network Discovery
- [x] Stage 6 — Network Diagnostics
- [x] Stage 7 — Anomaly Detection & Alerts
- [x] Stage 8 — Historical Data & Reporting
- [ ] Stage 9 — Final Optimization & Release v1.0.0

## Privacy & Limitations

NETRADAR dirancang untuk monitoring lokal. Network discovery dan diagnostics hanya digunakan pada jaringan yang diizinkan.

Data monitoring pribadi tidak disertakan dalam repository. Anomaly detection menggunakan pendekatan statistik dan rule-based, bukan sistem intrusion detection.

## Developer

**Muhammad Falvian Kemal Pasha**

Informatics Engineering — Universitas Brawijaya

Computer Networking | Network Engineering | Network Observability

- GitHub: https://github.com/mfalviankp
- LinkedIn: https://www.linkedin.com/in/falvian-pasha-729633322

---

**Know Your Network. Detect Anomalies. Stay Connected.**
