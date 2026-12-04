using UnityEngine;

namespace MineTwin.Runtime
{
    public class ZoneController : MonoBehaviour
    {
        public string zoneId;
        public string zoneName;
        public string status = "NORMAL";
        public bool ventilationActive;
        public float fanSpeedPercent = 25f;
        public bool buzzerActive;

        [Header("Zone Equipment")]
        public Transform[] fanBlades;
        public Light[] hazardLights;
        public Renderer zoneBeaconRenderer;

        private void Update()
        {
            if (fanBlades != null)
            {
                float rpmSpeed = ventilationActive ? Mathf.Lerp(180f, 950f, fanSpeedPercent / 100f) : 65f;
                foreach (var blade in fanBlades)
                {
                    if (blade != null)
                    {
                        blade.Rotate(Vector3.forward, rpmSpeed * Time.deltaTime, Space.Self);
                    }
                }
            }

            if (status == "CRITICAL" && hazardLights != null)
            {
                float pulse = 1.5f + Mathf.PingPong(Time.time * 7f, 3.0f);
                foreach (var l in hazardLights)
                {
                    if (l != null) l.intensity = pulse;
                }
            }
        }

        public void UpdateZoneState(ZonePayload data)
        {
            status = string.IsNullOrEmpty(data.status) ? "NORMAL" : data.status;
            ventilationActive = data.ventilationActive;
            fanSpeedPercent = data.fanSpeedPercent;
            buzzerActive = data.buzzerActive;
            ApplyZoneLighting();
        }

        private void ApplyZoneLighting()
        {
            Color c = new Color(0.13f, 0.83f, 0.93f); // Cyan Normal
            if (status == "WARNING") c = new Color(0.96f, 0.62f, 0.04f);
            if (status == "CRITICAL") c = new Color(0.94f, 0.25f, 0.25f);

            if (hazardLights != null)
            {
                foreach (var l in hazardLights)
                {
                    if (l != null)
                    {
                        l.color = c;
                        l.intensity = status == "NORMAL" ? 1.2f : 2.8f;
                    }
                }
            }

            if (zoneBeaconRenderer != null && zoneBeaconRenderer.material != null)
            {
                var mat = zoneBeaconRenderer.material;
                mat.color = c;
                if (mat.HasProperty("_EmissionColor"))
                {
                    mat.EnableKeyword("_EMISSION");
                    mat.SetColor("_EmissionColor", c * (status == "CRITICAL" ? 2.5f : 1.0f));
                }
            }
        }

        public void OnClicked()
        {
            MineTwinBridge.Instance?.SendZoneSelected(zoneId);
        }
    }
}
