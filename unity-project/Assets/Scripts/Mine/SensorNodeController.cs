using UnityEngine;

namespace MineTwin.Runtime
{
    public class SensorNodeController : MonoBehaviour
    {
        public string sensorId;
        public string sensorName;
        public string category;
        public string zoneId;
        public string unit;
        public float latestValue;
        public string status = "NORMAL";

        [Header("Visual Components")]
        public Renderer beaconRenderer;
        public Light statusLight;
        public GameObject highlightRing;
        public TextMesh floatingLabel;
        public GameObject warningMarker;

        private bool _highlighted;
        private Material _beaconMat;
        private Camera _mainCam;

        private void Awake()
        {
            if (beaconRenderer != null)
            {
                _beaconMat = beaconRenderer.material;
            }
            _mainCam = Camera.main;
            ApplyVisualStatus("NORMAL");
        }

        private void Update()
        {
            if (_mainCam == null) _mainCam = Camera.main;
            if (status == "CRITICAL" && statusLight != null)
            {
                statusLight.intensity = 2.2f + Mathf.PingPong(Time.time * 6f, 2.8f);
            }
            if (floatingLabel != null && _mainCam != null)
            {
                floatingLabel.transform.rotation = _mainCam.transform.rotation;
            }
        }

        public void UpdateTelemetry(SensorPayload data)
        {
            latestValue = data.latestValue != 0 ? data.latestValue : data.value;
            status = string.IsNullOrEmpty(data.status) ? "NORMAL" : data.status.ToUpperInvariant();
            if (!string.IsNullOrEmpty(data.name)) sensorName = data.name;
            if (!string.IsNullOrEmpty(data.unit)) unit = data.unit;
            ApplyVisualStatus(status);
        }

        public void ApplyVisualStatus(string state)
        {
            string normalized = string.IsNullOrEmpty(state) ? "NORMAL" : state.ToUpperInvariant();
            Color target = new Color(0.10f, 0.85f, 0.45f); // Green: Normal
            if (normalized == "WARNING" || normalized == "MALFUNCTION")
            {
                target = new Color(0.98f, 0.54f, 0.04f); // Orange: Warning
            }
            else if (normalized == "CRITICAL" || normalized == "DANGER")
            {
                target = new Color(0.95f, 0.22f, 0.22f); // Red: Danger
            }
            else if (normalized == "OFFLINE")
            {
                target = Color.gray; // Grey: Offline
            }

            if (_beaconMat != null)
            {
                _beaconMat.color = target;
                if (_beaconMat.HasProperty("_EmissionColor"))
                {
                    _beaconMat.EnableKeyword("_EMISSION");
                    _beaconMat.SetColor("_EmissionColor", target * (normalized == "CRITICAL" ? 3.2f : 1.8f));
                }
            }
            if (statusLight != null)
            {
                statusLight.color = target;
                statusLight.intensity = normalized == "CRITICAL" ? 3.5f : 1.6f;
            }
            if (warningMarker != null)
            {
                warningMarker.SetActive(normalized == "WARNING" || normalized == "CRITICAL");
            }
            if (floatingLabel != null)
            {
                string cat = string.IsNullOrEmpty(category) ? "SENSOR" : category;
                string reading = normalized == "OFFLINE" ? "--" : $"{latestValue:F1} {unit}";
                floatingLabel.text = $"{sensorId} [{cat}]\n{reading} ({normalized})";
                floatingLabel.color = target;
            }
        }

        public void SetLabelVisible(bool visible)
        {
            if (floatingLabel != null) floatingLabel.gameObject.SetActive(visible);
        }

        public void SetWarningVisible(bool visible)
        {
            if (warningMarker != null)
            {
                warningMarker.SetActive(visible && (status == "WARNING" || status == "CRITICAL"));
            }
        }

        public void SetHighlighted(bool active)
        {
            _highlighted = active;
            if (highlightRing != null)
            {
                highlightRing.SetActive(_highlighted);
            }
        }

        public void OnClicked()
        {
            foreach (var node in FindObjectsByType<SensorNodeController>())
            {
                node.SetHighlighted(node == this);
            }
            MineTwinBridge.Instance?.SendSensorSelected(sensorId, zoneId);
        }
    }
}
