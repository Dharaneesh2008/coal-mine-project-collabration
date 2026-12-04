using UnityEngine;

namespace MineTwin.Runtime
{
    public class MineCameraController : MonoBehaviour
    {
        public Vector3 pivot = new Vector3(0f, 2.2f, 30f);
        public float distance = 38f;
        public float yaw = 30f;
        public float pitch = 30f;

        private Vector3 _targetPivot;
        private float _targetDistance;
        private float _targetYaw;
        private float _targetPitch;
        private bool _isAutoFocusing;
        private Vector3 _lastMousePos;

        private void Start()
        {
            _targetPivot = pivot;
            _targetDistance = distance;
            _targetYaw = yaw;
            _targetPitch = pitch;
            ApplyCameraTransform();
        }

        private void Update()
        {
            if (_isAutoFocusing)
            {
                pivot = Vector3.Lerp(pivot, _targetPivot, Time.deltaTime * 5f);
                distance = Mathf.Lerp(distance, _targetDistance, Time.deltaTime * 5f);
                yaw = Mathf.Lerp(yaw, _targetYaw, Time.deltaTime * 5f);
                pitch = Mathf.Lerp(pitch, _targetPitch, Time.deltaTime * 5f);
                if (Vector3.Distance(pivot, _targetPivot) < 0.05f && Mathf.Abs(distance - _targetDistance) < 0.05f)
                {
                    _isAutoFocusing = false;
                }
            }

            if (Input.GetMouseButtonDown(1) || Input.GetMouseButtonDown(0) || Input.GetMouseButtonDown(2))
            {
                _lastMousePos = Input.mousePosition;
            }
            if (Input.GetMouseButton(1))
            {
                _isAutoFocusing = false;
                Vector3 delta = Input.mousePosition - _lastMousePos;
                yaw += delta.x * 0.25f;
                pitch = Mathf.Clamp(pitch - delta.y * 0.2f, 10f, 84f);
                _lastMousePos = Input.mousePosition;
            }
            else if (Input.GetMouseButton(2))
            {
                _isAutoFocusing = false;
                Vector3 delta = Input.mousePosition - _lastMousePos;
                Vector3 right = transform.right;
                Vector3 fwd = Vector3.Cross(right, Vector3.up).normalized;
                pivot -= (right * delta.x + fwd * delta.y) * 0.04f;
                _lastMousePos = Input.mousePosition;
            }

            float scroll = Input.GetAxis("Mouse ScrollWheel");
            if (Mathf.Abs(scroll) > 0.001f)
            {
                _isAutoFocusing = false;
                distance = Mathf.Clamp(distance - scroll * 12f, 4f, 75f);
            }

            float h = Input.GetAxis("Horizontal");
            float v = Input.GetAxis("Vertical");
            if (Mathf.Abs(h) > 0.01f || Mathf.Abs(v) > 0.01f)
            {
                _isAutoFocusing = false;
                Vector3 fwd = Vector3.ProjectOnPlane(transform.forward, Vector3.up).normalized;
                Vector3 right = Vector3.ProjectOnPlane(transform.right, Vector3.up).normalized;
                pivot += (fwd * v + right * h) * 14f * Time.deltaTime;
            }

            ApplyCameraTransform();
        }

        public void FocusOn(Vector3 worldPos, float desiredDistance)
        {
            _targetPivot = worldPos + Vector3.up * 1.0f;
            _targetDistance = desiredDistance;
            _targetYaw = yaw;
            _targetPitch = pitch;
            _isAutoFocusing = true;
        }

        public void ResetCamera()
        {
            SetPresetView("overview");
        }

        public void SetPresetView(string mode)
        {
            _isAutoFocusing = true;
            string m = (mode ?? "overview").ToLowerInvariant();
            if (m == "entrance" || m == "zone-a")
            {
                _targetPivot = new Vector3(0f, 2f, 8f);
                _targetDistance = 16f;
                _targetYaw = 15f;
                _targetPitch = 22f;
            }
            else if (m == "extraction" || m == "longwall" || m == "zone-b")
            {
                _targetPivot = new Vector3(17f, 1.5f, 32f);
                _targetDistance = 13f;
                _targetYaw = -42f;
                _targetPitch = 24f;
            }
            else if (m == "conveyor" || m == "zone-c")
            {
                _targetPivot = new Vector3(-12f, 1.8f, 29f);
                _targetDistance = 18f;
                _targetYaw = 45f;
                _targetPitch = 26f;
            }
            else if (m == "deep" || m == "deepmine" || m == "zone-d")
            {
                _targetPivot = new Vector3(0f, 1.8f, 46f);
                _targetDistance = 15f;
                _targetYaw = -20f;
                _targetPitch = 24f;
            }
            else if (m == "ventilation" || m == "zone-e")
            {
                _targetPivot = new Vector3(0f, 2f, 62f);
                _targetDistance = 16f;
                _targetYaw = 28f;
                _targetPitch = 26f;
            }
            else if (m == "blueprint")
            {
                _targetPivot = new Vector3(0f, 1f, 32f);
                _targetDistance = 48f;
                _targetYaw = 0f;
                _targetPitch = 82f;
            }
            else
            {
                _targetPivot = new Vector3(0f, 2.2f, 30f);
                _targetDistance = 38f;
                _targetYaw = 30f;
                _targetPitch = 30f;
            }
        }

        private void ApplyCameraTransform()
        {
            Quaternion rot = Quaternion.Euler(pitch, yaw, 0f);
            transform.position = pivot - rot * Vector3.forward * distance;
            transform.rotation = rot;
        }
    }
}
