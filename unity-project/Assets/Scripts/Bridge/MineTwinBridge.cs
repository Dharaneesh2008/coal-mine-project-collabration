using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using UnityEngine;
using MineTwin.Equipment;

namespace MineTwin.Runtime
{
    [Serializable]
    public class SensorPayload
    {
        public string sensorId;
        public string name;
        public string category;
        public string zoneId;
        public float latestValue;
        public float value;
        public string unit;
        public string status;
    }

    [Serializable]
    public class ZonePayload
    {
        public string zoneId;
        public string name;
        public string status;
        public bool ventilationActive;
        public float fanSpeedPercent;
        public bool buzzerActive;
    }

    [Serializable]
    public class CoordsPayload
    {
        public float x;
        public float y;
        public float z;
    }

    [Serializable]
    public class WorkerPayload
    {
        public string workerId;
        public string name;
        public string designation;
        public string assignedZoneId;
        public string currentZoneId;
        public string status;
        public bool isInsideMine;
        public string lastCheckpoint;
        public CoordsPayload lastCheckpointCoords;
    }

    [Serializable]
    public class FullStatePayload
    {
        public SensorPayload[] sensors;
        public ZonePayload[] zones;
        public WorkerPayload[] workers;
    }

    [Serializable]
    public class FocusPayload
    {
        public string type;
        public string id;
    }

    [Serializable]
    public class VisualizationLayersPayload
    {
        public bool showLabels = true;
        public bool showWorkers = true;
        public bool showVehicles = true;
        public bool showVentilation = true;
        public bool showWarnings = true;
        public string isolateZoneId = "ALL";
    }

    public class MineTwinBridge : MonoBehaviour
    {
        public static MineTwinBridge Instance { get; private set; }

        [Header("Scene References")]
        public MineCameraController cameraController;

        private readonly Dictionary<string, SensorNodeController> _sensors = new Dictionary<string, SensorNodeController>();
        private readonly Dictionary<string, ZoneController> _zones = new Dictionary<string, ZoneController>();
        private readonly Dictionary<string, WorkerAvatarController> _workers = new Dictionary<string, WorkerAvatarController>();

#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] private static extern void MineTwin_NotifyReady();
        [DllImport("__Internal")] private static extern void MineTwin_OnUnityError(string json);
        [DllImport("__Internal")] private static extern void MineTwin_OnSensorSelected(string json);
        [DllImport("__Internal")] private static extern void MineTwin_OnWorkerSelected(string json);
        [DllImport("__Internal")] private static extern void MineTwin_OnFanSelected(string json);
        [DllImport("__Internal")] private static extern void MineTwin_OnZoneSelected(string json);
        [DllImport("__Internal")] private static extern void MineTwin_OnUnityEvent(string json);
#endif

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
        }

        private void Start()
        {
            RefreshSceneRegistry();
            NotifyReady();
        }

        public void RefreshSceneRegistry()
        {
            _sensors.Clear();
            foreach (var s in FindObjectsByType<SensorNodeController>())
            {
                if (!string.IsNullOrEmpty(s.sensorId)) _sensors[s.sensorId] = s;
            }

            _zones.Clear();
            foreach (var z in FindObjectsByType<ZoneController>())
            {
                if (!string.IsNullOrEmpty(z.zoneId)) _zones[z.zoneId] = z;
            }

            _workers.Clear();
            foreach (var w in FindObjectsByType<WorkerAvatarController>())
            {
                if (!string.IsNullOrEmpty(w.workerId)) _workers[w.workerId] = w;
            }
        }

        // --- React -> Unity Commands ---

        public void OnFullStateSync(string json)
        {
            if (string.IsNullOrEmpty(json)) return;
            var payload = JsonUtility.FromJson<FullStatePayload>(json);
            if (payload == null) return;

            if (payload.sensors != null) foreach (var s in payload.sensors) ApplySensor(s);
            if (payload.zones != null) foreach (var z in payload.zones) ApplyZone(z);
            if (payload.workers != null) foreach (var w in payload.workers) ApplyWorker(w);
        }

        public void UpdateSensorData(string json)
        {
            if (string.IsNullOrEmpty(json)) return;
            if (json.Contains("\"sensors\""))
            {
                OnFullStateSync(json);
                return;
            }
            ApplySensor(JsonUtility.FromJson<SensorPayload>(json));
        }

        public void OnSensorUpdate(string json) => UpdateSensorData(json);

        public void UpdateWorkerData(string json)
        {
            if (string.IsNullOrEmpty(json)) return;
            if (json.Contains("\"workers\""))
            {
                OnFullStateSync(json);
                return;
            }
            ApplyWorker(JsonUtility.FromJson<WorkerPayload>(json));
        }

        public void OnWorkerUpdate(string json) => UpdateWorkerData(json);

        public void UpdateFanStatus(string json)
        {
            if (string.IsNullOrEmpty(json)) return;
            ApplyZone(JsonUtility.FromJson<ZonePayload>(json));
        }

        public void OnZoneUpdate(string json) => UpdateFanStatus(json);
        public void OnFanControl(string json) => UpdateFanStatus(json);

        public void FocusZone(string zoneIdOrJson)
        {
            if (string.IsNullOrEmpty(zoneIdOrJson) || cameraController == null) return;
            string zId = zoneIdOrJson.Trim();
            if (zId.StartsWith("{"))
            {
                var p = JsonUtility.FromJson<ZonePayload>(zId);
                if (p != null) zId = p.zoneId;
            }
            if (_zones.TryGetValue(zId, out var z))
            {
                cameraController.FocusOn(z.transform.position, 15f);
            }
            else
            {
                cameraController.SetPresetView(zId);
            }
        }

