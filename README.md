# SMART MINE — Digital Twin Coal Mine Safety & Monitoring System

Full-stack operational safety monitoring, sensor telemetry, RFID personnel tracking, 3D Digital Twin visualization, and database-enforced Role-Based Access Control (RBAC) platform for underground coal mines.

---

## Architecture

```text
coal-mine-project/
├── backend/            # Express API, Mongoose models, JWT + RBAC engine, Socket.IO, simulator
├── frontend/           # React, Vite, Tailwind CSS, Three.js / WebGL Twin, Recharts
├── wokwi/              # ESP32 hardware circuit diagram & sketch telemetry bridge
├── unity-project/      # Unity URP 3D coal mine Digital Twin project
└── docs/               # Setup, API specification, ESP32 hardware & Unity guides
```

---

## Core Capabilities

- **7-Role RBAC & Module Permission Matrix:** Server-side Express middleware (`backend/middleware/auth.js`) enforces live MongoDB role and per-user permission overrides across 14 modules × 7 actions (`view`, `create`, `edit`, `delete`, `export`, `approve`, `manage`), zone-level access scoping, and immutable security audit logging (`AuditLog`).
- **3D Mine Digital Twin (`/digital-twin`):** Interactive multi-sector underground cutaway with real-time methane, CO, dust, temperature, and humidity status overlays, zone isolation, visibility layer controls, and ventilation fan telemetry.
- **Sensor & Hardware Ingestion (`/sensors`, `/hardware`):** Live ingestion pipeline supporting continuous scenario simulation and real-time Wokwi / ESP32 serial hardware telemetry (`MQ-4`, `MQ-7`, `DHT22`, `PMS5003`, `MQ-135`), calibration curves (`slope`, `intercept`, `baselineAdc`), and bi-directional fan/alarm control state sync.
- **Workforce & RFID Tracking (`/workers`, `/shift-log`):** Discrete RC522 RFID checkpoint check-in/check-out records separating live `currentZoneId` (or `null` when outside) from permanent HR `assignedZoneId`, personal worker dossier isolation (`/api/workers/me`), and real-time sector occupancy metrics.
- **Hardware Safety & Theme Controls (`/settings`, `/hardware`):** Enforced ESP32 `hardwareCommandLock` (`HTTP 423 Locked` on blocked relay overrides in `HARDWARE` mode) and a persistent Enterprise Light (`#F4F5F6` / `#111111` sidebar) / Dark Control-Room theme switcher.
- **Alerts, Analytics & Reporting (`/alerts`, `/analytics`, `/history`, `/reports`):** Hazard triage (`Acknowledge`, `Escalate`, `Resolve`), incident creation, time-series telemetry trends, and permission-gated CSV exports.

---

## Quick Start

### 1. Backend
```bash
cd backend
npm install
node server.js
```
- Runs on `http://localhost:5000`.
- Connects to `MONGODB_URI` if configured, or starts persistent embedded MongoDB (`WiredTiger` under `backend/data/mongodb`).
- Automatically seeds built-in roles, mine zones, sensor channels, demo crew dossiers, historical records, and Wokwi ESP32 device bindings.

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
- Runs on `http://localhost:5173` (or `http://127.0.0.1:5173`).

---

## Seeded Test Accounts

All seeded accounts share the default password **`MineTwin@2026`**:

| Role | Email | Access Scope |
| :--- | :--- | :--- |
| **Super Admin** | `superadmin@minetwin.local` | Complete platform access, user/role governance & audit logs |
| **Mine Manager** | `admin@minetwin.local` | Full mine operations, sectors, workforce, equipment & exports |
| **Safety Officer** | `safety@minetwin.local` | Gas sensors, hazard triage, inspections & safety compliance |
| **Mine Supervisor** | `supervisor@minetwin.local` | Assigned sector operations (`ZONE-A`, `ZONE-B`) & RFID logs |
| **Sensor / IoT Engineer** | `iot@minetwin.local` | Sensor calibration, thresholds & ESP32 gateway monitoring |
| **Worker** | `worker@minetwin.local` | Personal safety portal (`WRK-101`, `ZONE-B`) & hazard reporting |
| **Auditor / Viewer** | `auditor@minetwin.local` | Read-only operational oversight & approved CSV exports |

### 3. Verification Commands
```bash
# Backend RBAC, hardware lock, RFID zone separation & 400 validation suite
cd backend && npm test && node tests/verifyApi.js

# Frontend production bundle check
cd frontend && npm run build
```

See [docs/MODULES.md](docs/MODULES.md), [docs/INSTALLATION.md](docs/INSTALLATION.md), [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md), [docs/UNITY_INTEGRATION.md](docs/UNITY_INTEGRATION.md), and [docs/ESP32_INTEGRATION.md](docs/ESP32_INTEGRATION.md) for detailed configuration guides.
