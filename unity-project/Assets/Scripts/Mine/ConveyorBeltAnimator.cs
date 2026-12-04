using UnityEngine;

namespace MineTwin.Runtime
{
    public class ConveyorBeltAnimator : MonoBehaviour
    {
        public float speed = 0.45f;
        public Transform[] coalChunks;
        public Vector3 startPoint;
        public Vector3 endPoint;

        private Renderer _rend;
        private Vector2 _offset;

        private void Awake()
        {
            _rend = GetComponent<Renderer>();
        }

        private void Update()
        {
            if (_rend != null && _rend.material != null)
            {
                _offset.y += speed * Time.deltaTime;
                _rend.material.mainTextureOffset = _offset;
            }

            if (coalChunks != null && coalChunks.Length > 0 && Vector3.Distance(startPoint, endPoint) > 0.5f)
            {
                Vector3 dir = (endPoint - startPoint).normalized;
                float len = Vector3.Distance(startPoint, endPoint);
                foreach (var chunk in coalChunks)
                {
                    if (chunk == null) continue;
                    chunk.position += dir * (speed * 2.4f * Time.deltaTime);
                    if (Vector3.Dot(chunk.position - startPoint, dir) > len)
                    {
                        chunk.position = startPoint + Vector3.up * 0.85f;
                    }
                }
            }
        }
    }
}
