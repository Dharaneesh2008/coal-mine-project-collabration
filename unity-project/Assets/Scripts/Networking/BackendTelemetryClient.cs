using System.Collections;
using UnityEngine;
using MineTwin.Runtime;
#if !UNITY_WEBGL
using System.Net.Http;
using System.Net.Http.Headers;
using System.Threading.Tasks;
#endif

namespace MineTwin.Networking
{
    /// <summary>
    /// Optional standalone REST fallback client when running Unity Editor / Desktop outside React WebGL.
    /// In React WebGL mode, live Socket.IO updates are pushed directly via MineTwinBridge.
    /// </summary>
    public class BackendTelemetryClient : MonoBehaviour
    {
        public string backendApiBase = "http://localhost:5000/api";
        public string jwtToken = "";
        public bool enableStandalonePolling = false;
        public float pollIntervalSeconds = 4f;

        private void Start()
        {
            if (enableStandalonePolling)
            {
                StartCoroutine(PollLoop());
            }
        }

        private IEnumerator PollLoop()
        {
            while (true)
            {
#if !UNITY_WEBGL
                if (!string.IsNullOrEmpty(jwtToken))
                {
                    var task = FetchSnapshotAsync();
                    while (!task.IsCompleted) yield return null;
                    if (!task.IsFaulted && !string.IsNullOrEmpty(task.Result))
                    {
                        MineTwinBridge.Instance?.UpdateSensorData(task.Result);
                    }
                }
#endif
                yield return new WaitForSeconds(pollIntervalSeconds);
            }
        }

#if !UNITY_WEBGL
        private static readonly HttpClient _http = new HttpClient();

        private async Task<string> FetchSnapshotAsync()
        {
            using (var req = new HttpRequestMessage(HttpMethod.Get, $"{backendApiBase}/digital-twin/sensors"))
            {
                req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", jwtToken);
                using (var res = await _http.SendAsync(req))
                {
                    if (!res.IsSuccessStatusCode) return null;
                    return await res.Content.ReadAsStringAsync();
                }
            }
        }
#endif
    }
}
