using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.SceneManagement;
using MineTwin.Runtime;
using MineTwin.Equipment;

namespace MineTwin.Editor
{
    public static class CoalMineSceneBuilder
    {
        private const string ScenePath = "Assets/Scenes/CoalMineDigitalTwin.unity";

        [MenuItem("MineTwin/1. Build Underground Coal Mine Scene")]
        public static void BuildSceneMenu()
        {
            BuildScene();
        }

        [MenuItem("MineTwin/2. Build Scene & Export WebGL")]
        public static void BuildSceneAndWebGL()
        {
            BuildScene();
            ExportWebGL();
        }

        public static void BuildScene()
        {
            EnsureFolders();

            Scene scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            RenderSettings.ambientMode = AmbientMode.Flat;
            RenderSettings.ambientLight = new Color(0.11f, 0.14f, 0.19f);
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.ExponentialSquared;
            RenderSettings.fogColor = new Color(0.03f, 0.05f, 0.08f);
            RenderSettings.fogDensity = 0.014f;

            // Create procedural industrial textures & materials
            var matCoalWall = CreateTexturedMaterial("CoalWallMat", GenerateCoalRockTex(), new Color(0.24f, 0.25f, 0.28f), 0.1f, 0.25f, new Vector2(4, 2));
            var matFloor = CreateTexturedMaterial("MineFloorMat", GenerateConcreteFloorTex(), new Color(0.32f, 0.34f, 0.37f), 0.15f, 0.35f, new Vector2(6, 14));
            var matSteel = CreateSolidMaterial("SteelSupportMat", new Color(0.36f, 0.42f, 0.48f), 0.8f, 0.55f);
            var matYellow = CreateTexturedMaterial("HazardStripeMat", GenerateHazardTex(), Color.white, 0.2f, 0.5f, new Vector2(2, 1));
            var matMinerBody = CreateSolidMaterial("MinerMachineMat", new Color(0.86f, 0.62f, 0.1f), 0.45f, 0.5f);
            var matRubber = CreateTexturedMaterial("ConveyorRubberMat", GenerateConveyorTex(), new Color(0.15f, 0.16f, 0.18f), 0.05f, 0.3f, new Vector2(1, 10));
            var matDuct = CreateSolidMaterial("VentDuctMat", new Color(0.45f, 0.52f, 0.58f), 0.65f, 0.6f);
            var matVest = CreateEmissiveMaterial("ReflectiveVestMat", new Color(0.95f, 0.45f, 0.05f), new Color(0.6f, 0.25f, 0.02f));
            var matHelmet = CreateEmissiveMaterial("HelmetMat", new Color(0.98f, 0.82f, 0.12f), new Color(0.15f, 0.12f, 0.0f));
            var matDarkMetal = CreateSolidMaterial("DarkMetalMat", new Color(0.12f, 0.14f, 0.17f), 0.7f, 0.5f);

            // Root Hierarchy
            var root = new GameObject("MineDigitalTwinRoot");
            var envGroup = CreateChild(root, "Environment");
            var equipGroup = CreateChild(root, "MiningEquipment");
            var zonesGroup = CreateChild(root, "MineZones");
            var sensorsGroup = CreateChild(root, "Sensors");
            var workersGroup = CreateChild(root, "Workers");

            // Directional ambient fill light (subterranean bounce)
            var dirLightGo = new GameObject("SubterraneanBounceLight");
            dirLightGo.transform.SetParent(envGroup.transform);
            dirLightGo.transform.rotation = Quaternion.Euler(55f, -35f, 0f);
            var dirLight = dirLightGo.AddComponent<Light>();
            dirLight.type = LightType.Directional;
            dirLight.intensity = 0.35f;
            dirLight.color = new Color(0.45f, 0.62f, 0.85f);

            // Build Mine Entrance Portal (z = -6 to 4)
            BuildMineEntrance(envGroup, matCoalWall, matSteel, matYellow, matFloor);

            // Build Geological Cutaway Strata, Surface Terrain, Hoist Shafts & Glowing Pipelines (Image-1 Digital Twin Style)
            BuildGeologicalCutawayAndSurface(envGroup, matCoalWall, matFloor, matSteel, matDuct, matYellow);

            // Build Main Tunnel (z = 0 to 68, width = 7m, arched height = 4.6m)
            BuildVaultedTunnel(envGroup, "MainHaulageTunnel", new Vector3(0, 0, 0), new Vector3(0, 0, 68), 7.2f, 4.6f, matCoalWall, matFloor, matSteel, matDuct);

            // Build East Branching Chamber (ZONE-B: x = 3.5 to 25, z = 32)
            BuildVaultedTunnel(envGroup, "EastExtractionDrift", new Vector3(3f, 0, 32), new Vector3(25f, 0, 32), 7.5f, 4.8f, matCoalWall, matFloor, matSteel, matDuct);

            // Build West Branching Drift (ZONE-C: x = -3.5 to -24, z = 30)
            BuildVaultedTunnel(envGroup, "WestVentilationDrift", new Vector3(-3f, 0, 30), new Vector3(-24f, 0, 30), 6.8f, 4.4f, matCoalWall, matFloor, matSteel, matDuct);

            // Build Mining Equipment, Railway, Underground Control Room, Emergency Exits & RFID Checkpoints
            BuildRailwayTracks(envGroup, new Vector3(-1.4f, 0.02f, -2f), new Vector3(-1.4f, 0.02f, 64f), matSteel, matDarkMetal);
            BuildUndergroundControlRoom(equipGroup, new Vector3(2.1f, 0f, 45f), matSteel, matDarkMetal);
            BuildEmergencyExit(equipGroup, new Vector3(-3.3f, 0f, 64f), Quaternion.Euler(0, 90f, 0), matSteel);
            BuildRfidCheckpoint(equipGroup, "RFID_ZONE-A", new Vector3(0, 0, 8f), matSteel);
            BuildRfidCheckpoint(equipGroup, "RFID_ZONE-B", new Vector3(13f, 0, 32f), Quaternion.Euler(0, 90f, 0), matSteel);
            BuildRfidCheckpoint(equipGroup, "RFID_ZONE-C", new Vector3(-13f, 0, 30f), Quaternion.Euler(0, 90f, 0), matSteel);
            BuildRfidCheckpoint(equipGroup, "RFID_ZONE-D", new Vector3(0, 0, 44f), matSteel);
            BuildRfidCheckpoint(equipGroup, "RFID_ZONE-E", new Vector3(0, 0, 60f), matSteel);

            BuildContinuousMiner(equipGroup, new Vector3(21f, 0f, 32f), Quaternion.Euler(0, -90f, 0), matMinerBody, matDarkMetal, matYellow);
            BuildShuttleVehicle(equipGroup, new Vector3(-1.4f, 0f, 15f), Quaternion.Euler(0, 180f, 0), matMinerBody, matDarkMetal, matYellow);
            BuildConveyorBelt(equipGroup, new Vector3(1.8f, 0f, 8f), new Vector3(1.8f, 0f, 32f), matSteel, matRubber, matCoalWall);
            BuildElectricalControlPanel(equipGroup, new Vector3(-2.6f, 0f, 46f), Quaternion.Euler(0, 90f, 0), matSteel, matYellow, matDarkMetal);
            BuildSafetySign(equipGroup, new Vector3(-3.3f, 2.1f, 2.5f), Quaternion.Euler(0, 90f, 0), matYellow, matDarkMetal);
            BuildSafetySign(equipGroup, new Vector3(3.3f, 2.1f, 29f), Quaternion.Euler(0, -90f, 0), matYellow, matDarkMetal);

            // Create 5 Zone Controllers + Ventilation Fans
            CreateZone(zonesGroup, "ZONE-A", "Main Entrance", new Vector3(0, 1.5f, 12f), new Vector3(0, 3.3f, 12f), Quaternion.identity, matDuct, matSteel);
            CreateZone(zonesGroup, "ZONE-B", "Extraction Area", new Vector3(18f, 1.5f, 32f), new Vector3(11f, 3.4f, 32f), Quaternion.Euler(0, 90f, 0), matDuct, matSteel);
            CreateZone(zonesGroup, "ZONE-C", "Conveyor Tunnel", new Vector3(-18f, 1.5f, 30f), new Vector3(-12f, 3.2f, 30f), Quaternion.Euler(0, -90f, 0), matDuct, matSteel);
            CreateZone(zonesGroup, "ZONE-D", "Deep Mining Area", new Vector3(0, 1.5f, 46f), new Vector3(0, 3.3f, 46f), Quaternion.identity, matDuct, matSteel);
            CreateZone(zonesGroup, "ZONE-E", "Ventilation Chamber", new Vector3(0, 1.5f, 64f), new Vector3(0, 3.3f, 62f), Quaternion.identity, matDuct, matSteel);

            // Create 13 Sensor Nodes matching Backend Seed IDs
            var sensorSpecs = new (string id, string name, string cat, string zone, string unit, Vector3 pos)[]
            {
                ("SENSOR-001", "North Portal Methane Monitor", "METHANE", "ZONE-A", "ppm", new Vector3(-2.8f, 2.2f, 12f)),
                ("SENSOR-002", "North Portal Temp Probe", "TEMPERATURE", "ZONE-A", "C", new Vector3(2.8f, 2.5f, 16f)),
                ("SENSOR-003", "East Face Primary Methane", "METHANE", "ZONE-B", "ppm", new Vector3(16f, 2.2f, 29.2f)),
                ("SENSOR-004", "East Face Respirable Dust", "DUST", "ZONE-B", "ug/m3", new Vector3(20f, 2.3f, 34.8f)),
                ("SENSOR-005", "East Face Humidity Sensor", "HUMIDITY", "ZONE-B", "%", new Vector3(15f, 2.0f, 34.8f)),
                ("SENSOR-006", "West Return CO Detector", "CO", "ZONE-C", "ppm", new Vector3(-16f, 2.3f, 27.2f)),
                ("SENSOR-007", "West Drift Methane Monitor", "METHANE", "ZONE-C", "ppm", new Vector3(-20f, 2.1f, 32.8f)),
                ("SENSOR-008", "West Drift Ambient Temp", "TEMPERATURE", "ZONE-C", "C", new Vector3(-14f, 2.4f, 27.2f)),
                ("SENSOR-009", "Substation Switchgear Temp", "TEMPERATURE", "ZONE-D", "C", new Vector3(-2.8f, 2.2f, 46f)),
                ("SENSOR-010", "Substation CO Monitor", "CO", "ZONE-D", "ppm", new Vector3(2.8f, 2.2f, 48f)),
                ("SENSOR-011", "Deep Seam Particulate Dust", "DUST", "ZONE-E", "ug/m3", new Vector3(-2.6f, 2.1f, 62f)),
                ("SENSOR-012", "Deep Seam Humidity Monitor", "HUMIDITY", "ZONE-E", "%", new Vector3(2.6f, 2.1f, 66f)),
                ("SENSOR-013", "Ventilation Chamber Air Quality", "AIR_QUALITY", "ZONE-E", "AQI", new Vector3(0f, 2.5f, 65f)),
            };

            foreach (var sp in sensorSpecs)
            {
                CreateSensorNode(sensorsGroup, sp.id, sp.name, sp.cat, sp.zone, sp.unit, sp.pos, matDarkMetal, matSteel);
            }

            // Create 20 Worker Avatars matching WRK-101..WRK-120
            var workerZones = new[]
            {
                ("WRK-101", "Aarav Patel [DEMO]", "Continuous Miner Operator", "ZONE-B", new Vector3(14.5f, 0f, 30.8f), true),
                ("WRK-102", "Rohan Nair [DEMO]", "Roof Bolter Technician", "ZONE-B", new Vector3(17.5f, 0f, 33.4f), true),
                ("WRK-103", "Karan Singh [DEMO]", "Gas Safety Inspector", "ZONE-A", new Vector3(-1.3f, 0f, 8.5f), true),
                ("WRK-104", "Suresh Yadav [DEMO]", "Shuttle Car Driver", "ZONE-A", new Vector3(0.4f, 0f, 15.2f), true),
                ("WRK-105", "Deepak Joshi [DEMO]", "Electrical Maintenance Lead", "ZONE-D", new Vector3(-1.5f, 0f, 45.2f), true),
                ("WRK-106", "Nitin Tiwari [DEMO]", "Ventilation Technician", "ZONE-C", new Vector3(-14.2f, 0f, 29.2f), true),
                ("WRK-107", "Manoj Kumar [DEMO]", "Conveyor Belt Operator", "ZONE-A", new Vector3(1.1f, 0f, 19.5f), true),
                ("WRK-108", "Prakash Rao [DEMO]", "Shift Foreman", "ZONE-B", new Vector3(19.0f, 0f, 31.2f), true),
                ("WRK-109", "Sanjay Gupta [DEMO]", "Shotfirer Specialist", "ZONE-E", new Vector3(-1.2f, 0f, 60.5f), true),
                ("WRK-110", "Imran Khan [DEMO]", "Pump & Sump Technician", "ZONE-C", new Vector3(-18.5f, 0f, 31.4f), true),
                ("WRK-111", "Vivek Mishra [DEMO]", "Longwall Support Tech", "ZONE-B", new Vector3(15.6f, 0f, 32.8f), true),
                ("WRK-112", "Harish Gowda [DEMO]", "Switchgear Engineer", "ZONE-D", new Vector3(1.4f, 0f, 48.0f), true),
                ("WRK-113", "Arjun Mehta [DEMO]", "Deep Seam Loader", "ZONE-E", new Vector3(1.4f, 0f, 64.8f), true),
                ("WRK-114", "Gaurav Bansal [DEMO]", "Rock Dusting Operator", "ZONE-B", new Vector3(13.2f, 0f, 31.5f), true),
                ("WRK-115", "Ramesh Chauhan [DEMO]", "Haulage Signalman", "ZONE-A", new Vector3(0f, 0f, -4f), false),
                ("WRK-116", "Tarun Bose [DEMO]", "Hydraulic Technician", "ZONE-D", new Vector3(0f, 0f, -4f), false),
                ("WRK-117", "Lokesh Reddy [DEMO]", "Safety Rescue Crew", "ZONE-E", new Vector3(0f, 0f, -4f), false),
                ("WRK-118", "Pankaj Saxena [DEMO]", "Ventilation Assistant", "ZONE-C", new Vector3(0f, 0f, -4f), false),
                ("WRK-119", "Dinesh Iyer [DEMO]", "Mine Surveyor", "ZONE-B", new Vector3(0f, 0f, -4f), false),
                ("WRK-120", "Nikhil Kapoor [DEMO]", "Conveyor Maintenance", "ZONE-A", new Vector3(0f, 0f, -4f), false),
            };

            foreach (var w in workerZones)
            {
                CreateWorkerAvatar(workersGroup, w.Item1, w.Item2, w.Item3, w.Item4, w.Item5, w.Item6, matVest, matHelmet, matDarkMetal);
            }

            // Camera + Interaction Raycaster
            var camGo = new GameObject("Main Camera");
            camGo.tag = "MainCamera";
            var cam = camGo.AddComponent<Camera>();
            cam.backgroundColor = new Color(0.02f, 0.04f, 0.07f);
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.farClipPlane = 200f;
            var camCtrl = camGo.AddComponent<MineCameraController>();
            camGo.AddComponent<MineInteractionRaycaster>();

            // JS <-> Unity Bridge GameObject (exact name "MineTwinBridge")
            var bridgeGo = new GameObject("MineTwinBridge");
            var bridge = bridgeGo.AddComponent<MineTwinBridge>();
            bridge.cameraController = camCtrl;

            // Save reusable Prefabs into organized category folders
            SavePrefabIfPresent(equipGroup, "ContinuousMiningMachine", "Machinery/ContinuousMiningMachine");
            SavePrefabIfPresent(equipGroup, "UndergroundMiningVehicle", "Vehicles/UndergroundMiningVehicle");
            SavePrefabIfPresent(equipGroup, "ElectricalControlPanel", "Machinery/ElectricalControlPanel");
            SavePrefabIfPresent(sensorsGroup, "SENSOR-001", "Sensors/MineSensorNode");
            SavePrefabIfPresent(workersGroup, "WRK-101", "Workers/MineWorkerAvatar");
            var fanObj = zonesGroup.transform.Find("ZONE-A/VentilationFan_ZONE-A");
            if (fanObj != null)
            {
                PrefabUtility.SaveAsPrefabAssetAndConnect(fanObj.gameObject, "Assets/Prefabs/Ventilation/MineVentilationFan.prefab", InteractionMode.AutomatedAction);
            }

            EditorSceneManager.SaveScene(scene, ScenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            Debug.Log("[CoalMineSceneBuilder] Scene built and saved at " + ScenePath);
        }

        private static void SavePrefabIfPresent(GameObject parent, string childName, string prefabName = null)
        {
            var t = parent.transform.Find(childName);
            if (t != null)
            {
                string outName = string.IsNullOrEmpty(prefabName) ? childName : prefabName;
                PrefabUtility.SaveAsPrefabAssetAndConnect(t.gameObject, $"Assets/Prefabs/{outName}.prefab", InteractionMode.AutomatedAction);
            }
        }

        public static void ExportWebGL()
        {
            System.Environment.SetEnvironmentVariable("EMCC_CORES", "1");
            PlayerSettings.companyName = "MineTwin";
            PlayerSettings.productName = "CoalMineDigitalTwin";
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
            PlayerSettings.WebGL.decompressionFallback = false;
            PlayerSettings.WebGL.emscriptenArgs = "-j1";
            PlayerSettings.SetManagedStrippingLevel(UnityEditor.Build.NamedBuildTarget.WebGL, ManagedStrippingLevel.High);
            PlayerSettings.runInBackground = true;

            string[] scenes = { ScenePath };
            string unityWebGlOut = Path.GetFullPath(Path.Combine(Application.dataPath, "..", "WebGLBuild"));
            string reactPublicOut = Path.GetFullPath(Path.Combine(Application.dataPath, "..", "..", "frontend", "public", "unity-webgl"));

            Directory.CreateDirectory(unityWebGlOut);
            var opts = new BuildPlayerOptions
            {
                scenes = scenes,
                locationPathName = unityWebGlOut,
                target = BuildTarget.WebGL,
                options = BuildOptions.None,
            };

            var report = BuildPipeline.BuildPlayer(opts);
            if (report.summary.result != UnityEditor.Build.Reporting.BuildResult.Succeeded)
            {
                Debug.LogError("[CoalMineSceneBuilder] WebGL build failed: " + report.summary.result);
                return;
            }

            // Rename build artifacts to fixed UnityWebGL.* names expected by UnityTwinCanvas.jsx
            NormalizeBuildNames(Path.Combine(unityWebGlOut, "Build"), "UnityWebGL");

            if (Directory.Exists(reactPublicOut)) Directory.Delete(reactPublicOut, true);
            CopyDirectory(unityWebGlOut, reactPublicOut);
            Debug.Log("[CoalMineSceneBuilder] WebGL build succeeded and copied to " + reactPublicOut);
        }

        private static void NormalizeBuildNames(string buildDir, string targetBase)
        {
            if (!Directory.Exists(buildDir)) return;
            foreach (var file in Directory.GetFiles(buildDir))
            {
                string name = Path.GetFileName(file);
                if (name.EndsWith(".loader.js")) MoveReplace(file, Path.Combine(buildDir, targetBase + ".loader.js"));
                else if (name.EndsWith(".framework.js")) MoveReplace(file, Path.Combine(buildDir, targetBase + ".framework.js"));
                else if (name.EndsWith(".data")) MoveReplace(file, Path.Combine(buildDir, targetBase + ".data"));
                else if (name.EndsWith(".wasm")) MoveReplace(file, Path.Combine(buildDir, targetBase + ".wasm"));
            }
        }

        private static void MoveReplace(string src, string dst)
        {
            if (src == dst) return;
            if (File.Exists(dst)) File.Delete(dst);
            File.Move(src, dst);
        }

        private static void CopyDirectory(string sourceDir, string destDir)
        {
            Directory.CreateDirectory(destDir);
            foreach (var file in Directory.GetFiles(sourceDir))
            {
                File.Copy(file, Path.Combine(destDir, Path.GetFileName(file)), true);
            }
            foreach (var dir in Directory.GetDirectories(sourceDir))
            {
                CopyDirectory(dir, Path.Combine(destDir, Path.GetFileName(dir)));
            }
        }

        private static void EnsureFolders()
        {
            string[] folders =
            {
                "Assets/Scenes",
                "Assets/Materials",
                "Assets/Models",
                "Assets/Textures",
                "Assets/Animations",
                "Assets/UI",
                "Assets/Prefabs",
                "Assets/Prefabs/Sensors",
                "Assets/Prefabs/Workers",
                "Assets/Prefabs/Vehicles",
                "Assets/Prefabs/Machinery",
                "Assets/Prefabs/Ventilation",
                "Assets/Scripts/DigitalTwin",
                "Assets/Scripts/Sensors",
                "Assets/Scripts/Workers",
            };
            foreach (var f in folders)
            {
                if (!AssetDatabase.IsValidFolder(f))
                {
                    int idx = f.LastIndexOf('/');
                    AssetDatabase.CreateFolder(f.Substring(0, idx), f.Substring(idx + 1));
                }
            }
        }

        private static GameObject CreateChild(GameObject parent, string name)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent.transform);
            return go;
        }