        public void FocusSensor(string sensorIdOrJson)
        {
            if (string.IsNullOrEmpty(sensorIdOrJson) || cameraController == null) return;
            string sId = sensorIdOrJson.Trim();
            if (sId.StartsWith("{"))
            {
                var p = JsonUtility.FromJson<SensorPayload>(sId);
                if (p != null) sId = p.sensorId;
            }
            if (_sensors.TryGetValue(sId, out var s))
            {
                s.SetHighlighted(true);
                cameraController.FocusOn(s.transform.position, 7f);
            }
        }

        public void FocusTarget(string json)
        {
            if (string.IsNullOrEmpty(json) || cameraController == null) return;
            var target = JsonUtility.FromJson<FocusPayload>(json);
            if (target == null) return;

            if (target.type == "sensor") FocusSensor(target.id);
            else if (target.type == "zone") FocusZone(target.id);
            else if (target.type == "worker" && _workers.TryGetValue(target.id, out var w))
            {
                cameraController.FocusOn(w.transform.position, 7f);
            }
        }

        public void SetVisualizationLayers(string json)
        {
            if (string.IsNullOrEmpty(json)) return;
            var layers = JsonUtility.FromJson<VisualizationLayersPayload>(json);
            if (layers == null) return;

            bool isolate = !string.IsNullOrEmpty(layers.isolateZoneId) && layers.isolateZoneId != "ALL";

            foreach (var s in _sensors.Values)
            {
                bool zoneMatch = !isolate || s.zoneId == layers.isolateZoneId;
                s.gameObject.SetActive(zoneMatch);
                s.SetLabelVisible(layers.showLabels);
                s.SetWarningVisible(layers.showWarnings);
            }

            foreach (var w in _workers.Values)
            {
                string activeZone = !string.IsNullOrEmpty(w.currentZoneId) ? w.currentZoneId : w.assignedZoneId;
                bool zoneMatch = !isolate || activeZone == layers.isolateZoneId;
                w.gameObject.SetActive(layers.showWorkers && w.isInsideMine && zoneMatch);
            }

            foreach (var v in FindObjectsByType<VehiclePathMover>())
            {
                v.gameObject.SetActive(layers.showVehicles);
            }

            foreach (var z in _zones.Values)
            {
                if (z.fanBlades != null)
                {
                    foreach (var fb in z.fanBlades)
                    {
                        if (fb != null && fb.parent != null) fb.parent.gameObject.SetActive(layers.showVentilation);
                    }
                }
            }
        }

        public void SetViewMode(string mode)
        {
            cameraController?.SetPresetView(mode);
        }

        public void ResetCamera(string _ = "")
        {
            cameraController?.ResetCamera();
        }

        private void ApplySensor(SensorPayload s)
        {
            if (s != null && !string.IsNullOrEmpty(s.sensorId) && _sensors.TryGetValue(s.sensorId, out var node))
            {
                node.UpdateTelemetry(s);
            }
        }

        private void ApplyZone(ZonePayload z)
        {
            if (z != null && !string.IsNullOrEmpty(z.zoneId) && _zones.TryGetValue(z.zoneId, out var zone))
            {
                zone.UpdateZoneState(z);
            }
        }

        private void ApplyWorker(WorkerPayload w)
        {
            if (w != null && !string.IsNullOrEmpty(w.workerId) && _workers.TryGetValue(w.workerId, out var avatar))
            {
                avatar.UpdateWorkerState(w);
            }
        }

        // --- Unity -> React Emitters ---

        public void NotifyReady()
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            MineTwin_NotifyReady();
#else
            Debug.Log("[MineTwinBridge] OnUnityReady");
#endif
        }

        public void SendUnityError(string message)
        {
            string json = $"{{\"error\":\"{message}\"}}";
#if UNITY_WEBGL && !UNITY_EDITOR
            MineTwin_OnUnityError(json);
#else
            Debug.LogError($"[MineTwinBridge -> JS] OnUnityError: {json}");
#endif
        }

        public void SendSensorSelected(string sensorId, string zoneId)
        {
            string json = $"{{\"sensorId\":\"{sensorId}\",\"zoneId\":\"{zoneId}\"}}";
#if UNITY_WEBGL && !UNITY_EDITOR
            MineTwin_OnSensorSelected(json);
#else
            Debug.Log($"[MineTwinBridge -> JS] OnSensorSelected: {json}");
#endif
        }

        public void SendWorkerSelected(string workerId, string zoneId)
        {
            string json = $"{{\"workerId\":\"{workerId}\",\"zoneId\":\"{zoneId}\"}}";
#if UNITY_WEBGL && !UNITY_EDITOR
            MineTwin_OnWorkerSelected(json);
#else
            Debug.Log($"[MineTwinBridge -> JS] OnWorkerSelected: {json}");
#endif
        }

        public void SendFanSelected(string fanId, string zoneId)
        {
            string json = $"{{\"fanId\":\"{fanId}\",\"zoneId\":\"{zoneId}\"}}";
#if UNITY_WEBGL && !UNITY_EDITOR
            MineTwin_OnFanSelected(json);
#else
            Debug.Log($"[MineTwinBridge -> JS] OnFanSelected: {json}");
#endif
        }

        public void SendZoneSelected(string zoneId)
        {
            string json = $"{{\"zoneId\":\"{zoneId}\"}}";
#if UNITY_WEBGL && !UNITY_EDITOR
            MineTwin_OnZoneSelected(json);
#else
            Debug.Log($"[MineTwinBridge -> JS] OnZoneSelected: {json}");
#endif
        }
    }
}
