# Installation & Database Setup Guide

## Prerequisites
- **Node.js** v20+ (tested on Node v24.13.0) and **npm** 10+
- **MongoDB** (Optional — external `mongod` on `127.0.0.1:27017` or MongoDB Atlas URI; if unavailable, the backend automatically starts a persistent embedded MongoDB using `mongodb-memory-server` with WiredTiger storage at `backend/data/mongodb`)
- **Unity Hub & Unity Editor 6000.6.3f1** (with **WebGL Build Support** module) for opening or rebuilding `unity-project/`

## Environment Configuration (`backend/.env`)
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/mine_twin_db
ALLOW_EMBEDDED_MONGO=true
JWT_SECRET=mine_twin_dev_jwt_secret_change_in_production_2026
JWT_EXPIRES_IN=12h
CORS_ORIGIN=http://localhost:5173
SIMULATION_INTERVAL_MS=3000
ESP32_INGEST_KEY=esp32-dev-ingest-key-2026
```

## Database Setup & Seeding
1. Start backend (`npm start` or `npm run dev`) or run `npm run seed` inside `backend/`.
2. `seedDatabaseIfEmpty()` populates the database on first startup with:
   - 4 Admin Users (all 4 RBAC roles)
   - 5 Mine Zones (`ZONE-A` through `ZONE-E`)
   - 12 Sensors (`SENSOR-001` through `SENSOR-012`)
   - 288 Historical Sensor Readings (last 12 hours)
   - 20 Fictional `[DEMO]` Workers (`WRK-101` through `WRK-120`)
   - RFID Entry/Exit History, Normal/Warning/Critical Demo Alerts, Control Events, and 2 ESP32 Device Profiles.
3. Time-series MongoDB indexes are created automatically on `SensorReading` (`{ sensorId: 1, timestamp: -1 }`, `{ zoneId: 1, timestamp: -1 }`, `{ category: 1, timestamp: -1 }`, `{ timestamp: -1 }`).

## Frontend Setup (`frontend/.env`)
```env
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
VITE_UNITY_BUILD_PATH=/unity-webgl
```
Run `npm install` and `npm run dev` inside `frontend/`.