        private static void BuildMineEntrance(GameObject parent, Material rockMat, Material steelMat, Material hazardMat, Material floorMat)
        {
            var portal = CreateChild(parent, "MineEntrancePortal");
            CreatePrimitive(portal, PrimitiveType.Cube, "PortalDeck", new Vector3(0, -0.15f, -4f), new Vector3(12f, 0.3f, 8f), Quaternion.identity, floorMat);
            CreatePrimitive(portal, PrimitiveType.Cube, "PortalLeftHeadwall", new Vector3(-4.2f, 2.5f, -0.4f), new Vector3(1.8f, 5.2f, 1.4f), Quaternion.identity, rockMat);
            CreatePrimitive(portal, PrimitiveType.Cube, "PortalRightHeadwall", new Vector3(4.2f, 2.5f, -0.4f), new Vector3(1.8f, 5.2f, 1.4f), Quaternion.identity, rockMat);
            CreatePrimitive(portal, PrimitiveType.Cube, "PortalLintelBeam", new Vector3(0, 4.7f, -0.4f), new Vector3(10.2f, 1.0f, 1.4f), Quaternion.identity, hazardMat);
            CreatePrimitive(portal, PrimitiveType.Cube, "RfidPortalGateLeft", new Vector3(-2.6f, 1.4f, 0.8f), new Vector3(0.25f, 2.8f, 0.35f), Quaternion.identity, steelMat);
            CreatePrimitive(portal, PrimitiveType.Cube, "RfidPortalGateRight", new Vector3(2.6f, 1.4f, 0.8f), new Vector3(0.25f, 2.8f, 0.35f), Quaternion.identity, steelMat);
        }

