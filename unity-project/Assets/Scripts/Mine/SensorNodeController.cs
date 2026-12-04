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
            if (status == "CRITICAL" && statusLight != null)
            {
                statusLight.intensity = 2.0f + Mathf.PingPong(Time.time * 6f, 2.5f);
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
            Color target = new Color(0.06f, 0.72f, 0.51f); // Green Normal
            if (state == "WARNING" || state == "MALFUNCTION")
            {
                target = new Color(0.96f, 0.62f, 0.04f); // Amber
            }
            else if (state == "CRITICAL")
            {
                target = new Color(0.94f, 0.27f, 0.27f); // Red
            }
            else if (state == "OFFLINE")
            {
                target = Color.gray; // Grey
            }

            if (_beaconMat != null)
            {
                _beaconMat.color = target;
                if (_beaconMat.HasProperty("_EmissionColor"))
                {
                    _beaconMat.EnableKeyword("_EMISSION");
                    _beaconMat.SetColor("_EmissionColor", target * (state == "CRITICAL" ? 3.2f : 1.8f));
                }
            }
            if (statusLight != null)
            {
                statusLight.color = target;
                statusLight.intensity = state == "CRITICAL" ? 3.5f : 1.5f;
            }
            if (warningMarker != null)
            {
                warningMarker.SetActive(state == "WARNING" || state == "CRITICAL");
            }
            if (floatingLabel != null)
            {
                floatingLabel.text = $"{sensorId}\n{latestValue:F1} {unit}";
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
