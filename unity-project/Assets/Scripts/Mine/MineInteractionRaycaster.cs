using UnityEngine;

namespace MineTwin.Runtime
{
    public class MineInteractionRaycaster : MonoBehaviour
    {
        private Camera _cam;
        private Vector3 _pointerDownPos;

        private void Awake()
        {
            _cam = GetComponent<Camera>();
            if (_cam == null) _cam = Camera.main;
        }

        private void Update()
        {
            if (Input.GetMouseButtonDown(0))
            {
                _pointerDownPos = Input.mousePosition;
            }

            if (Input.GetMouseButtonUp(0))
            {
                if (Vector3.Distance(_pointerDownPos, Input.mousePosition) > 6f) return;

                Ray ray = _cam.ScreenPointToRay(Input.mousePosition);
                if (Physics.Raycast(ray, out RaycastHit hit, 250f))
                {
                    var sensor = hit.collider.GetComponentInParent<SensorNodeController>();
                    if (sensor != null)
                    {
                        sensor.OnClicked();
                        return;
                    }

                    var worker = hit.collider.GetComponentInParent<WorkerAvatarController>();
                    if (worker != null)
                    {
                        worker.OnClicked();
                        return;
                    }

                    if (hit.collider.gameObject.name.Contains("VentilationFan") || hit.collider.transform.parent?.name.Contains("VentilationFan") == true)
                    {
                        var zCtrl = hit.collider.GetComponentInParent<ZoneController>();
                        if (zCtrl != null)
                        {
                            MineTwinBridge.Instance?.SendFanSelected($"FAN-{zCtrl.zoneId}", zCtrl.zoneId);
                            return;
                        }
                    }

                    var zone = hit.collider.GetComponentInParent<ZoneController>();
                    if (zone != null)
                    {
                        zone.OnClicked();
                    }
                }
            }
        }
    }
}