        private static void BuildGeologicalCutawayAndSurface(GameObject parent, Material rockMat, Material floorMat, Material steelMat, Material ductMat, Material hazardMat)
        {
            var geo = CreateChild(parent, "GeologicalCutaway");
            var matSlate = CreateSolidMaterial("SurfaceSlateMat", new Color(0.37f, 0.43f, 0.49f), 0.08f, 0.25f);
            var matTerracotta = CreateSolidMaterial("StrataTerracottaMat", new Color(0.56f, 0.34f, 0.25f), 0.05f, 0.2f);
            var matTanSand = CreateSolidMaterial("StrataTanSandMat", new Color(0.73f, 0.57f, 0.42f), 0.05f, 0.22f);
            var matCoalSeam = CreateSolidMaterial("StrataCoalSeamMat", new Color(0.16f, 0.18f, 0.21f), 0.15f, 0.35f);
            var matDeepBedrock = CreateSolidMaterial("StrataDeepBedrockMat", new Color(0.25f, 0.28f, 0.33f), 0.1f, 0.28f);
            var matCyanGlow = CreateEmissiveMaterial("GlowingCyanTelemetryMat", new Color(0.13f, 0.83f, 0.93f), new Color(0.13f, 0.83f, 0.93f));
            var matOrangeBeacon = CreateEmissiveMaterial("OrangeTelemetryTowerMat", new Color(0.98f, 0.45f, 0.09f), new Color(0.5f, 0.2f, 0.02f));

            // -------------------------------------------------------------
            // TERRACED OPEN-PIT GEOLOGICAL CUTAWAY BLOCK
            // Matching media_1796026994957_ae72f599.jpg:
            // Distinct layered strata (slate -> terracotta -> tan -> coal -> bedrock)
            // stepping down around the front amphitheater pit floor.
            // -------------------------------------------------------------
            // Base deep bedrock foundation slab under the mine
            CreatePrimitive(geo, PrimitiveType.Cube, "StrataBaseBedrock", new Vector3(0f, -3.2f, 34f), new Vector3(68f, 2.4f, 76f), Quaternion.identity, matDeepBedrock);
            CreatePrimitive(geo, PrimitiveType.Cube, "StrataLowerTan", new Vector3(0f, -1.6f, 34f), new Vector3(68f, 0.8f, 76f), Quaternion.identity, matTanSand);
            CreatePrimitive(geo, PrimitiveType.Cube, "StrataLowerTerracotta", new Vector3(0f, -0.8f, 34f), new Vector3(68f, 0.8f, 76f), Quaternion.identity, matTerracotta);

            // Stepped Amphitheater Terrace Benches along North (-Z/+Z) and West (-X) rim
            // Lower Bench (Coal Seam Exposure, y = 2.0 to 4.5)
            CreatePrimitive(geo, PrimitiveType.Cube, "BenchLowerNorth", new Vector3(-4f, 2.2f, 66f), new Vector3(60f, 4.4f, 12f), Quaternion.identity, matCoalSeam);
            CreatePrimitive(geo, PrimitiveType.Cube, "BenchLowerWest", new Vector3(-28f, 2.2f, 32f), new Vector3(12f, 4.4f, 68f), Quaternion.identity, matCoalSeam);

            // Middle Bench (Tan Sandstone & Terracotta, y = 4.5 to 9.5)
            CreatePrimitive(geo, PrimitiveType.Cube, "BenchMidNorthTan", new Vector3(-6f, 5.8f, 68f), new Vector3(56f, 2.8f, 9f), Quaternion.identity, matTanSand);
            CreatePrimitive(geo, PrimitiveType.Cube, "BenchMidNorthTerra", new Vector3(-6f, 8.4f, 68.5f), new Vector3(56f, 2.4f, 8f), Quaternion.identity, matTerracotta);
            CreatePrimitive(geo, PrimitiveType.Cube, "BenchMidWestTan", new Vector3(-30f, 5.8f, 34f), new Vector3(9f, 2.8f, 64f), Quaternion.identity, matTanSand);
            CreatePrimitive(geo, PrimitiveType.Cube, "BenchMidWestTerra", new Vector3(-30.5f, 8.4f, 34f), new Vector3(8f, 2.4f, 64f), Quaternion.identity, matTerracotta);

            // Upper Plateau Rim (Cool Grey Slate Overburden, y = 10.5 to 12.2)
            CreatePrimitive(geo, PrimitiveType.Cube, "UpperPlateauNorth", new Vector3(-8f, 10.8f, 70f), new Vector3(52f, 2.4f, 6f), Quaternion.identity, matSlate);
            CreatePrimitive(geo, PrimitiveType.Cube, "UpperPlateauWest", new Vector3(-31.5f, 10.8f, 35f), new Vector3(6f, 2.4f, 62f), Quaternion.identity, matSlate);

            // Orange Telemetry Sensor Towers on the Upper Rim & Pit Floor
            Vector3[] beaconPositions = {
                new Vector3(-30f, 12.0f, 64f),
                new Vector3(14f, 12.0f, 69f),
                new Vector3(22f, 0.0f, 32f)
            };
            for (int i = 0; i < beaconPositions.Length; i++)
            {
                var bp = beaconPositions[i];
                CreatePrimitive(geo, PrimitiveType.Cylinder, $"OrangeSensorTower_{i}", bp + new Vector3(0, 1.8f, 0), new Vector3(0.75f, 1.8f, 0.75f), Quaternion.identity, matOrangeBeacon);
                CreatePrimitive(geo, PrimitiveType.Sphere, $"OrangeTowerTip_{i}", bp + new Vector3(0, 3.8f, 0), new Vector3(0.7f, 0.7f, 0.7f), Quaternion.identity, matCyanGlow);
            }

            // Glowing Cyan Telemetry Spline Paths connecting benches and pit floor
            CreatePrimitive(geo, PrimitiveType.Cylinder, "TelemetryArc_Main", new Vector3(0f, 0.35f, 34f), new Vector3(0.16f, 32f, 0.16f), Quaternion.Euler(90f, 0, 0), matCyanGlow);
            CreatePrimitive(geo, PrimitiveType.Cylinder, "TelemetryArc_EastBench", new Vector3(12f, 0.35f, 32f), new Vector3(0.16f, 12f, 0.16f), Quaternion.Euler(0, 0, 90f), matCyanGlow);
            CreatePrimitive(geo, PrimitiveType.Cylinder, "TelemetryArc_WestBench", new Vector3(-12f, 0.35f, 30f), new Vector3(0.16f, 12f, 0.16f), Quaternion.Euler(0, 0, 90f), matCyanGlow);
        }

