#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <DHT.h>
#include <ArduinoJson.h>

// ============================================================================
// SMART MINE - WOKWI ESP32 REAL-TIME TELEMETRY NODE
// ============================================================================
// Option A (VS Code Wokwi Extension / Wokwi Gateway on this PC):
//   Keep SERVER_URL as "http://host.wokwi.internal:5000/api/sensors/data"
//
// Option B (Browser https://wokwi.com):
//   Run `wokwi\start-tunnel.bat` on Windows to get your https://xxxx.lhr.life URL,
//   then update SERVER_URL below OR paste into the Wokwi Serial Monitor:
//     URL https://xxxx.lhr.life/api/sensors/data
// ============================================================================

const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASS = "";

String SERVER_URL = "https://cb3662d9061d14.app.lhr.life/api/sensors/data";

const char* DEVICE_ID  = "ESP32-WOKWI-01";
const char* DEVICE_KEY = "esp32-dev-ingest-key-2026";
const char* ZONE_ID    = "ALL";

// Pin definitions (all analog channels use ADC1 so WiFi stays active)
#define PIN_DHT       15
#define DHT_TYPE      DHT22
#define PIN_METHANE   34
#define PIN_CO        35
#define PIN_DUST      32
#define PIN_AQI       33
#define PIN_FAN_LED   27
#define PIN_ALARM_LED 26
#define PIN_BUZZER    25

DHT dht(PIN_DHT, DHT_TYPE);

unsigned long lastSendMs = 0;
const unsigned long SEND_INTERVAL_MS = 3000;

float roundTo(float val, int decimals) {
  float factor = pow(10.0f, decimals);
  return roundf(val * factor) / factor;
}

void ensureWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.print("[WiFi] Connecting to ");
  Serial.println(WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASS, 6);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 30) {
    delay(250);
    Serial.print(".");
    attempts++;
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("[WiFi] Connected! IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("[WiFi] Connection timeout, retrying next cycle.");
  }
}

void checkSerialCommands() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\n');
  line.trim();
  if (line.startsWith("URL ")) {
    String nextUrl = line.substring(4);
    nextUrl.trim();
    if (nextUrl.length() > 10) {
      SERVER_URL = nextUrl;
      Serial.print("[CONFIG] Updated SERVER_URL -> ");
      Serial.println(SERVER_URL);
    }
  }
}

void applyControlOutputs(bool fanActive, bool buzzerActive, const String& zoneStatus) {
  digitalWrite(PIN_FAN_LED, fanActive ? HIGH : LOW);
  digitalWrite(PIN_ALARM_LED, buzzerActive ? HIGH : LOW);

  if (buzzerActive) {
    tone(PIN_BUZZER, 1850, 450);
  } else {
    noTone(PIN_BUZZER);
  }

  Serial.print("[CONTROLS] Zone=");
  Serial.print(zoneStatus);
  Serial.print(" | Fan=");
  Serial.print(fanActive ? "ON" : "OFF");
  Serial.print(" | Buzzer=");
  Serial.println(buzzerActive ? "ON" : "OFF");
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_FAN_LED, OUTPUT);
  pinMode(PIN_ALARM_LED, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);

  digitalWrite(PIN_FAN_LED, LOW);
  digitalWrite(PIN_ALARM_LED, LOW);
  noTone(PIN_BUZZER);

  dht.begin();
  analogReadResolution(12);

  Serial.println("====================================================");
  Serial.println("SMART MINE - WOKWI ESP32 DIGITAL TWIN NODE READY");
  Serial.print("Target URL: ");
  Serial.println(SERVER_URL);
  Serial.println("Tip: Send 'URL https://your-tunnel/api/sensors/data' in Serial Monitor to switch endpoint live.");
  Serial.println("====================================================");

  ensureWiFi();
}

