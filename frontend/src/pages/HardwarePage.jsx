import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { modalOverlay, modalPanel, SPRING, tapScale } from '../utils/motion';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  ExternalLink,
  Plus,
  Radio,
  RotateCcw,
  Send,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import api from '../services/api';
import { useMine } from '../contexts/MineContext';
import { useAuth } from '../contexts/AuthContext';
import { hasAnyPerm, hasPerm } from '../utils/roleConfig';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';
import LiveStatusIndicator from '../components/LiveStatusIndicator';
import { TableSkeleton } from '../components/Skeletons';
import { openExternalSimulator } from '../utils/externalSimulator';

const DEFAULT_WOKWI_PAYLOAD = `{
  "deviceId": "ESP32-WOKWI-01",
  "zoneId": "ALL",
  "temperature": 29.4,
  "humidity": 61.5,
  "methaneRaw": 1100,
  "carbonMonoxide": 22.5,
  "dust": 48.0,
  "airQuality": 74.0
}`;

const WOKWI_SKETCH_SNIPPET = `#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <DHT.h>
#include <ArduinoJson.h>

const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASS = "";
// Paste your localhost.run HTTPS URL from wokwi/start-tunnel.bat (or host.wokwi.internal in VS Code)
String SERVER_URL = "http://host.wokwi.internal:5000/api/sensors/data";

const char* DEVICE_ID  = "ESP32-WOKWI-01";
const char* DEVICE_KEY = "esp32-dev-ingest-key-2026";
const char* ZONE_ID    = "ALL";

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

void setup() {
  Serial.begin(115200);
  pinMode(PIN_FAN_LED, OUTPUT);
  pinMode(PIN_ALARM_LED, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  dht.begin();
  analogReadResolution(12);
  WiFi.begin(WIFI_SSID, WIFI_PASS, 6);
}

void loop() {
  if (Serial.available()) {
    String cmd = Serial.readStringUntil('\\n');
    cmd.trim();
    if (cmd.startsWith("URL ")) { SERVER_URL = cmd.substring(4); SERVER_URL.trim(); }
  }
  if (millis() - lastSendMs < 3000) { delay(50); return; }
  lastSendMs = millis();

  float t = dht.readTemperature(); if (isnan(t)) t = 26.5f;
  float h = dht.readHumidity();    if (isnan(h)) h = 60.0f;
  int ch4Raw = analogRead(PIN_METHANE);
  int coRaw  = analogRead(PIN_CO);
  int dstRaw = analogRead(PIN_DUST);
  int aqiRaw = analogRead(PIN_AQI);

  JsonDocument doc;
  doc["deviceId"]       = DEVICE_ID;
  doc["zoneId"]         = ZONE_ID;
  doc["methaneRaw"]     = ch4Raw;
  doc["methane"]        = roundf(ch4Raw * 0.5f * 10.0f) / 10.0f;
  doc["carbonMonoxide"] = roundf((coRaw / 4095.0f) * 140.0f * 10.0f) / 10.0f;
  doc["temperature"]    = roundf(t * 10.0f) / 10.0f;
  doc["humidity"]       = roundf(h * 10.0f) / 10.0f;
  doc["dust"]           = roundf((dstRaw / 4095.0f) * 320.0f * 10.0f) / 10.0f;
  doc["airQuality"]     = roundf((aqiRaw / 4095.0f) * 320.0f * 10.0f) / 10.0f;

  String body;
  serializeJson(doc, body);
  Serial.println(body);

  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    WiFiClientSecure client;
    bool ok = SERVER_URL.startsWith("https://")
      ? (client.setInsecure(), http.begin(client, SERVER_URL))
      : http.begin(SERVER_URL);
    if (ok) {
      http.addHeader("Content-Type", "application/json");
      http.addHeader("x-device-id", DEVICE_ID);
      http.addHeader("x-device-key", DEVICE_KEY);
      int code = http.POST(body);
      if (code > 0) {
        JsonDocument resp;
        if (!deserializeJson(resp, http.getString())) {
          bool fan   = resp["controls"]["fanActive"] | false;
          bool alarm = resp["controls"]["buzzerActive"] | false;
          digitalWrite(PIN_FAN_LED, fan ? HIGH : LOW);
          digitalWrite(PIN_ALARM_LED, alarm ? HIGH : LOW);
          if (alarm) tone(PIN_BUZZER, 1850, 450); else noTone(PIN_BUZZER);
        }
      }
      http.end();
    }
  }
}`;