        private static void BuildVaultedTunnel(GameObject parent, string name, Vector3 start, Vector3 end, float width, float height, Material rockMat, Material floorMat, Material steelMat, Material ductMat)
        {
            var tunnel = CreateChild(parent, name);
            Vector3 dir = (end - start);
            float length = dir.magnitude;
            Quaternion rot = Quaternion.LookRotation(dir.normalized, Vector3.up);
            Vector3 mid = (start + end) * 0.5f;

            // Floor slab
            var floor = CreatePrimitive(tunnel, PrimitiveType.Cube, "Floor", mid + Vector3.down * 0.1f, new Vector3(width, 0.2f, length), rot, floorMat);
            floor.transform.position = new Vector3(mid.x, -0.1f, mid.z);

            // Arched rock shell mesh
            var archGo = new GameObject("VaultedRockShell");
            archGo.transform.SetParent(tunnel.transform);
            archGo.transform.position = start;
            archGo.transform.rotation = rot;
            var mf = archGo.AddComponent<MeshFilter>();
            mf.sharedMesh = GenerateArchedTunnelMesh(width, height, length, 10, Mathf.Max(4, Mathf.RoundToInt(length / 2f)));
            var mr = archGo.AddComponent<MeshRenderer>();
            mr.sharedMaterial = rockMat;
            var mc = archGo.AddComponent<MeshCollider>();
            mc.sharedMesh = mf.sharedMesh;

            // Steel arch ribs + industrial ceiling lamps every 6m
            int steps = Mathf.Max(2, Mathf.FloorToInt(length / 6f));
            for (int i = 0; i <= steps; i++)
            {
                float d = (length / steps) * i;
                Vector3 pos = start + dir.normalized * d;
                CreatePrimitive(tunnel, PrimitiveType.Cube, $"RibLeft_{i}", pos + rot * new Vector3(-width * 0.44f, height * 0.42f, 0), new Vector3(0.24f, height * 0.84f, 0.28f), rot, steelMat);
                CreatePrimitive(tunnel, PrimitiveType.Cube, $"RibRight_{i}", pos + rot * new Vector3(width * 0.44f, height * 0.42f, 0), new Vector3(0.24f, height * 0.84f, 0.28f), rot, steelMat);
                CreatePrimitive(tunnel, PrimitiveType.Cube, $"RibTop_{i}", pos + rot * new Vector3(0, height * 0.86f, 0), new Vector3(width * 0.9f, 0.26f, 0.28f), rot, steelMat);

                if (i % 2 == 1)
                {
                    var lamp = new GameObject($"IndustrialLamp_{i}");
                    lamp.transform.SetParent(tunnel.transform);
                    lamp.transform.position = pos + Vector3.up * (height - 0.55f);
                    var light = lamp.AddComponent<Light>();
                    light.type = LightType.Point;
                    light.range = 13f;
                    light.intensity = 2.2f;
                    light.color = new Color(1.0f, 0.84f, 0.62f);
                }
            }

            // Overhead ventilation duct
            CreatePrimitive(tunnel, PrimitiveType.Cylinder, "VentilationDuct", mid + rot * new Vector3(width * 0.26f, height - 0.85f, 0), new Vector3(0.75f, length * 0.48f, 0.75f), rot * Quaternion.Euler(90f, 0, 0), ductMat);
        }

