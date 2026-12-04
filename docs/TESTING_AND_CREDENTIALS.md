# Demo Credentials & Testing Instructions

## Demo Login Accounts
All pre-seeded demo accounts use password: **`MineTwin@2026`**

| Role | Email | Permissions |
|---|---|---|
| Super Admin | `superadmin@minetwin.local` | Full access (CRUD workers, delete, acknowledge/resolve alerts, simulation, device provisioning) |
| Mine Administrator | `admin@minetwin.local` | Manage workers, devices, controls, simulation, resolve alerts |
| Safety Officer | `safety@minetwin.local` | Acknowledge & resolve alerts, simulation controls, safety settings |
| Mine Supervisor | `supervisor@minetwin.local` | Acknowledge alerts, RFID simulation, simulator controls |

---

## Automated Verification Tests
Run the backend integration & persistence verification suite:
```bash
cd backend
node tests/verifyApi.js
```
This verifies:
- JWT authentication (`/api/auth/login`, `/api/auth/me`)
- MongoDB persistence & seed integrity (5 zones, 12 sensors, 20 demo workers)
- Simulator `CRITICAL` scenario triggering alerts & simulated ventilation controls
- RFID entry/exit persistence
- Unified ESP32 payload ingestion (`/api/sensors/data`)
- Aggregated reporting (`/api/reports/summary`)

Run the frontend production build check:
```bash
cd frontend
npm run build
```

---

## Manual End-to-End Walkthrough
1. Start backend (`cd backend && npm start`) and frontend (`cd frontend && npm run dev`).
2. Open `http://localhost:5173` and sign in using any demo account.
3. Verify live KPI updates on **Overview Dashboard** (readings stream every 3 seconds via Socket.IO).
4. Open **3D Digital Twin**: click sensors or workers in Unity WebGL (or the 2.5D schematic fallback) to inspect live values and history charts.
5. Open **Safety & Sim Controls**: click **Critical Hazard Demo**, observe real-time alert creation, ventilation fan activation (100%), and zone highlighting in both React and Unity. Click **Reset Baseline** to return to normal.
6. Open **Worker Safety & RFID**: simulate **Entry** / **Exit** on a worker and confirm live count & checkpoint update.
7. Open **Analytics & Reports**: switch Daily/Weekly/Monthly filters and download CSV reports.
8. Open **ESP32 Hardware Ready**: dispatch a sample JSON payload to test the unified hardware ingestion pipeline.
