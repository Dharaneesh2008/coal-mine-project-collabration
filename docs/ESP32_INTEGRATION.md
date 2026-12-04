# Future ESP32 Hardware Integration Guide

MINE TWIN is engineered so real **ESP32** nodes can replace or augment simulated data without changing the frontend, database models, or hazard detection rules.

## Unified Data Pipeline
```
Simulator  ---\
               +--> ingestionService.js --> MongoDB + Socket.IO + hazardEngine.js
ESP32 HTTP ---/
```

## Hardware Bill of Materials (Future Phase)
- **Controller:** ESP32-WROOM-32 / ESP32-S3 (Wi-Fi)
- **Methane Gas:** MQ-4 analog sensor (calibrated curve mapped in `Sensor.calibration`)
- **Carbon Monoxide:** MQ-7 analog sensor
- **Temperature & Humidity:** DHT22 digital sensor
- **Particulate Matter / Dust:** PMS5003 laser PM2.5/PM10 sensor (UART)
- **Worker Checkpoints:** RC522 13.56 MHz RFID Reader (SPI)
- **Local Actuators:** Opto-isolated Relay Module, DC Ventilation Fan, Piezo Alarm Buzzer

---

## Wokwi ESP32 Live Simulation (Ready to Run)
Pre-configured Wokwi circuit and ESP32 Arduino firmware are included in the `wokwi/` directory:
- `wokwi/diagram.json` — ESP32 DevKitC v4 + DHT22 (GPIO 15) + 4 potentiometers (`CH4` GPIO 34, `CO` GPIO 35, `Dust` GPIO 32, `AQI` GPIO 33) + Fan Relay Green LED (GPIO 27) + Alarm Red LED (GPIO 26) + Piezo Buzzer (GPIO 25)
- `wokwi/sketch.ino` — Streams JSON telemetry every 3 seconds over Wi-Fi (`Wokwi-GUEST`) to `POST /api/sensors/data` using device credentials `x-device-id: ESP32-WOKWI-01` and `x-device-key: esp32-dev-ingest-key-2026`, and toggles Fan LED / Alarm LED / Buzzer from the server's `controls` response
- `wokwi/libraries.txt` — `DHT sensor library`, `Adafruit Unified Sensor`, `ArduinoJson`
- `wokwi/start-tunnel.bat` — Starts a free `localhost.run` HTTPS tunnel (`ssh -R 80:127.0.0.1:5000 nokey@localhost.run`) when running Wokwi in the browser (`https://wokwi.com`)

---

## ESP32 JSON Payloads

### 1. Sensor Telemetry (`POST /api/sensors/data`)
Headers:
```
Content-Type: application/json
x-device-id: ESP32-WOKWI-01
x-device-key: esp32-dev-ingest-key-2026
```
Body:
```json
{
  "deviceId": "ESP32-WOKWI-01",
  "zoneId": "ALL",
  "temperature": 28.4,
  "humidity": 62.0,
  "methaneRaw": 700,
  "carbonMonoxide": 18.5,
  "dust": 42.0,
  "airQuality": 65.0
}
```
- Note: `methaneRaw` and `carbonMonoxideRaw` represent raw 12-bit ADC values converted by `ingestionService.js` using the sensor's stored calibration curve (`y = slope * rawAdc + intercept`). Always calibrate sensors against certified reference gas before field use.

### 2. RFID Checkpoint Scan (`POST /api/rfid/scan`)
Headers:
```
Content-Type: application/json
x-device-id: ESP32-MINE-01
x-device-key: <device_api_key>
```
Body:
```json
{
  "rfidUid": "RF-1001-A1",
  "zoneId": "ZONE-A",
  "checkpointName": "Main Portal Gate CP-A1",
  "action": "ENTRY"
}
```

## Safety Separation Notice
- Real hardware relays (`hardwareDispatched`) are **locked** (`false`) whenever `SystemSetting.dataMode === "SIMULATION"` or `hardwareCommandLock === true`.
- Physical relay actuation in production must always include independent fail-safe hardware interlocks and local watchdog timers on the ESP32.