        private static Mesh GenerateArchedTunnelMesh(float width, float height, float length, int arcSegments, int lengthSegments)
        {
            var mesh = new Mesh();
            var verts = new List<Vector3>();
            var uvs = new List<Vector2>();
            var tris = new List<int>();

            float halfW = width * 0.5f;
            float wallH = height * 0.45f;
            float archR = halfW;

            for (int zIdx = 0; zIdx <= lengthSegments; zIdx++)
            {
                float z = (length / lengthSegments) * zIdx;
                for (int aIdx = 0; aIdx <= arcSegments; aIdx++)
                {
                    float t = (float)aIdx / arcSegments;
                    float x, y;
                    if (t < 0.2f)
                    {
                        float k = t / 0.2f;
                        x = -halfW;
                        y = k * wallH;
                    }
                    else if (t > 0.8f)
                    {
                        float k = (1f - t) / 0.2f;
                        x = halfW;
                        y = k * wallH;
                    }
                    else
                    {
                        float ang = Mathf.Lerp(Mathf.PI, 0f, (t - 0.2f) / 0.6f);
                        x = Mathf.Cos(ang) * archR;
                        y = wallH + Mathf.Sin(ang) * (height - wallH);
                    }
                    float noise = (Mathf.PerlinNoise(z * 0.35f + aIdx, aIdx * 0.7f) - 0.5f) * 0.28f;
                    verts.Add(new Vector3(x + noise * 0.5f, y + noise * 0.4f, z));
                    uvs.Add(new Vector2(t * 2f, z * 0.25f));
                }
            }

            int ringVerts = arcSegments + 1;
            for (int zIdx = 0; zIdx < lengthSegments; zIdx++)
            {
                for (int aIdx = 0; aIdx < arcSegments; aIdx++)
                {
                    int i0 = zIdx * ringVerts + aIdx;
                    int i1 = i0 + 1;
                    int i2 = (zIdx + 1) * ringVerts + aIdx;
                    int i3 = i2 + 1;
                    // Inward facing normals for interior tunnel view
                    tris.Add(i0); tris.Add(i2); tris.Add(i1);
                    tris.Add(i1); tris.Add(i2); tris.Add(i3);
                }
            }

            mesh.SetVertices(verts);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            return mesh;
        }

        private static void BuildContinuousMiner(GameObject parent, Vector3 pos, Quaternion rot, Material bodyMat, Material darkMat, Material hazardMat)
        {
            var miner = new GameObject("ContinuousMiningMachine");
            miner.transform.SetParent(parent.transform);
            miner.transform.position = pos;
            miner.transform.rotation = rot;

            CreatePrimitive(miner, PrimitiveType.Cube, "Chassis", new Vector3(0, 0.9f, 0), new Vector3(2.2f, 1.0f, 4.2f), Quaternion.identity, bodyMat, true);
            CreatePrimitive(miner, PrimitiveType.Cube, "LeftTrack", new Vector3(-1.25f, 0.45f, 0), new Vector3(0.55f, 0.9f, 3.8f), Quaternion.identity, darkMat, true);
            CreatePrimitive(miner, PrimitiveType.Cube, "RightTrack", new Vector3(1.25f, 0.45f, 0), new Vector3(0.55f, 0.9f, 3.8f), Quaternion.identity, darkMat, true);
            CreatePrimitive(miner, PrimitiveType.Cube, "CutterBoom", new Vector3(0, 1.35f, 2.3f), new Vector3(1.5f, 0.55f, 1.8f), Quaternion.Euler(-12f, 0, 0), hazardMat, true);
            CreatePrimitive(miner, PrimitiveType.Cylinder, "CutterDrum", new Vector3(0, 1.65f, 3.25f), new Vector3(1.05f, 1.4f, 1.05f), Quaternion.Euler(0, 0, 90f), darkMat, true);
            CreatePrimitive(miner, PrimitiveType.Cube, "OperatorCanopy", new Vector3(0.4f, 1.65f, -1.1f), new Vector3(0.95f, 0.65f, 1.2f), Quaternion.identity, darkMat, true);
        }

        private static void BuildShuttleVehicle(GameObject parent, Vector3 pos, Quaternion rot, Material bodyMat, Material darkMat, Material hazardMat)
        {
            var car = new GameObject("UndergroundMiningVehicle");
            car.transform.SetParent(parent.transform);
            car.transform.position = pos;
            car.transform.rotation = rot;
            car.AddComponent<VehiclePathMover>();

            CreatePrimitive(car, PrimitiveType.Cube, "HaulageBody", new Vector3(0, 0.85f, 0), new Vector3(1.85f, 0.8f, 3.6f), Quaternion.identity, bodyMat, true);
            CreatePrimitive(car, PrimitiveType.Cube, "Bumper", new Vector3(0, 0.65f, 1.88f), new Vector3(1.9f, 0.35f, 0.22f), Quaternion.identity, hazardMat, true);
            Vector3[] wheels = { new Vector3(-0.98f, 0.45f, 1.15f), new Vector3(0.98f, 0.45f, 1.15f), new Vector3(-0.98f, 0.45f, -1.15f), new Vector3(0.98f, 0.45f, -1.15f) };
            for (int i = 0; i < wheels.Length; i++)
            {
                CreatePrimitive(car, PrimitiveType.Cylinder, $"Wheel_{i}", wheels[i], new Vector3(0.85f, 0.25f, 0.85f), Quaternion.Euler(0, 0, 90f), darkMat, true);
            }
        }

