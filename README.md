# SMART MINE — Digital Twin Based Smart Coal Mine Safety & Monitoring Platform

**SMART MINE** is an enterprise-styled academic engineering platform for real-time underground coal mine safety monitoring, rule-based hazard detection, discrete RFID personnel tracking, simulated safety control automation, and interactive 3D Digital Twin visualization.

> **Important Disclaimer:** All sensor readings, calibrated gas values, worker records (`[DEMO]`), and hazard thresholds included in this software are strictly for demonstration, simulation, and educational testing. Never treat simulated readings or sample thresholds as legally certified mine safety measurements or statutory limits.

---

## Project Structure

```
coal-mine-project/
├── backend/            # Node.js + Express + MongoDB + Socket.IO + Sensor Simulator
├── frontend/           # React + Vite + Tailwind CSS + Three.js + Recharts + Unity WebGL Host
├── unity-project/      # Unity 6 (6000.6.3f1) URP 3D Coal Mine Digital Twin Scene
└── docs/               # Installation, API, Unity Bridge, ESP32 Hardware & Testing Guides
```

---

## Key Capabilities

1. **Monochrome Enterprise Control UI (`frontend/src/theme/themeConfig.js`)**: Clean Black Sidebar (`#111111`), White Content Cards (`#FFFFFF`), and Light Grey Background (`#F5F5F5`) with restrained semantic safety indicators (Green Normal, Amber Warning, Red Critical, Grey Offline).
2. **Full-Stack Control Platform**:
   - **Overview (`/`)**: 6 KPI summary cards, live 3D Digital Twin preview, live alerts with quick Acknowledge, single-scale Recharts trends, worker RFID summary, and equipment status.
   - **3D Digital Twin (`/digital-twin`)**: Terraced geological cutaway 3D model (Three.js + Unity WebGL bridge) with `#1A1A1A` black control toolbar, zone isolation, layer toggles, and live object inspection.
   - **Live Sensors (`/sensors`)**: Card & table views for 13 sensors (`MQ-4`, `MQ-7`, `DHT22`, `PMS5003`, `MQ-135`), threshold bars, and slide-over calibration drawer.
   - **Worker Monitoring (`/workers`)**: Worker CRUD, modal registration, discrete RC522 RFID portal entry/exit simulation, and checkpoint history.
   - **Equipment Monitoring (`/equipment`)**: Ventilation fan boost/idle controls, alarm buzzer testing, mining vehicles, conveyors, and audit logs.
   - **Alerts & Incidents (`/alerts`)**: Severity/status/zone filters, detail drawer, Acknowledge and Resolve workflows.
   - **Analytics (`/analytics`) & Historical Data (`/history`)**: Date-filtered gas/dust/climate charts, zone hazard comparison, and paginated MongoDB logs.
   - **Reports (`/reports`) & Settings (`/settings`)**: CSV export across sensors/alerts/workers/equipment, simulation scenario & interval controls, threshold overview, and ESP32 hardware mode testing.
3. **Backend Sensor Simulator & Unified Ingestion**: Continuous configurable simulator (`NORMAL`, `METHANE_WARNING`, `CO_WARNING`, `HIGH_TEMP`, `HIGH_DUST`, `VENTILATION_FAILURE`, `MULTI_HAZARD`, `MANUAL`) feeding into the shared `ingestionService.js` and `hazardEngine.js` built for future ESP32 hardware.

---

## Quick Start

### 1. Backend
```bash
cd backend
npm install
npm run dev
```
- Runs on `http://localhost:5000`.
- Connects automatically to `MONGODB_URI` if running, or falls back to a persistent embedded MongoDB (`WiredTiger` at `backend/data/mongodb`).
- Automatically seeds 4 admin roles, 5 mine zones, 13 sensors, 20 fictional `[DEMO]` workers, historical telemetry, alerts, control events, and 2 ESP32 hardware-ready device profiles.

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
- Runs on `http://localhost:5173`.

### 3. Default Demo Login Credentials
All demo accounts share password: **`MineTwin@2026`**
- **Super Admin:** `superadmin@minetwin.local`
- **Mine Administrator:** `admin@minetwin.local`
- **Safety Officer:** `safety@minetwin.local`
- **Mine Supervisor:** `supervisor@minetwin.local`

See [docs/INSTALLATION.md](docs/INSTALLATION.md), [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md), [docs/UNITY_INTEGRATION.md](docs/UNITY_INTEGRATION.md), [docs/ESP32_INTEGRATION.md](docs/ESP32_INTEGRATION.md), and [docs/TESTING_AND_CREDENTIALS.md](docs/TESTING_AND_CREDENTIALS.md).
