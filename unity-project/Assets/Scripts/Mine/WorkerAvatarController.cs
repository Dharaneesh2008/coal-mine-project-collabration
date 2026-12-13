using UnityEngine;

namespace MineTwin.Runtime
{
    public class WorkerAvatarController : MonoBehaviour
    {
        public string workerId;
        public string workerName;
        public string designation;
        public string assignedZoneId;
        public string currentZoneId;
        public string status = "INSIDE_MINE";
        public bool isInsideMine = true;
        public string lastCheckpoint;

        [Header("Animation Parts")]
        public Transform leftLeg;
        public Transform rightLeg;
        public Transform leftArm;
        public Transform rightArm;
        public Light headlamp;

        private Vector3 _anchorPosition;
        private Vector3 _targetPosition;
        private float _walkPhase;
        private float _patrolTimer;
        private int _patrolSign = 1;

        private void Awake()
        {
            _anchorPosition = transform.position;
            _targetPosition = transform.position;
        }

        private void Update()
        {
            if (!isInsideMine) return;

            _patrolTimer += Time.deltaTime;
            if (_patrolTimer > 4.5f)
            {
                _patrolTimer = 0f;
                _patrolSign *= -1;
                _targetPosition = _anchorPosition + new Vector3(_patrolSign * 1.4f, 0f, (_patrolSign > 0 ? 0.6f : -0.6f));
            }

            float dist = Vector3.Distance(transform.position, _targetPosition);
            if (dist > 0.08f)
            {
                Vector3 dir = (_targetPosition - transform.position).normalized;
                transform.position = Vector3.MoveTowards(transform.position, _targetPosition, 1.35f * Time.deltaTime);
                if (dir.sqrMagnitude > 0.001f)
                {
                    transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(dir), 5f * Time.deltaTime);
                }
                AnimateLimbs(true);
            }
            else
            {
                AnimateLimbs(false);
            }
        }

        private void AnimateLimbs(bool walking)
        {
            if (walking)
            {
                _walkPhase += Time.deltaTime * 6.5f;
                float swing = Mathf.Sin(_walkPhase) * 26f;
                if (leftLeg) leftLeg.localRotation = Quaternion.Euler(swing, 0, 0);
                if (rightLeg) rightLeg.localRotation = Quaternion.Euler(-swing, 0, 0);
                if (leftArm) leftArm.localRotation = Quaternion.Euler(-swing * 0.7f, 0, 0);
                if (rightArm) rightArm.localRotation = Quaternion.Euler(swing * 0.7f, 0, 0);
            }
            else
            {
                _walkPhase += Time.deltaTime * 1.8f;
                float idle = Mathf.Sin(_walkPhase) * 2.5f;
                if (leftLeg) leftLeg.localRotation = Quaternion.identity;
                if (rightLeg) rightLeg.localRotation = Quaternion.identity;
                if (leftArm) leftArm.localRotation = Quaternion.Euler(idle, 0, 0);
                if (rightArm) rightArm.localRotation = Quaternion.Euler(-idle, 0, 0);
            }
        }

        public void UpdateWorkerState(WorkerPayload data)
        {
            workerName = data.name;
            designation = data.designation;
            assignedZoneId = data.assignedZoneId;
            currentZoneId = string.IsNullOrEmpty(data.currentZoneId)
                ? (data.isInsideMine ? data.assignedZoneId : "")
                : data.currentZoneId;
            status = data.status;
            isInsideMine = data.isInsideMine;
            lastCheckpoint = data.lastCheckpoint;

            gameObject.SetActive(isInsideMine);

            if (data.lastCheckpointCoords != null && isInsideMine)
            {
                int hash = Mathf.Abs((workerId ?? "").GetHashCode()) % 5;
                float offset = (hash - 2) * 0.65f;
                _anchorPosition = new Vector3(
                    data.lastCheckpointCoords.x + offset,
                    data.lastCheckpointCoords.y,
                    data.lastCheckpointCoords.z + (hash % 2 == 0 ? 0.5f : -0.5f)
                );
                _targetPosition = _anchorPosition;
            }
        }

        public void OnClicked()
        {
            string activeZone = !string.IsNullOrEmpty(currentZoneId) ? currentZoneId : assignedZoneId;
            MineTwinBridge.Instance?.SendWorkerSelected(workerId, activeZone);
        }
    }
}