const WOKWI_LIBRARIES_SNIPPET = `DHT sensor library
Adafruit Unified Sensor
ArduinoJson`;

export default function HardwarePage() {
  const { user } = useAuth();
  const { sensors, mineStatus, socketConnected, initialLoading, refreshAll } = useMine();
  const allowSimControls = hasPerm(user, 'settings', 'manage');
  const canCreateDevice = hasPerm(user, 'integrations', 'create');
  const canEditHw = hasAnyPerm(user, [['integrations', 'edit'], ['integrations', 'manage']]);
  const canDeleteDevice = hasPerm(user, 'integrations', 'delete');
  const [devices, setDevices] = useState([]);
  const [loadingDevices, setLoadingDevices] = useState(true);
  const [payloadText, setPayloadText] = useState(DEFAULT_WOKWI_PAYLOAD);
  const [testResult, setTestResult] = useState(null);
  const [lastControls, setLastControls] = useState(null);
  const [newDevice, setNewDevice] = useState({ deviceId: '', name: '', zoneId: 'ALL' });
  const [createdKey, setCreatedKey] = useState('');
  const [modeBusy, setModeBusy] = useState(false);
  const [confirmClearModal, setConfirmClearModal] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [activeCodeTab, setActiveCodeTab] = useState('sketch');

  const loadDevices = () => {
    setLoadingDevices(true);
    api
      .get('/devices')
      .then(({ data }) => setDevices(data.devices || []))
      .catch(() => {})
      .finally(() => setLoadingDevices(false));
  };

  useEffect(() => {
    loadDevices();
  }, [mineStatus?.dataMode]);

  const isHardwareMode = mineStatus?.dataMode === 'HARDWARE';
  const onlineSensors = sensors.filter((s) => s.connectionStatus === 'ONLINE' && s.deviceId !== 'AWAITING-WOKWI');

  const copyText = (id, text) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1800);
    }).catch(() => {});
  };

  const handleActivateWokwiMode = async () => {
    setConfirmClearModal(false);
    setModeBusy(true);
    setFeedback('');
    try {
      const { data } = await api.post('/controls/hardware-mode/activate', { clearSimulatedData: true });
      setFeedback(data.message || 'Switched to Wokwi Hardware Mode and cleared demo values.');
      loadDevices();
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Failed to activate Wokwi Hardware mode.');
    } finally {
      setModeBusy(false);
    }
  };

  const handleSwitchSimulation = async () => {
    setModeBusy(true);
    setFeedback('');
    try {
      await api.post('/controls/settings', { dataMode: 'SIMULATION' });
      await api.post('/simulation/start');
      setFeedback('Switched back to Demo Simulator mode.');
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Failed to re-enable simulator.');
    } finally {
      setModeBusy(false);
    }
  };

  const handleRemoveDevice = async (deviceId) => {
    setCreatedKey('');
    try {
      await api.delete(`/devices/${deviceId}`);
      setCreatedKey(`Removed custom ESP32 node ${deviceId}.`);
      loadDevices();
    } catch (err) {
      setCreatedKey(err.response?.data?.error || 'Could not remove device.');
    }
  };

  const handleRegisterDevice = async (e) => {
    e.preventDefault();
    setCreatedKey('');
    try {
      const { data } = await api.post('/devices', newDevice);
      setCreatedKey(`Registered ${data.device.deviceId}. One-time API Key: ${data.plainApiKey}`);
      setNewDevice({ deviceId: '', name: '', zoneId: 'ALL' });
      loadDevices();
    } catch (err) {
      setCreatedKey(err.response?.data?.error || 'Registration failed.');
    }
  };

  // Supports pasting either a single JSON object OR multi-line Wokwi Serial Monitor logs containing JSON lines
  const handleSendWokwiStream = async () => {
    setTestResult(null);
    const trimmed = payloadText.trim();
    if (!trimmed) return;

    let payloads = [];
    try {
      const single = JSON.parse(trimmed);
      payloads = [single];
    } catch {
      const lines = trimmed.split(/\r?\n/);
      for (const line of lines) {
        const clean = line.trim();
        if (clean.startsWith('{') && clean.endsWith('}')) {
          try {
            payloads.push(JSON.parse(clean));
          } catch {
            // ignore non-JSON log line
          }
        }
      }
    }

    if (payloads.length === 0) {
      setTestResult({ ok: false, message: 'No valid JSON telemetry payload found in input.' });
      return;
    }

    try {
      let lastResp = null;
      for (const pkt of payloads) {
        const { data } = await api.post('/sensors/data', {
          deviceId: 'ESP32-WOKWI-01',
          zoneId: 'ALL',
          ...pkt,
        });
        lastResp = data;
      }
      setLastControls(lastResp?.controls || null);
      setTestResult({
        ok: true,
        message: `Ingested ${payloads.length} Wokwi telemetry packet(s): ${lastResp?.message}`,
      });
      loadDevices();
      refreshAll();
    } catch (err) {
      setTestResult({ ok: false, message: err.response?.data?.error || err.message });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Wokwi ESP32 Real-Time Hardware Gateway"
        subtitle="Disable synthetic demo values and stream real-time telemetry from Wokwi ESP32 directly into the Digital Twin"
        badge={<LiveStatusIndicator connected={socketConnected} mode={mineStatus?.dataMode || 'SIMULATION'} />}
        actions={
          <>
            {allowSimControls && (
              <button
                type="button"
                onClick={openExternalSimulator}
                className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-2"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Open External Sensor Sim</span>
              </button>
            )}
            {canEditHw && (
              <button
                onClick={() => setConfirmClearModal(true)}
                disabled={modeBusy}
                className="mono-btn-secondary px-4 py-2 text-xs flex items-center gap-2 disabled:opacity-50"
              >
                <Radio className="h-3.5 w-3.5" />
                <span>{isHardwareMode ? 'Reset Hardware Channels' : 'Activate Wokwi Hardware Mode'}</span>
              </button>
            )}
            {allowSimControls && isHardwareMode && (
              <button
                onClick={handleSwitchSimulation}
                disabled={modeBusy}
                className="mono-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Re-enable Demo Sim</span>
              </button>
            )}
          </>
        }
      />

      {feedback && (
        <div className="p-3.5 rounded-lg bg-white border border-[#E4E4E7] text-xs text-[#09090B] flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
            {feedback}
          </span>
          <button onClick={() => setFeedback('')} className="text-[#71717A] hover:text-[#09090B] ml-4" aria-label="Dismiss">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Status & Connection Mode Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="mono-card p-4">
          <div className="text-xs text-[#64748B]">Ingestion Mode</div>
          <div className="mt-1.5 flex items-center justify-between">
            <span className="text-lg font-mono font-semibold text-[#0F172A]">
              {isHardwareMode ? 'WOKWI / HW' : 'SIMULATION'}
            </span>
            <StatusBadge status={isHardwareMode ? 'ONLINE' : 'WARNING'} label={isHardwareMode ? 'LIVE HW' : 'DEMO ON'} size="xs" />
          </div>
          <div className="text-[11px] text-[#64748B] mt-1">
            {isHardwareMode ? 'Demo ticks stopped' : 'Click "Use Wokwi Only" to stop demo'}
          </div>
        </div>

        <div className="mono-card p-4 border-t-2 border-t-[#0891B2]">
          <div className="text-xs text-[#64748B]">Live Wokwi Nodes</div>
          <div className="mt-1.5 text-lg font-mono font-semibold text-[#0F172A]">
            {mineStatus?.kpis?.onlineSensors ?? onlineSensors.length} / {mineStatus?.kpis?.totalSensors ?? 13}
          </div>
          <div className="text-[11px] text-[#64748B] mt-1">
            {(mineStatus?.kpis?.onlineSensors ?? onlineSensors.length) > 0 ? 'Streaming live hardware packets' : 'Waiting for first Wokwi packet'}
          </div>
        </div>

        <div className="mono-card p-4 border-t-2 border-t-[#CBD5E1]">
          <div className="text-xs text-[#64748B]">Wokwi Device Auth</div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="text-sm font-mono font-semibold text-[#0F172A] truncate">ESP32-WOKWI-01</span>
            <button
              onClick={() => copyText('key', 'esp32-dev-ingest-key-2026')}
              className="px-2 py-1 rounded bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] text-[10px] font-mono text-[#2563EB] flex items-center gap-1"
            >
              {copiedId === 'key' ? <Check className="h-3 w-3 text-[#16A34A]" /> : <Copy className="h-3 w-3" />}
              <span>Key</span>
            </button>
          </div>
          <div className="text-[11px] font-mono text-[#64748B] mt-1 truncate">esp32-dev-ingest-key-2026</div>
        </div>

        <div className="mono-card p-4 border-t-2 border-t-[#16A34A]">
          <div className="text-xs text-[#64748B]">Returned Actuator State</div>
          <div className="mt-1.5 text-sm font-mono font-semibold text-[#0F172A]">
            {lastControls
              ? `Fan ${lastControls.fanActive ? 'ON' : 'OFF'} (${lastControls.fanSpeedPercent}%) • Buzzer ${lastControls.buzzerActive ? 'ON' : 'OFF'}`
              : 'Fan AUTO • Buzzer OFF'}
          </div>
          <div className="text-[11px] text-[#64748B] mt-1">Sent back to Wokwi LEDs &amp; Buzzer</div>
        </div>
      </div>

      {/* Main Grid: Live Channels + Wokwi Project Files / Tunnel Setup */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: How to connect Wokwi live + Code Snippets */}
        <div className="xl:col-span-7 mono-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                <Cpu className="h-4 w-4 text-[#0F172A]" /> Connect Wokwi ESP32 Simulation Live
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Ready-to-run circuit and firmware exist in your workspace <span className="font-mono text-[#0F172A]">wokwi/</span> folder
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
              <div className="font-semibold text-[#0F172A]">Option A: Browser Wokwi (wokwi.com)</div>
              <ol className="list-decimal list-inside space-y-1 text-[#64748B]">
                <li>Double-click <span className="font-mono text-[#0F172A]">wokwi\start-tunnel.bat</span></li>
                <li>Copy the printed <span className="font-mono text-[#0F172A]">https://*.lhr.life</span> URL</li>
                <li>Run Wokwi &amp; send in Serial Monitor:</li>
              </ol>
              <div className="flex items-center justify-between gap-2 p-2 rounded bg-white border border-[#E2E8F0] font-mono text-[11px] text-[#0F172A]">
                <span className="truncate">URL https://YOUR-ID.lhr.life/api/sensors/data</span>
                <button
                  onClick={() => copyText('cmd', 'URL https://YOUR-ID.lhr.life/api/sensors/data')}
                  className="shrink-0 text-[#64748B] hover:text-[#0F172A]"
                >
                  {copiedId === 'cmd' ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
              <div className="font-semibold text-[#0F172A]">Option B: VS Code Wokwi Extension</div>
              <ol className="list-decimal list-inside space-y-1 text-[#64748B]">
                <li>Open <span className="font-mono text-[#0F172A]">wokwi\diagram.json</span> in VS Code</li>
                <li>Start Wokwi with Private Gateway enabled</li>
                <li>Pre-configured target endpoint:</li>
              </ol>
              <div className="flex items-center justify-between gap-2 p-2 rounded bg-white border border-[#E2E8F0] font-mono text-[11px] text-[#0F172A]">
                <span className="truncate">http://host.wokwi.internal:5000/api/sensors/data</span>
                <button
                  onClick={() => copyText('internal', 'http://host.wokwi.internal:5000/api/sensors/data')}
                  className="shrink-0 text-[#64748B] hover:text-[#0F172A]"
                >
                  {copiedId === 'internal' ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {/* Code Copy Tabs */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1 bg-[#F1F5F9] p-1 rounded-lg border border-[#E2E8F0] text-xs">
                {[
                  ['sketch', 'sketch.ino'],
                  ['libraries', 'libraries.txt'],
                ].map(([id, label]) => {
                  const active = activeCodeTab === id;
                  return (
                    <motion.button
                      key={id}
                      type="button"
                      whileTap={tapScale}
                      onClick={() => setActiveCodeTab(id)}
                      className={`relative px-3 py-1 rounded-md font-mono transition-colors ${
                        active ? 'text-white' : 'text-[#52525B] hover:text-[#09090B]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="hwCodeTabPill"
                          transition={SPRING.macSnappy}
                          className="absolute inset-0 rounded-md bg-[#18181B] shadow-sm"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10">{label}</span>
                    </motion.button>
                  );
                })}
              </div>
              <button
                onClick={() =>
                  copyText(
                    'code',
                    activeCodeTab === 'sketch' ? WOKWI_SKETCH_SNIPPET : WOKWI_LIBRARIES_SNIPPET
                  )
                }
                className="mono-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
              >
                {copiedId === 'code' ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedId === 'code' ? 'Copied' : `Copy ${activeCodeTab === 'sketch' ? 'sketch.ino' : 'libraries.txt'}`}</span>
              </button>
            </div>
            <pre className="p-3.5 rounded-xl bg-[#0F172A] border border-[#1E293B] text-[#E2E8F0] text-[11px] font-mono overflow-x-auto max-h-56">
              {activeCodeTab === 'sketch' ? WOKWI_SKETCH_SNIPPET : WOKWI_LIBRARIES_SNIPPET}
            </pre>
          </div>
        </div>

        {/* Right: Serial Monitor Bridge & Direct Telemetry Injector */}
        <div className="xl:col-span-5 mono-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <Terminal className="h-4 w-4 text-[#0F172A]" /> Wokwi Serial Bridge / Payload Tester
            </h2>
            <span className="text-[11px] font-mono text-[#64748B]">POST /api/sensors/data</span>
          </div>
          <p className="text-xs text-[#64748B]">
            Paste one JSON packet or entire lines copied from the Wokwi Serial Monitor to stream them live into MongoDB, charts, alerts, and the 3D Twin.
          </p>
          <textarea
            rows={10}
            readOnly={!canEditHw}
            value={payloadText}
            onChange={(e) => setPayloadText(e.target.value)}
            className="mono-input w-full p-3 text-xs font-mono"
          />
          {canEditHw && (
            <button onClick={handleSendWokwiStream} className="mono-btn-primary w-full py-2.5 text-xs flex items-center justify-center gap-2">
              <Send className="h-3.5 w-3.5" /> Stream Wokwi Packet(s) to Live Dashboard
            </button>
          )}
          {testResult && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                testResult.ok
                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#166534]'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-[#DC2626] shrink-0" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          {canCreateDevice && (
            <form onSubmit={handleRegisterDevice} className="pt-3 border-t border-[#E2E8F0] space-y-2">
              <div className="text-xs font-semibold text-[#0F172A]">Provision Additional ESP32 Device</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  required
                  value={newDevice.deviceId}
                  onChange={(e) => setNewDevice({ ...newDevice, deviceId: e.target.value })}
                  placeholder="ESP32-WOKWI-02"
                  className="mono-input px-3 py-2 text-xs"
                />
                <input
                  required
                  value={newDevice.name}
                  onChange={(e) => setNewDevice({ ...newDevice, name: e.target.value })}
                  placeholder="Zone Description"
                  className="mono-input px-3 py-2 text-xs"
                />
                <button type="submit" className="mono-btn-secondary px-3 py-2 text-xs flex items-center justify-center gap-1">
                  <Plus className="h-3.5 w-3.5" /> Register
                </button>
              </div>
              {createdKey && (
                <div className="p-2.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[11px] text-[#16A34A] font-mono">
                  {createdKey}
                </div>
              )}
            </form>
          )}
        </div>
      </div>

      {/* Live Channel Status (Super Admin) / Protocol Spec (Mine Admin) & Provisioned Devices */}
      {initialLoading && loadingDevices && devices.length === 0 ? (
        <TableSkeleton rows={5} cols={6} />
      ) : (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {sensors.length > 0 ? (
          <div className="xl:col-span-7 mono-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#0F172A]" /> Live Telemetry Channel Status
              </h2>
              <span className="text-xs text-[#64748B]">{onlineSensors.length} active</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[#64748B] text-left">
                    <th className="py-2 pr-3 font-medium">Sensor</th>
                    <th className="py-2 pr-3 font-medium">Category</th>
                    <th className="py-2 pr-3 font-medium">Zone</th>
                    <th className="py-2 pr-3 font-medium">Live Value</th>
                    <th className="py-2 pr-3 font-medium">Source Device</th>
                    <th className="py-2 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {sensors.map((s) => {
                    const awaiting = s.status === 'OFFLINE' || s.deviceId === 'AWAITING-WOKWI';
                    return (
                      <tr key={s.sensorId}>
                        <td className="py-2 pr-3 font-mono font-semibold text-[#0F172A]">{s.sensorId}</td>
                        <td className="py-2 pr-3 text-[#64748B]">{s.category}</td>
                        <td className="py-2 pr-3 font-mono text-[#0F172A]">{s.zoneId}</td>
                        <td className="py-2 pr-3 font-mono font-semibold text-[#0F172A]">
                          {awaiting ? <span className="text-[#64748B]">--</span> : `${s.latestValue} ${s.unit}`}
                        </td>
                        <td className="py-2 pr-3 font-mono text-[11px] text-[#64748B]">{s.deviceId}</td>
                        <td className="py-2 text-right">
                          <StatusBadge status={s.status} size="xs" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="xl:col-span-7 mono-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#0F172A]" /> ESP32 Hardware Channel Architecture
              </h2>
              <span className="text-xs text-[#64748B]">Mine Admin Hardware Spec</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[#64748B] text-left">
                    <th className="py-2 pr-3 font-medium">Payload Key</th>
                    <th className="py-2 pr-3 font-medium">Sensor Hardware</th>
                    <th className="py-2 pr-3 font-medium">ESP32 Pin</th>
                    <th className="py-2 text-right font-medium">Assigned Sectors</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {[
                    { key: 'methaneRaw / methane', hw: 'MQ-4 CH4 Probe', pin: 'GPIO 34 (ADC1)', sectors: 'ZONE-B, ZONE-D, ZONE-E' },
                    { key: 'carbonMonoxide', hw: 'MQ-7 CO Probe', pin: 'GPIO 35 (ADC1)', sectors: 'ZONE-A, ZONE-B, ZONE-D' },
                    { key: 'temperature / humidity', hw: 'DHT22 Probe', pin: 'GPIO 15 (Digital)', sectors: 'ZONE-A, ZONE-B, ZONE-C, ZONE-D' },
                    { key: 'dust', hw: 'PMS5003 PM Sensor', pin: 'GPIO 32 / UART', sectors: 'ZONE-A, ZONE-C' },
                    { key: 'airQuality', hw: 'MQ-135 Exhaust Probe', pin: 'GPIO 33 (ADC1)', sectors: 'ZONE-E' },
                    { key: 'fanActive / buzzerActive', hw: 'Relay & Siren Output', pin: 'GPIO 27 / 26 / 25', sectors: 'ALL ZONES' },
                  ].map((row) => (
                    <tr key={row.key}>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-[#0F172A]">{row.key}</td>
                      <td className="py-2.5 pr-3 text-[#475569]">{row.hw}</td>
                      <td className="py-2.5 pr-3 font-mono text-[#0891B2]">{row.pin}</td>
                      <td className="py-2.5 text-right font-mono text-[#64748B]">{row.sectors}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="xl:col-span-5 mono-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#0F172A]">Registered ESP32 Field Nodes</h2>
          <div className="space-y-2.5">
            {devices.map((d) => (
              <div key={d.deviceId} className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-[#0F172A]">{d.deviceId}</span>
                    <span className="text-xs font-semibold text-[#0F172A] truncate">{d.name}</span>
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-0.5 truncate">
                    {d.hardwareType} • Zone: {d.zoneId}
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">
                    Last Packet: {d.lastCommunication ? new Date(d.lastCommunication).toLocaleTimeString() : 'Awaiting Wokwi transmission'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusBadge status={d.status === 'ONLINE' ? 'ONLINE' : 'OFFLINE'} label={d.status} size="xs" />
                  {canDeleteDevice && d.deviceId !== 'ESP32-WOKWI-01' && (
                    <button
                      onClick={() => handleRemoveDevice(d.deviceId)}
                      className="p-1.5 rounded-md bg-white hover:bg-[#FEF2F2] border border-[#E2E8F0] text-[#DC2626]"
                      title="Remove hardware node"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      )}

      {/* Confirmation Dialog for Clearing Demo Values */}
      <AnimatePresence>
        {confirmClearModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              variants={modalOverlay}
              initial="initial"
              animate="animate"
              exit="exit"
              onClick={() => setConfirmClearModal(false)}
              className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            />
            <motion.div
              variants={modalPanel}
              initial="initial"
              animate="animate"
              exit="exit"
              className="relative z-10 mono-card max-w-md w-full p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-lg bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center shrink-0">
                  <Trash2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">Clear Demo Values &amp; Activate Wokwi Mode</h3>
                  <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                    This will stop the built-in synthetic sensor simulator, purge all simulated sensor readings and demo alerts, and set every mine sensor to <span className="font-mono text-[#0F172A]">OFFLINE / Awaiting Wokwi</span> until live Wokwi packets arrive.
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <motion.button
                  whileTap={tapScale}
                  onClick={() => setConfirmClearModal(false)}
                  className="mono-btn-secondary px-4 py-2 text-xs"
                >
                  Cancel
                </motion.button>
                <motion.button
                  whileTap={tapScale}
                  onClick={handleActivateWokwiMode}
                  className="mono-btn-primary px-4 py-2 text-xs"
                >
                  Activate Wokwi Mode
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