        private static void BuildConveyorBelt(GameObject parent, Vector3 start, Vector3 end, Material steelMat, Material beltMat, Material coalMat)
        {
            var conv = new GameObject("CoalConveyorBelt");
            conv.transform.SetParent(parent.transform);
            Vector3 mid = (start + end) * 0.5f;
            float len = Vector3.Distance(start, end);
            Quaternion rot = Quaternion.LookRotation((end - start).normalized);

            var belt = CreatePrimitive(conv, PrimitiveType.Cube, "MovingBelt", mid + Vector3.up * 0.72f, new Vector3(1.1f, 0.1f, len), rot, beltMat, true);
            var anim = belt.AddComponent<ConveyorBeltAnimator>();
            anim.startPoint = start;
            anim.endPoint = end;
            CreatePrimitive(conv, PrimitiveType.Cube, "Frame", mid + Vector3.up * 0.6f, new Vector3(1.22f, 0.14f, len), rot, steelMat, true);

            var chunks = new List<Transform>();
            for (float z = 0; z <= len; z += 3.5f)
            {
                Vector3 p = start + (end - start).normalized * z;
                CreatePrimitive(conv, PrimitiveType.Cube, $"LegL_{z}", p + rot * new Vector3(-0.55f, 0.3f, 0), new Vector3(0.08f, 0.6f, 0.08f), rot, steelMat, true);
                CreatePrimitive(conv, PrimitiveType.Cube, $"LegR_{z}", p + rot * new Vector3(0.55f, 0.3f, 0), new Vector3(0.08f, 0.6f, 0.08f), rot, steelMat, true);
                var coal = CreatePrimitive(conv, PrimitiveType.Sphere, $"CoalPile_{z}", p + Vector3.up * 0.85f, new Vector3(0.55f, 0.25f, 0.65f), rot, coalMat, true);
                chunks.Add(coal.transform);
            }
            anim.coalChunks = chunks.ToArray();
        }

        private static void BuildRailwayTracks(GameObject parent, Vector3 start, Vector3 end, Material steelMat, Material sleeperMat)
        {
            var railRoot = CreateChild(parent, "MineRailwayTracks");
            Vector3 dir = (end - start).normalized;
            float len = Vector3.Distance(start, end);
            Quaternion rot = Quaternion.LookRotation(dir);
            Vector3 mid = (start + end) * 0.5f;
            CreatePrimitive(railRoot, PrimitiveType.Cube, "LeftRail", mid + rot * new Vector3(-0.55f, 0.04f, 0), new Vector3(0.08f, 0.08f, len), rot, steelMat);
            CreatePrimitive(railRoot, PrimitiveType.Cube, "RightRail", mid + rot * new Vector3(0.55f, 0.04f, 0), new Vector3(0.08f, 0.08f, len), rot, steelMat);
            for (float d = 0; d <= len; d += 1.8f)
            {
                Vector3 p = start + dir * d;
                CreatePrimitive(railRoot, PrimitiveType.Cube, $"Sleeper_{d:F0}", p, new Vector3(1.5f, 0.05f, 0.16f), rot, sleeperMat);
            }
        }

        private static void BuildUndergroundControlRoom(GameObject parent, Vector3 pos, Material steelMat, Material darkMat)
        {
            var room = CreateChild(parent, "UndergroundControlRoom");
            room.transform.position = pos;
            var screenMat = CreateEmissiveMaterial("ControlScreenMat", new Color(0.05f, 0.65f, 0.9f), new Color(0.1f, 0.8f, 1.0f));
            CreatePrimitive(room, PrimitiveType.Cube, "CabinBase", new Vector3(0, 1.35f, 0), new Vector3(2.4f, 2.7f, 4.2f), Quaternion.identity, steelMat, true);
            CreatePrimitive(room, PrimitiveType.Cube, "MonitorWall", new Vector3(-1.22f, 1.55f, 0), new Vector3(0.08f, 1.1f, 2.8f), Quaternion.identity, screenMat, true);
            CreatePrimitive(room, PrimitiveType.Cube, "DeskConsole", new Vector3(-0.6f, 0.8f, 0), new Vector3(0.8f, 0.8f, 2.6f), Quaternion.identity, darkMat, true);
        }

        private static void BuildEmergencyExit(GameObject parent, Vector3 pos, Quaternion rot, Material steelMat)
        {
            var exit = CreateChild(parent, "EmergencyExitPortal");
            exit.transform.position = pos;
            exit.transform.rotation = rot;
            var greenMat = CreateEmissiveMaterial("EmergencyExitGreenMat", new Color(0.06f, 0.85f, 0.45f), new Color(0.06f, 0.9f, 0.45f));
            CreatePrimitive(exit, PrimitiveType.Cube, "DoorFrame", new Vector3(0, 1.25f, 0), new Vector3(1.6f, 2.5f, 0.25f), Quaternion.identity, steelMat, true);
            CreatePrimitive(exit, PrimitiveType.Cube, "ExitSign", new Vector3(0, 2.75f, 0.08f), new Vector3(1.1f, 0.35f, 0.08f), Quaternion.identity, greenMat, true);
        }

        private static void BuildRfidCheckpoint(GameObject parent, string name, Vector3 pos, Material steelMat)
            => BuildRfidCheckpoint(parent, name, pos, Quaternion.identity, steelMat);

        private static void BuildRfidCheckpoint(GameObject parent, string name, Vector3 pos, Quaternion rot, Material steelMat)
        {
            var gate = CreateChild(parent, name);
            gate.transform.position = pos;
            gate.transform.rotation = rot;
            var rfidMat = CreateEmissiveMaterial($"{name}_LedMat", new Color(0.15f, 0.8f, 1f), new Color(0.15f, 0.85f, 1f));
            CreatePrimitive(gate, PrimitiveType.Cube, "ArchLeft", new Vector3(-1.8f, 1.3f, 0), new Vector3(0.18f, 2.6f, 0.18f), Quaternion.identity, steelMat, true);
            CreatePrimitive(gate, PrimitiveType.Cube, "ArchRight", new Vector3(1.8f, 1.3f, 0), new Vector3(0.18f, 2.6f, 0.18f), Quaternion.identity, steelMat, true);
            CreatePrimitive(gate, PrimitiveType.Cube, "RfidScannerBar", new Vector3(0, 2.65f, 0), new Vector3(3.8f, 0.2f, 0.22f), Quaternion.identity, rfidMat, true);
        }

        private static void BuildElectricalControlPanel(GameObject parent, Vector3 pos, Quaternion rot, Material steelMat, Material hazardMat, Material darkMat)
        {
            var panel = new GameObject("ElectricalControlPanel");
            panel.transform.SetParent(parent.transform);
            panel.transform.position = pos;
            panel.transform.rotation = rot;
            CreatePrimitive(panel, PrimitiveType.Cube, "Cabinet", new Vector3(0, 1.05f, 0), new Vector3(1.8f, 2.1f, 0.65f), Quaternion.identity, steelMat, true);
            CreatePrimitive(panel, PrimitiveType.Cube, "HazardBase", new Vector3(0, 0.12f, 0), new Vector3(1.86f, 0.22f, 0.7f), Quaternion.identity, hazardMat, true);
            CreatePrimitive(panel, PrimitiveType.Cube, "BreakerFace", new Vector3(0, 1.3f, 0.34f), new Vector3(1.4f, 0.9f, 0.04f), Quaternion.identity, darkMat, true);
        }

