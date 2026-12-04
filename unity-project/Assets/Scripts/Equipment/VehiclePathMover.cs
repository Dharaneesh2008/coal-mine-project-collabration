using UnityEngine;

namespace MineTwin.Equipment
{
    public class VehiclePathMover : MonoBehaviour
    {
        public string vehicleId = "EQ-SHUTTLE-01";
        public string zoneId = "ZONE-A";
        public Vector3[] waypoints;
        public float speed = 2.6f;

        private int _index;

        private void Start()
        {
            if (waypoints == null || waypoints.Length < 2)
            {
                waypoints = new[]
                {
                    new Vector3(-1.4f, 0f, 6f),
                    new Vector3(-1.4f, 0f, 28f),
                    new Vector3(-1.4f, 0f, 44f),
                    new Vector3(-1.4f, 0f, 28f),
                };
            }
        }

        private void Update()
        {
            if (waypoints == null || waypoints.Length == 0) return;

            Vector3 target = waypoints[_index];
            Vector3 dir = target - transform.position;
            if (dir.magnitude < 0.25f)
            {
                _index = (_index + 1) % waypoints.Length;
                return;
            }

            transform.position = Vector3.MoveTowards(transform.position, target, speed * Time.deltaTime);
            Vector3 flat = new Vector3(dir.x, 0f, dir.z);
            if (flat.sqrMagnitude > 0.001f)
            {
                transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(flat), 5f * Time.deltaTime);
            }
        }
    }
}
