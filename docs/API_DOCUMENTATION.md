# Backend REST API & Socket.IO Documentation

Base URL: `http://localhost:5000/api`
Authentication: `Authorization: Bearer <jwt_token>` (except `/api/auth/login` and `/api/health`).
Hardware Ingestion Alternative Auth: `x-device-key` + `x-device-id` headers.

## Endpoints

### Health
- `GET /api/health` — Returns API status and active MongoDB mode (`external` or `embedded-persistent`).

### Authentication
- `POST /api/auth/login` — Body: `{ email, password }`. Returns `{ token, user }`.
- `GET /api/auth/me` — Returns authenticated user profile.
- `POST /api/auth/logout` — Logs out active session.

### Mine & Digital Twin
- `GET /api/mine/zones` — Lists all 5 mine zones with ventilation/buzzer/worker counts.
- `GET /api/mine/status` — Returns full overview KPIs, operational status, simulator state, zones, sensors, recent alerts, RFID logs, and activity timeline.

### Sensors
- `GET /api/sensors` — Query params: `zoneId`, `category`, `status`, `search`.
- `GET /api/sensors/latest` — Latest reading snapshot for all sensors.
- `GET /api/sensors/history` — Query params: `sensorId`, `zoneId`, `category`, `sourceType`, `status`, `from`, `to`, `search`, `sort`, `page`, `limit`.
- `POST /api/sensors/data` — Unified ingestion endpoint used by both manual tests and ESP32 hardware nodes.
- `GET /api/sensors/:id` — Single sensor detail + recent reading history.

### Workers & RFID
- `GET /api/workers` — Query params: `zoneId`, `status`, `inside`, `search`.
- `GET /api/workers/:id` — Worker details + RFID history.
- `POST /api/workers` — Register new worker.
- `PUT /api/workers/:id` — Edit worker details.
- `DELETE /api/workers/:id` — Delete worker (Super Admin / Mine Administrator).
- `POST /api/rfid/scan` — Simulate or record hardware RFID scan `{ rfidUid | workerId, zoneId, action: "ENTRY" | "EXIT" | "CHECKPOINT" }`.
- `GET /api/rfid/history` — Paginated RFID scan log.

### Alerts & Safety Controls
- `GET /api/alerts` — Filterable paginated alerts.
- `GET /api/alerts/history` — Historical alerts.
- `POST /api/alerts/:id/acknowledge` — Acknowledge active alert.
- `POST /api/alerts/:id/resolve` — Resolve alert (Safety Officer / Mine Administrator / Super Admin).
- `GET /api/controls` — Control event audit log, zone actuator state, and system settings.
- `POST /api/controls/simulate` — Trigger simulated fan or buzzer control `{ zoneId, targetType, action, value, reason }`.
- `POST /api/controls/settings` — Update `dataMode`, `autoSafetyEnabled`, or `demoThresholds`.

### Simulator
- `GET /api/simulation/status`
- `POST /api/simulation/start` — `{ intervalMs }`
- `POST /api/simulation/stop`
- `POST /api/simulation/scenario` — `{ scenario: "NORMAL"|"WARNING"|"CRITICAL"|"MANUAL" }` or `{ sensorId, value }`
- `POST /api/simulation/reset`

### Reports & Devices
- `GET /api/reports/summary` — Aggregated trends, hazard frequency, zone hazard counts, ventilation history (`period=daily|weekly|monthly`).
- `GET /api/reports/export` — Downloads CSV (`type=readings|alerts`).
- `GET /api/devices` & `POST /api/devices` — ESP32 hardware node provisioning.

## Socket.IO Events
- `sensor:update` — `{ sensor, reading }`
- `zone:update` — `MineZone`
- `worker:update` / `worker:deleted`
- `alert:new` / `alert:update`
- `control:update` — `{ event, zone }`
- `rfid:scan` — `{ event, worker }`
- `simulation:status` / `simulation:tick`