        private static void BuildSafetySign(GameObject parent, Vector3 pos, Quaternion rot, Material hazardMat, Material darkMat)
        {
            var sign = new GameObject("SafetySign");
            sign.transform.SetParent(parent.transform);
            sign.transform.position = pos;
            sign.transform.rotation = rot;
            CreatePrimitive(sign, PrimitiveType.Cube, "BoardFrame", Vector3.zero, new Vector3(1.4f, 0.7f, 0.06f), Quaternion.identity, hazardMat, true);
            CreatePrimitive(sign, PrimitiveType.Cube, "BoardInset", new Vector3(0, 0, 0.035f), new Vector3(1.15f, 0.45f, 0.02f), Quaternion.identity, darkMat, true);
        }

        private static void CreateZone(GameObject parent, string zoneId, string zoneName, Vector3 pos, Vector3 fanPos, Quaternion fanRot, Material ductMat, Material steelMat)
        {
            var zoneGo = new GameObject(zoneId);
            zoneGo.transform.SetParent(parent.transform);
            zoneGo.transform.position = pos;
            var col = zoneGo.AddComponent<BoxCollider>();
            col.size = new Vector3(6f, 3f, 6f);
            col.isTrigger = true;

            var ctrl = zoneGo.AddComponent<ZoneController>();
            ctrl.zoneId = zoneId;
            ctrl.zoneName = zoneName;

            // Industrial Fan Housing
            var fanHousing = new GameObject($"VentilationFan_{zoneId}");
            fanHousing.transform.SetParent(zoneGo.transform);
            fanHousing.transform.position = fanPos;
            fanHousing.transform.rotation = fanRot;
            CreatePrimitive(fanHousing, PrimitiveType.Cylinder, "Shroud", Vector3.zero, new Vector3(1.35f, 0.45f, 1.35f), Quaternion.Euler(90f, 0, 0), ductMat, true);

            var hub = new GameObject("FanHub");
            hub.transform.SetParent(fanHousing.transform);
            hub.transform.localPosition = Vector3.zero;
            hub.transform.localRotation = Quaternion.identity;
            for (int b = 0; b < 4; b++)
            {
                var blade = CreatePrimitive(hub, PrimitiveType.Cube, $"Blade_{b}", Vector3.zero, new Vector3(1.05f, 0.14f, 0.05f), Quaternion.Euler(0, 0, b * 45f), steelMat, true);
                blade.transform.SetParent(hub.transform);
            }

            var beacon = CreatePrimitive(zoneGo, PrimitiveType.Sphere, "ZoneStatusBeacon", fanPos + Vector3.down * 0.9f, new Vector3(0.28f, 0.28f, 0.28f), Quaternion.identity, CreateEmissiveMaterial($"{zoneId}_BeaconMat", Color.cyan, Color.cyan), true);
            var hLightGo = new GameObject("ZoneHazardLight");
            hLightGo.transform.SetParent(zoneGo.transform);
            hLightGo.transform.position = pos + Vector3.up * 1.2f;
            var hLight = hLightGo.AddComponent<Light>();
            hLight.type = LightType.Point;
            hLight.range = 12f;
            hLight.intensity = 1.2f;
            hLight.color = Color.cyan;

            ctrl.fanBlades = new[] { hub.transform };
            ctrl.hazardLights = new[] { hLight };
            ctrl.zoneBeaconRenderer = beacon.GetComponent<Renderer>();
        }

        private static void CreateSensorNode(GameObject parent, string id, string name, string category, string zoneId, string unit, Vector3 pos, Material bodyMat, Material bracketMat)
        {
            var go = new GameObject(id);
            go.transform.SetParent(parent.transform);
            go.transform.position = pos;

            var col = go.AddComponent<BoxCollider>();
            col.size = new Vector3(0.8f, 0.9f, 0.8f);

            var ctrl = go.AddComponent<SensorNodeController>();
            ctrl.sensorId = id;
            ctrl.sensorName = name;
            ctrl.category = category;
            ctrl.zoneId = zoneId;
            ctrl.unit = unit;

            CreatePrimitive(go, PrimitiveType.Cube, "MountingBracket", new Vector3(0, 0.2f, 0), new Vector3(0.18f, 0.45f, 0.18f), Quaternion.identity, bracketMat, true);
            CreatePrimitive(go, PrimitiveType.Cube, "SensorEnclosure", Vector3.zero, new Vector3(0.42f, 0.36f, 0.28f), Quaternion.identity, bodyMat, true);
            var beacon = CreatePrimitive(go, PrimitiveType.Sphere, "StatusLED", new Vector3(0, -0.24f, 0), new Vector3(0.24f, 0.24f, 0.24f), Quaternion.identity, CreateEmissiveMaterial($"{id}_Mat", Color.green, Color.green), true);
            var ring = CreatePrimitive(go, PrimitiveType.Cylinder, "HighlightRing", new Vector3(0, -0.24f, 0), new Vector3(0.55f, 0.03f, 0.55f), Quaternion.identity, CreateEmissiveMaterial($"{id}_RingMat", Color.cyan, Color.cyan), true);
            ring.SetActive(false);

            var warnCone = CreatePrimitive(go, PrimitiveType.Cube, "WarningMarker", new Vector3(0, 0.62f, 0), new Vector3(0.22f, 0.22f, 0.22f), Quaternion.Euler(45f, 45f, 0), CreateEmissiveMaterial($"{id}_WarnMat", Color.red, Color.red), true);
            warnCone.SetActive(false);

            var lblGo = new GameObject("FloatingLabel");
            lblGo.transform.SetParent(go.transform);
            lblGo.transform.localPosition = new Vector3(0, 0.95f, 0);
            var tm = lblGo.AddComponent<TextMesh>();
            tm.text = $"{id}\n0.0 {unit}";
            tm.characterSize = 0.14f;
            tm.fontSize = 36;
            tm.anchor = TextAnchor.MiddleCenter;
            tm.alignment = TextAlignment.Center;
            tm.color = Color.green;

            var lGo = new GameObject("SensorLight");
            lGo.transform.SetParent(go.transform);
            lGo.transform.localPosition = new Vector3(0, -0.35f, 0);
            var pt = lGo.AddComponent<Light>();
            pt.type = LightType.Point;
            pt.range = 5.5f;
            pt.intensity = 1.5f;

            ctrl.beaconRenderer = beacon.GetComponent<Renderer>();
            ctrl.statusLight = pt;
            ctrl.highlightRing = ring;
            ctrl.floatingLabel = tm;
            ctrl.warningMarker = warnCone;
        }