void loop() {
  checkSerialCommands();
  ensureWiFi();

  unsigned long now = millis();
  if (now - lastSendMs < SEND_INTERVAL_MS) {
    delay(50);
    return;
  }
  lastSendMs = now;

  // Read DHT22 temperature & humidity
  float temperature = dht.readTemperature();
  float humidity = dht.readHumidity();
  if (isnan(temperature)) temperature = 26.5f;
  if (isnan(humidity)) humidity = 60.0f;

  // Read 12-bit analog channels (0..4095)
  int methaneRaw = analogRead(PIN_METHANE);
  int coRaw      = analogRead(PIN_CO);
  int dustRaw    = analogRead(PIN_DUST);
  int aqiRaw     = analogRead(PIN_AQI);

  // Calibrate readings matching Smart Mine sensor ranges
  float methanePpm = roundTo(methaneRaw * 0.5f, 1);                  // 0 - 2047.5 ppm (Warn 800, Crit 1500)
  float coPpm      = roundTo((coRaw / 4095.0f) * 140.0f, 1);         // 0 - 140.0 ppm  (Warn 35, Crit 100)
  float dustUgM3   = roundTo((dustRaw / 4095.0f) * 320.0f, 1);       // 0 - 320.0 ug/m3 (Warn 120, Crit 250)
  float airQuality = roundTo((aqiRaw / 4095.0f) * 320.0f, 1);        // 0 - 320.0 AQI  (Warn 150, Crit 250)

  JsonDocument payloadDoc;
  payloadDoc["deviceId"]       = DEVICE_ID;
  payloadDoc["zoneId"]         = ZONE_ID;
  payloadDoc["methaneRaw"]     = methaneRaw;
  payloadDoc["methane"]        = methanePpm;
  payloadDoc["carbonMonoxide"] = coPpm;
  payloadDoc["temperature"]    = roundTo(temperature, 1);
  payloadDoc["humidity"]       = roundTo(humidity, 1);
  payloadDoc["dust"]           = dustUgM3;
  payloadDoc["airQuality"]     = airQuality;

  String jsonBody;
  serializeJson(payloadDoc, jsonBody);

  // Local fail-safe safety evaluation (MUST execute even when WiFi or backend is offline!)
  bool localWarning  = (methanePpm >= 800.0f)  || (coPpm >= 35.0f)  || (temperature >= 34.0f) || (dustUgM3 >= 120.0f) || (airQuality >= 150.0f);
  bool localCritical = (methanePpm >= 1500.0f) || (coPpm >= 100.0f) || (temperature >= 40.0f) || (dustUgM3 >= 250.0f) || (airQuality >= 250.0f);
  if (localCritical || localWarning) {
    applyControlOutputs(true, localCritical, localCritical ? "LOCAL_CRITICAL" : "LOCAL_WARNING");
  }

  // Print clean single-line JSON so it can also be pasted directly into Hardware Console
  Serial.println(jsonBody);

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[HTTP] Skipped - WiFi disconnected (local safety alarm remains active).");
    return;
  }

  HTTPClient http;
  WiFiClientSecure secureClient;
  bool begun = false;

  if (SERVER_URL.startsWith("https://")) {
    secureClient.setInsecure();
    begun = http.begin(secureClient, SERVER_URL);
  } else {
    begun = http.begin(SERVER_URL);
  }

  if (!begun) {
    Serial.println("[HTTP] Failed to initialize client.");
    return;
  }

  http.setTimeout(6000);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-id", DEVICE_ID);
  http.addHeader("x-device-key", DEVICE_KEY);

  int statusCode = http.POST(jsonBody);
  if (statusCode > 0) {
    String resp = http.getString();
    Serial.print("[HTTP ");
    Serial.print(statusCode);
    Serial.print("] ");

    JsonDocument respDoc;
    DeserializationError err = deserializeJson(respDoc, resp);
    if (!err && respDoc["controls"].is<JsonObject>()) {
      bool fanActive = (respDoc["controls"]["fanActive"] | false) || localWarning || localCritical;
      bool buzzerActive = (respDoc["controls"]["buzzerActive"] | false) || localCritical;
      const char* zStatus = respDoc["controls"]["zoneStatus"] | "NORMAL";
      applyControlOutputs(fanActive, buzzerActive, String(zStatus));
    } else {
      Serial.println(resp);
    }
  } else {
    Serial.print("[HTTP ERROR] ");
    Serial.print(http.errorToString(statusCode));
    Serial.println(" -> If using browser wokwi.com, run wokwi/start-tunnel.bat and set URL.");
  }

  http.end();
}