        private static void CreateWorkerAvatar(GameObject parent, string id, string name, string role, string zoneId, Vector3 pos, bool inside, Material vestMat, Material helmetMat, Material darkMat)
        {
            var go = new GameObject(id);
            go.transform.SetParent(parent.transform);
            go.transform.position = pos;
            var cap = go.AddComponent<CapsuleCollider>();
            cap.center = new Vector3(0, 0.9f, 0);
            cap.height = 1.85f;
            cap.radius = 0.35f;

            var ctrl = go.AddComponent<WorkerAvatarController>();
            ctrl.workerId = id;
            ctrl.workerName = name;
            ctrl.designation = role;
            ctrl.assignedZoneId = zoneId;
            ctrl.isInsideMine = inside;

            ctrl.leftLeg = CreatePrimitive(go, PrimitiveType.Capsule, "LeftLeg", new Vector3(-0.14f, 0.42f, 0), new Vector3(0.18f, 0.42f, 0.18f), Quaternion.identity, darkMat, true).transform;
            ctrl.rightLeg = CreatePrimitive(go, PrimitiveType.Capsule, "RightLeg", new Vector3(0.14f, 0.42f, 0), new Vector3(0.18f, 0.42f, 0.18f), Quaternion.identity, darkMat, true).transform;
            CreatePrimitive(go, PrimitiveType.Cube, "TorsoVest", new Vector3(0, 1.08f, 0), new Vector3(0.46f, 0.58f, 0.26f), Quaternion.identity, vestMat, true);
            ctrl.leftArm = CreatePrimitive(go, PrimitiveType.Capsule, "LeftArm", new Vector3(-0.32f, 1.05f, 0), new Vector3(0.14f, 0.34f, 0.14f), Quaternion.identity, vestMat, true).transform;
            ctrl.rightArm = CreatePrimitive(go, PrimitiveType.Capsule, "RightArm", new Vector3(0.32f, 1.05f, 0), new Vector3(0.14f, 0.34f, 0.14f), Quaternion.identity, vestMat, true).transform;
            CreatePrimitive(go, PrimitiveType.Sphere, "Head", new Vector3(0, 1.54f, 0), new Vector3(0.28f, 0.3f, 0.28f), Quaternion.identity, darkMat, true);
            CreatePrimitive(go, PrimitiveType.Sphere, "SafetyHelmet", new Vector3(0, 1.64f, 0), new Vector3(0.34f, 0.22f, 0.36f), Quaternion.identity, helmetMat, true);

            var lampGo = new GameObject("HelmetLamp");
            lampGo.transform.SetParent(go.transform);
            lampGo.transform.localPosition = new Vector3(0, 1.66f, 0.22f);
            var spot = lampGo.AddComponent<Light>();
            spot.type = LightType.Spot;
            spot.range = 9f;
            spot.spotAngle = 48f;
            spot.intensity = 2.4f;
            spot.color = new Color(0.95f, 0.98f, 1f);
            ctrl.headlamp = spot;

            go.SetActive(inside);
        }

        private static GameObject CreatePrimitive(GameObject parent, PrimitiveType type, string name, Vector3 pos, Vector3 scale, Quaternion rot, Material mat, bool local = false)
        {
            var go = GameObject.CreatePrimitive(type);
            go.name = name;
            go.transform.SetParent(parent.transform);
            if (local)
            {
                go.transform.localPosition = pos;
                go.transform.localRotation = rot;
            }
            else
            {
                go.transform.position = pos;
                go.transform.rotation = rot;
            }
            go.transform.localScale = scale;
            var r = go.GetComponent<Renderer>();
            if (r != null && mat != null) r.sharedMaterial = mat;
            return go;
        }

        private static Shader FindLitShader()
        {
            var s = Shader.Find("Universal Render Pipeline/Lit");
            if (s == null) s = Shader.Find("Standard");
            return s;
        }

        private static Material CreateSolidMaterial(string name, Color color, float metallic, float smoothness)
        {
            var mat = new Material(FindLitShader());
            mat.color = color;
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", color);
            if (mat.HasProperty("_Metallic")) mat.SetFloat("_Metallic", metallic);
            if (mat.HasProperty("_Smoothness")) mat.SetFloat("_Smoothness", smoothness);
            AssetDatabase.CreateAsset(mat, $"Assets/Materials/{name}.mat");
            return mat;
        }

        private static Material CreateEmissiveMaterial(string name, Color baseColor, Color emission)
        {
            var mat = new Material(FindLitShader());
            mat.color = baseColor;
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", baseColor);
            if (mat.HasProperty("_EmissionColor"))
            {
                mat.EnableKeyword("_EMISSION");
                mat.SetColor("_EmissionColor", emission * 1.6f);
            }
            AssetDatabase.CreateAsset(mat, $"Assets/Materials/{name}.mat");
            return mat;
        }

        private static Material CreateTexturedMaterial(string name, Texture2D tex, Color tint, float metallic, float smoothness, Vector2 tiling)
        {
            var mat = new Material(FindLitShader());
            mat.mainTexture = tex;
            mat.mainTextureScale = tiling;
            mat.color = tint;
            if (mat.HasProperty("_BaseMap")) mat.SetTexture("_BaseMap", tex);
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", tint);
            if (mat.HasProperty("_Metallic")) mat.SetFloat("_Metallic", metallic);
            if (mat.HasProperty("_Smoothness")) mat.SetFloat("_Smoothness", smoothness);
            AssetDatabase.CreateAsset(mat, $"Assets/Materials/{name}.mat");
            return mat;
        }

        private static Texture2D SaveTex(string name, Texture2D tex)
        {
            tex.Apply();
            string path = $"Assets/Textures/{name}.png";
            File.WriteAllBytes(Path.Combine(Application.dataPath, "..", path), tex.EncodeToPNG());
            AssetDatabase.ImportAsset(path);
            return AssetDatabase.LoadAssetAtPath<Texture2D>(path);
        }

        private static Texture2D GenerateCoalRockTex()
        {
            var tex = new Texture2D(128, 128);
            for (int y = 0; y < 128; y++)
            {
                for (int x = 0; x < 128; x++)
                {
                    float n = Mathf.PerlinNoise(x * 0.11f, y * 0.16f);
                    float strata = Mathf.PerlinNoise(x * 0.03f, y * 0.35f) * 0.4f;
                    float v = Mathf.Clamp01(0.08f + n * 0.24f + strata * 0.18f);
                    tex.SetPixel(x, y, new Color(v, v * 1.02f, v * 1.08f));
                }
            }
            return SaveTex("CoalRockAlbedo", tex);
        }

        private static Texture2D GenerateConcreteFloorTex()
        {
            var tex = new Texture2D(128, 128);
            for (int y = 0; y < 128; y++)
            {
                for (int x = 0; x < 128; x++)
                {
                    float n = Mathf.PerlinNoise(x * 0.15f, y * 0.15f) * 0.18f + 0.22f;
                    bool track = Mathf.Abs(x - 42) < 3 || Mathf.Abs(x - 86) < 3;
                    float v = track ? n * 0.65f : n;
                    tex.SetPixel(x, y, new Color(v, v, v * 1.04f));
                }
            }
            return SaveTex("MineFloorAlbedo", tex);
        }

        private static Texture2D GenerateHazardTex()
        {
            var tex = new Texture2D(128, 128);
            for (int y = 0; y < 128; y++)
            {
                for (int x = 0; x < 128; x++)
                {
                    bool stripe = ((x + y) / 16) % 2 == 0;
                    tex.SetPixel(x, y, stripe ? new Color(0.95f, 0.72f, 0.06f) : new Color(0.08f, 0.09f, 0.11f));
                }
            }
            return SaveTex("HazardStripeAlbedo", tex);
        }

        private static Texture2D GenerateConveyorTex()
        {
            var tex = new Texture2D(64, 64);
            for (int y = 0; y < 64; y++)
            {
                for (int x = 0; x < 64; x++)
                {
                    bool rib = y % 12 < 3;
                    float v = rib ? 0.26f : 0.12f;
                    tex.SetPixel(x, y, new Color(v, v, v));
                }
            }
            return SaveTex("ConveyorRubberAlbedo", tex);
        }
    }
}
