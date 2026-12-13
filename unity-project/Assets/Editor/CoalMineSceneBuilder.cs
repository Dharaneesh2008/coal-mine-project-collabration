using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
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
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = new Color(0.22f, 0.28f, 0.38f);
            RenderSettings.ambientEquatorColor = new Color(0.14f, 0.16f, 0.2f);
            RenderSettings.ambientGroundColor = new Color(0.06f, 0.05f, 0.05f);
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.ExponentialSquared;
            RenderSettings.fogColor = new Color(0.03f, 0.05f, 0.08f);
            RenderSettings.fogDensity = 0.0052f;

            // Generate 4K (4096x4096) & 2K PBR textures (Albedo + Tangent Normal + Metallic/Smoothness Mask)
            var rock4K = MineTextureGenerator.GenerateCoalRock4KSet();
            var floor2K = MineTextureGenerator.GenerateMineFloor2KSet();
            var hazard1K = MineTextureGenerator.GenerateHazardStripe1K();
            var belt1K = MineTextureGenerator.GenerateConveyorRubber1K();
            var steelCorrugated1K = MineTextureGenerator.GenerateCorrugatedSteel1K();

            // 7 Stratified Geological 4K PBR Materials
            var matSlateOverburden = CreatePbrMaterial("StrataSlate4KMat", rock4K, new Color(0.36f, 0.42f, 0.48f), 0.08f, 0.28f, 0.85f, new Vector2(8f, 8f));
            var matFerricClay = CreatePbrMaterial("StrataTerracotta4KMat", rock4K, new Color(0.62f, 0.37f, 0.26f), 0.04f, 0.22f, 1.0f, new Vector2(8f, 6f));
            var matSandstone = CreatePbrMaterial("StrataSandstone4KMat", rock4K, new Color(0.76f, 0.6f, 0.43f), 0.04f, 0.24f, 0.95f, new Vector2(8f, 8f));
            var matShale = CreatePbrMaterial("StrataShale4KMat", rock4K, new Color(0.45f, 0.31f, 0.25f), 0.08f, 0.28f, 1.05f, new Vector2(9f, 7f));
            var matCoalSeam = CreatePbrMaterial("CoalWallMat", rock4K, new Color(0.11f, 0.13f, 0.16f), 0.26f, 0.56f, 1.15f, new Vector2(6f, 4f));
            var matPitFloor = CreatePbrMaterial("PitFloor2KMat", floor2K, new Color(0.44f, 0.46f, 0.49f), 0.1f, 0.34f, 0.9f, new Vector2(12f, 12f));
            var matDeepBedrock = CreatePbrMaterial("StrataBedrock4KMat", rock4K, new Color(0.22f, 0.25f, 0.3f), 0.14f, 0.36f, 1.1f, new Vector2(7f, 7f));
            Material[] strataMaterials = { matSlateOverburden, matFerricClay, matSandstone, matShale, matCoalSeam, matPitFloor, matDeepBedrock };

            // Underground Tunnel & Industrial Equipment PBR Materials
            var matTunnelFloor = CreatePbrMaterial("MineFloorMat", floor2K, new Color(0.38f, 0.4f, 0.43f), 0.12f, 0.38f, 0.8f, new Vector2(5f, 24f));
            var matSteel = CreateSolidMaterial("SteelSupportMat", new Color(0.4f, 0.46f, 0.52f), 0.82f, 0.58f);
            var matCorrugatedSteel = CreatePbrMaterial("CorrugatedCladdingMat", new MineTextureGenerator.PbrTextureSet { albedo = steelCorrugated1K }, new Color(0.68f, 0.74f, 0.82f), 0.65f, 0.52f, 0f, new Vector2(3f, 2f));
            var matWasheryBlue = CreatePbrMaterial("WasheryCladdingMat", new MineTextureGenerator.PbrTextureSet { albedo = steelCorrugated1K }, new Color(0.18f, 0.4f, 0.78f), 0.55f, 0.48f, 0f, new Vector2(3f, 2f));
            var matYellow = CreatePbrMaterial("HazardStripeMat", new MineTextureGenerator.PbrTextureSet { albedo = hazard1K }, Color.white, 0.2f, 0.52f, 0f, new Vector2(2f, 1f));
            var matMinerBody = CreateSolidMaterial("MinerMachineMat", new Color(0.92f, 0.64f, 0.08f), 0.45f, 0.58f);
            var matRubber = CreatePbrMaterial("ConveyorRubberMat", new MineTextureGenerator.PbrTextureSet { albedo = belt1K }, new Color(0.22f, 0.23f, 0.26f), 0.06f, 0.36f, 0f, new Vector2(1f, 20f));
            var matDuct = CreateSolidMaterial("VentDuctMat", new Color(0.9f, 0.54f, 0.08f), 0.32f, 0.52f);
            var matVest = CreateEmissiveMaterial("ReflectiveVestMat", new Color(0.96f, 0.46f, 0.06f), new Color(0.45f, 0.2f, 0.02f));
            var matHelmet = CreateEmissiveMaterial("HelmetMat", new Color(0.98f, 0.84f, 0.14f), new Color(0.18f, 0.14f, 0.0f));
            var matDarkMetal = CreateSolidMaterial("DarkMetalMat", new Color(0.12f, 0.14f, 0.17f), 0.72f, 0.54f);
            var matChrome = CreateSolidMaterial("ChromeMetalMat", new Color(0.82f, 0.86f, 0.9f), 0.92f, 0.84f);
            var matCabGlass = CreateSolidMaterial("CabGlassMat", new Color(0.2f, 0.65f, 0.88f), 0.15f, 0.88f);
            var matWater = CreateTransparentMaterial("SumpWaterMat", new Color(0.06f, 0.48f, 0.62f, 0.84f), 0.2f, 0.86f);
            var matHeadlampGlow = CreateEmissiveMaterial("HeadlampGlowMat", new Color(1f, 0.96f, 0.78f), new Color(1f, 0.94f, 0.7f) * 2.2f);
            var matCyanGlow = CreateEmissiveMaterial("GlowingCyanTelemetryMat", new Color(0.12f, 0.84f, 0.96f), new Color(0.14f, 0.88f, 1.0f) * 1.9f);
            var matCyanTranslucent = CreateTransparentMaterial("ShaftColumnGlassMat", new Color(0.14f, 0.78f, 0.94f, 0.28f), 0.1f, 0.9f);
            var matAmberPipeGlow = CreateEmissiveMaterial("GlowingAmberPipeMat", new Color(0.98f, 0.58f, 0.1f), new Color(0.95f, 0.48f, 0.08f) * 1.4f);
            var matGreenPipeGlow = CreateEmissiveMaterial("GlowingGreenPipeMat", new Color(0.12f, 0.86f, 0.45f), new Color(0.12f, 0.9f, 0.48f) * 1.4f);

            // Root Hierarchy (preserving all expected scene root/group names)
            var root = new GameObject("MineDigitalTwinRoot");
            var envGroup = CreateChild(root, "Environment");
            var equipGroup = CreateChild(root, "MiningEquipment");
            var zonesGroup = CreateChild(root, "MineZones");
            var sensorsGroup = CreateChild(root, "Sensors");
            var workersGroup = CreateChild(root, "Workers");

            // Key Sun Directional Light + Rim Fill Light (4K Cascades over 144m complex)
            var sunGo = new GameObject("DirectionalSunLight");
            sunGo.transform.SetParent(envGroup.transform);
            sunGo.transform.rotation = Quaternion.Euler(46f, -38f, 0f);
            var sunLight = sunGo.AddComponent<Light>();
            sunLight.type = LightType.Directional;
            sunLight.intensity = 1.65f;
            sunLight.color = new Color(1.0f, 0.96f, 0.88f);
            sunLight.shadows = LightShadows.Soft;
            sunLight.shadowStrength = 0.82f;
            sunLight.shadowBias = 0.04f;
            sunLight.shadowNormalBias = 0.35f;

            var rimGo = new GameObject("AtmosphericRimFillLight");
            rimGo.transform.SetParent(envGroup.transform);
            rimGo.transform.rotation = Quaternion.Euler(28f, 138f, 0f);
            var rimLight = rimGo.AddComponent<Light>();
            rimLight.type = LightType.Directional;
            rimLight.intensity = 0.48f;
            rimLight.color = new Color(0.38f, 0.68f, 0.95f);
            rimLight.shadows = LightShadows.None;

            // Global URP Post-Processing Volume (ACES Tonemapping + Bloom + Vignette)
            ConfigurePostProcessingVolume(envGroup);

            // 1. Build 180m x 180m Sculpted 4K PBR Multi-Bench Geological Cutaway Complex + 56 Bench Boulders
            MineGeologyAndAssets.BuildGeologicalCutawayTerrain(envGroup, strataMaterials);

            // 2. Build Interconnected Large-Scale Vaulted Underground Tunnels (>290m combined galleries!)
            BuildVaultedTunnel(envGroup, "MainHaulageTunnel", new Vector3(0f, 0f, -2f), new Vector3(0f, 0f, 118f), 9.6f, 5.8f, matCoalSeam, matTunnelFloor, matSteel, matDuct);
            BuildVaultedTunnel(envGroup, "EastExtractionDrift", new Vector3(4.5f, 0f, 56f), new Vector3(56f, 0f, 56f), 10.4f, 6.0f, matCoalSeam, matTunnelFloor, matSteel, matDuct);
            BuildVaultedTunnel(envGroup, "WestConveyorDrift", new Vector3(-4.5f, 0f, 52f), new Vector3(-54f, 0f, 52f), 9.4f, 5.6f, matCoalSeam, matTunnelFloor, matSteel, matDuct);
            BuildVaultedTunnel(envGroup, "EastHoistCrosscut", new Vector3(46f, 0f, 54f), new Vector3(46f, 0f, 94f), 8.2f, 5.2f, matCoalSeam, matTunnelFloor, matSteel, matDuct);
            BuildVaultedTunnel(envGroup, "DeepSeamCrosscut", new Vector3(0f, 0f, 112f), new Vector3(46f, 0f, 88f), 8.2f, 5.2f, matCoalSeam, matTunnelFloor, matSteel, matDuct);

            // 3. Mine Portal Entrance, Rail Tracks, Coupled Rail Ore Carts, & RFID Checkpoints
            BuildMineEntrance(envGroup, matCoalSeam, matSteel, matYellow, matTunnelFloor, matHeadlampGlow);
            BuildRailwayTracks(envGroup, new Vector3(-1.8f, 0.04f, -6f), new Vector3(-1.8f, 0.04f, 114f), matSteel, matDarkMetal, matCoalSeam);

            // 4. Industrial Surface + Underground Infrastructure (Silos, Crusher, Sump Lake, Headframe, Utility Pipes)
            BuildProcessingPlantAndSilos(equipGroup, matCorrugatedSteel, matWasheryBlue, matSteel, matRubber, matCoalSeam);
            BuildDewateringSumpAndSubstation(equipGroup, matWater, matSteel, matDarkMetal, matYellow, matCyanGlow);
            Vector3 shaftSurfacePos = new Vector3(46f, MineGeologyAndAssets.GetTerrainElevation(46f, 88f), 88f);
            MineGeologyAndAssets.BuildHeadframeAndShaft(equipGroup, shaftSurfacePos, 0f, matSteel, matMinerBody, matCorrugatedSteel, matCyanTranslucent);
            BuildIlluminatedPipelineNetwork(envGroup, matCyanGlow, matAmberPipeGlow, matGreenPipeGlow);

            // 5. Continuous Miner, Heavy Excavators, & Articulated Haul Trucks across Open-Pit Benches & Tunnels
            BuildContinuousMiner(equipGroup, new Vector3(48f, 0f, 56f), Quaternion.Euler(0, -90f, 0), matMinerBody, matDarkMetal, matYellow, matChrome);
            BuildContinuousMiner(equipGroup, new Vector3(-42f, 0f, 52f), Quaternion.Euler(0, 90f, 0), matMinerBody, matDarkMetal, matYellow, matChrome, "ContinuousMiningMachine_West");

            BuildConveyorBelt(equipGroup, new Vector3(2.2f, 0f, 10f), new Vector3(2.2f, 0f, 56f), matSteel, matRubber, matCoalSeam);
            BuildUndergroundControlRoom(equipGroup, new Vector3(3.1f, 0f, 82f), matSteel, matDarkMetal, matCyanGlow);
            BuildElectricalControlPanel(equipGroup, new Vector3(-3.6f, 0f, 84f), Quaternion.Euler(0, 90f, 0), matSteel, matYellow, matDarkMetal);
            BuildEmergencyExit(equipGroup, new Vector3(-4.2f, 0f, 112f), Quaternion.Euler(0, 90f, 0), matSteel, matGreenPipeGlow);

            // Dynamic Tunnel Shuttle + Open-Pit Haulage Fleet (preserved first vehicle name "UndergroundMiningVehicle")
            MineGeologyAndAssets.BuildDetailedHaulTruck(
                equipGroup,
                "UndergroundMiningVehicle",
                new Vector3(-1.8f, 0f, 22f),
                Quaternion.identity,
                matMinerBody,
                matDarkMetal,
                matChrome,
                matCabGlass,
                matYellow,
                matCoalSeam,
                matHeadlampGlow,
                new[]
                {
                    new Vector3(-1.8f, 0f, 10f),
                    new Vector3(-1.8f, 0f, 54f),
                    new Vector3(-1.8f, 0f, 102f),
                    new Vector3(-1.8f, 0f, 54f),
                },
                "ZONE-A"
            );

            Vector3 pB1 = BenchPt(-18f, 26f), pB2 = BenchPt(16f, 24f), pB3 = BenchPt(24f, 68f);
            MineGeologyAndAssets.BuildDetailedHaulTruck(
                equipGroup, "HaulTruck_Bench_02", pB1, Quaternion.Euler(0, 72f, 0),
                matMinerBody, matDarkMetal, matChrome, matCabGlass, matYellow, matCoalSeam, matHeadlampGlow,
                new[] { pB1, pB2, pB3, pB2 }, "ZONE-B"
            );
            Vector3 pC1 = BenchPt(-36f, 64f), pC2 = BenchPt(-24f, 86f), pC3 = BenchPt(-44f, 92f);
            MineGeologyAndAssets.BuildDetailedHaulTruck(
                equipGroup, "HaulTruck_Washery_03", pC1, Quaternion.Euler(0, 145f, 0),
                matMinerBody, matDarkMetal, matChrome, matCabGlass, matYellow, matCoalSeam, matHeadlampGlow,
                new[] { pC1, pC2, pC3, pC2 }, "ZONE-C"
            );
            Vector3 pD1 = BenchPt(32f, 18f), pD2 = BenchPt(42f, 44f);
            MineGeologyAndAssets.BuildDetailedHaulTruck(
                equipGroup, "HaulTruck_EastRim_04", pD1, Quaternion.Euler(0, 22f, 0),
                matMinerBody, matDarkMetal, matChrome, matCabGlass, matYellow, matCoalSeam, matHeadlampGlow,
                new[] { pD1, pD2 }, "ZONE-D"
            );

            // 4 Hydraulic Mining Excavators on Pit Terraces & Rim + 2 Surface Blast-Hole Rotary Drill Rigs
            MineGeologyAndAssets.BuildDetailedExcavator(equipGroup, "Excavator_NorthRim", BenchPt(-24f, 14f), Quaternion.Euler(0, 125f, 0), matMinerBody, matDarkMetal, matChrome, matCabGlass, matYellow);
            MineGeologyAndAssets.BuildDetailedExcavator(equipGroup, "Excavator_ExtractionPit", BenchPt(8f, 40f), Quaternion.Euler(0, -45f, 0), matMinerBody, matDarkMetal, matChrome, matCabGlass, matYellow);
            MineGeologyAndAssets.BuildDetailedExcavator(equipGroup, "Excavator_WestBench", BenchPt(-30f, 54f), Quaternion.Euler(0, 75f, 0), matMinerBody, matDarkMetal, matChrome, matCabGlass, matYellow);
            MineGeologyAndAssets.BuildDetailedExcavator(equipGroup, "Excavator_DeepSump", BenchPt(24f, 46f), Quaternion.Euler(0, -110f, 0), matMinerBody, matDarkMetal, matChrome, matCabGlass, matYellow);

            MineGeologyAndAssets.BuildSurfaceDrillRig(equipGroup, "SurfaceDrillRig_WestBench", BenchPt(-58f, 34f), Quaternion.Euler(0, 35f, 0), matMinerBody, matDarkMetal, matSteel, matChrome, matYellow, matCabGlass, matHeadlampGlow);
            MineGeologyAndAssets.BuildSurfaceDrillRig(equipGroup, "SurfaceDrillRig_EastHighwall", BenchPt(60f, 42f), Quaternion.Euler(0, -135f, 0), matMinerBody, matDarkMetal, matSteel, matChrome, matYellow, matCabGlass, matHeadlampGlow);
            BuildPerimeterFloodlights(envGroup, matSteel, matHeadlampGlow);

            // 6. RFID Checkpoints across all 5 Operational Zones
            BuildRfidCheckpoint(equipGroup, "RFID_ZONE-A", new Vector3(0, 0, 10f), matSteel);
            BuildRfidCheckpoint(equipGroup, "RFID_ZONE-B", new Vector3(22f, 0, 56f), Quaternion.Euler(0, 90f, 0), matSteel);
            BuildRfidCheckpoint(equipGroup, "RFID_ZONE-C", new Vector3(-22f, 0, 52f), Quaternion.Euler(0, 90f, 0), matSteel);
            BuildRfidCheckpoint(equipGroup, "RFID_ZONE-D", new Vector3(0, 0, 78f), matSteel);
            BuildRfidCheckpoint(equipGroup, "RFID_ZONE-E", new Vector3(0, 0, 104f), matSteel);

            // 7. Create 5 Zone Controllers & Multi-Blade Ventilation Fans
            CreateZone(zonesGroup, "ZONE-A", "Main Portal & Haulage Drift", new Vector3(0f, 2.2f, 16f), new Vector3(0f, 4.3f, 16f), Quaternion.identity, matDuct, matSteel);
            CreateZone(zonesGroup, "ZONE-B", "East Seam Extraction Chamber", new Vector3(32f, 2.2f, 56f), new Vector3(20f, 4.5f, 56f), Quaternion.Euler(0, 90f, 0), matDuct, matSteel);
            CreateZone(zonesGroup, "ZONE-C", "West Conveyor & Washery Drift", new Vector3(-30f, 2.2f, 52f), new Vector3(-20f, 4.2f, 52f), Quaternion.Euler(0, -90f, 0), matDuct, matSteel);
            CreateZone(zonesGroup, "ZONE-D", "Substation & Deep Sump Sector", new Vector3(0f, 2.2f, 82f), new Vector3(0f, 4.3f, 82f), Quaternion.identity, matDuct, matSteel);
            CreateZone(zonesGroup, "ZONE-E", "Deep Seam Refuge & Hoist Shaft", new Vector3(0f, 2.2f, 112f), new Vector3(0f, 4.3f, 108f), Quaternion.identity, matDuct, matSteel);

            // 8. Create 13 Industrial Sensor Stations (matching SENSOR-001..013) + Luminous Telemetry Spline Arcs
            var sensorSpecs = new (string id, string name, string cat, string zone, string unit, Vector3 pos)[]
            {
                ("SENSOR-001", "North Portal Methane Monitor", "METHANE", "ZONE-A", "ppm", new Vector3(-3.8f, 2.6f, 14f)),
                ("SENSOR-002", "North Portal Temp Probe", "TEMPERATURE", "ZONE-A", "°C", new Vector3(3.8f, 2.8f, 24f)),
                ("SENSOR-003", "East Face Primary Methane", "METHANE", "ZONE-B", "ppm", new Vector3(28f, 2.7f, 52f)),
                ("SENSOR-004", "East Face Respirable Dust", "DUST", "ZONE-B", "µg/m³", new Vector3(40f, 2.7f, 60f)),
                ("SENSOR-005", "East Face Humidity Sensor", "HUMIDITY", "ZONE-B", "%", new Vector3(22f, 2.6f, 60f)),
                ("SENSOR-006", "West Return CO Detector", "CO", "ZONE-C", "ppm", new Vector3(-24f, 2.6f, 48.2f)),
                ("SENSOR-007", "West Washery Methane Pylon", "METHANE", "ZONE-C", "ppm", BenchPt(-38f, 74f) + Vector3.up * 0.2f),
                ("SENSOR-008", "West Drift Ambient Temp", "TEMPERATURE", "ZONE-C", "°C", new Vector3(-16f, 2.7f, 48.2f)),
                ("SENSOR-009", "Substation Switchgear Temp", "TEMPERATURE", "ZONE-D", "°C", new Vector3(-3.8f, 2.6f, 80f)),
                ("SENSOR-010", "Substation CO Monitor", "CO", "ZONE-D", "ppm", new Vector3(3.8f, 2.6f, 86f)),
                ("SENSOR-011", "Deep Seam Particulate Dust", "DUST", "ZONE-E", "µg/m³", new Vector3(-3.6f, 2.6f, 108f)),
                ("SENSOR-012", "Deep Seam Humidity Monitor", "HUMIDITY", "ZONE-E", "%", new Vector3(3.6f, 2.6f, 114f)),
                ("SENSOR-013", "Hoist Shaft Collar Air Quality", "AIR_QUALITY", "ZONE-E", "AQI", BenchPt(42f, 84f) + Vector3.up * 0.2f),
            };

            var sensorPositions = new List<Vector3>();
            foreach (var sp in sensorSpecs)
            {
                CreateSensorNode(sensorsGroup, sp.id, sp.name, sp.cat, sp.zone, sp.unit, sp.pos, matDarkMetal, matSteel, matCyanGlow);
                sensorPositions.Add(sp.pos);
            }
            BuildTelemetryMeshArcs(sensorsGroup, sensorPositions, matCyanGlow);

            // 9. Create 20 Detailed Miners (WRK-101..WRK-120) with Safety Vests, Helmets, Self-Rescuers & LODs
            var workerSpecs = new[]
            {
                ("WRK-101", "Aarav Patel [DEMO]", "Continuous Miner Operator", "ZONE-B", new Vector3(32f, 0f, 54.5f), true),
                ("WRK-102", "Rohan Nair [DEMO]", "Roof Bolter Technician", "ZONE-B", new Vector3(41f, 0f, 57.8f), true),
                ("WRK-103", "Karan Singh [DEMO]", "Gas Safety Inspector", "ZONE-A", new Vector3(-2.4f, 0f, 12f), true),
                ("WRK-104", "Suresh Yadav [DEMO]", "Shuttle Car Driver", "ZONE-A", new Vector3(1.2f, 0f, 26f), true),
                ("WRK-105", "Deepak Joshi [DEMO]", "Electrical Maintenance Lead", "ZONE-D", new Vector3(-2.4f, 0f, 82f), true),
                ("WRK-106", "Nitin Tiwari [DEMO]", "Ventilation Technician", "ZONE-C", new Vector3(-20f, 0f, 50.5f), true),
                ("WRK-107", "Manoj Kumar [DEMO]", "Conveyor Belt Operator", "ZONE-A", new Vector3(1.5f, 0f, 34f), true),
                ("WRK-108", "Prakash Rao [DEMO]", "Shift Foreman", "ZONE-B", new Vector3(36f, 0f, 55f), true),
                ("WRK-109", "Sanjay Gupta [DEMO]", "Shotfirer Specialist", "ZONE-E", new Vector3(-2.0f, 0f, 108f), true),
                ("WRK-110", "Imran Khan [DEMO]", "Pump & Sump Technician", "ZONE-C", new Vector3(-31f, 0f, 53.2f), true),
                ("WRK-111", "Vivek Mishra [DEMO]", "Longwall Support Tech", "ZONE-B", new Vector3(26f, 0f, 56.5f), true),
                ("WRK-112", "Harish Gowda [DEMO]", "Switchgear Engineer", "ZONE-D", new Vector3(2.1f, 0f, 84.5f), true),
                ("WRK-113", "Arjun Mehta [DEMO]", "Deep Seam Loader", "ZONE-E", new Vector3(2.2f, 0f, 112f), true),
                ("WRK-114", "Gaurav Bansal [DEMO]", "Rock Dusting Operator", "ZONE-B", new Vector3(18f, 0f, 55.2f), true),
                ("WRK-115", "Ramesh Chauhan [DEMO]", "Haulage Signalman", "ZONE-A", new Vector3(0f, 0f, -8f), false),
                ("WRK-116", "Tarun Bose [DEMO]", "Hydraulic Technician", "ZONE-D", new Vector3(0f, 0f, -8f), false),
                ("WRK-117", "Lokesh Reddy [DEMO]", "Safety Rescue Crew", "ZONE-E", new Vector3(0f, 0f, -8f), false),
                ("WRK-118", "Pankaj Saxena [DEMO]", "Ventilation Assistant", "ZONE-C", new Vector3(0f, 0f, -8f), false),
                ("WRK-119", "Dinesh Iyer [DEMO]", "Mine Surveyor", "ZONE-B", new Vector3(0f, 0f, -8f), false),
                ("WRK-120", "Nikhil Kapoor [DEMO]", "Conveyor Maintenance", "ZONE-A", new Vector3(0f, 0f, -8f), false),
            };
            for (int i = 0; i < workerSpecs.Length; i++)
            {
                var w = workerSpecs[i];
                CreateWorkerAvatar(workersGroup, w.Item1, w.Item2, w.Item3, w.Item4, w.Item5, w.Item6, matVest, matHelmet, matDarkMetal, matChrome, i < 6);
            }

            // 10. Atmospheric Subterranean Dust Particles
            CreateAtmosphericDustParticles(envGroup);

            // 11. Main Camera (URP 4K AA & Post-Processing) + Bridge
            var camGo = new GameObject("Main Camera");
            camGo.tag = "MainCamera";
            var cam = camGo.AddComponent<Camera>();
            cam.backgroundColor = new Color(0.02f, 0.04f, 0.07f);
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.farClipPlane = 450f;
            cam.fieldOfView = 42f;
            var urpCam = camGo.AddComponent<UniversalAdditionalCameraData>();
            urpCam.renderPostProcessing = true;
            urpCam.antialiasing = AntialiasingMode.SubpixelMorphologicalAntiAliasing;
            urpCam.antialiasingQuality = AntialiasingQuality.High;

            var camCtrl = camGo.AddComponent<MineCameraController>();
            camGo.AddComponent<MineInteractionRaycaster>();

            var bridgeGo = new GameObject("MineTwinBridge");
            var bridge = bridgeGo.AddComponent<MineTwinBridge>();
            bridge.cameraController = camCtrl;

            // Save Prefabs cleanly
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
            Debug.Log("[CoalMineSceneBuilder] Upgraded 4K 180m x 180m Coal Mine Digital Twin saved cleanly at " + ScenePath);
        }

        private static Vector3 BenchPt(float x, float z)
        {
            return new Vector3(x, MineGeologyAndAssets.GetTerrainElevation(x, z), z);
        }

        private static void ConfigurePostProcessingVolume(GameObject parent)
        {
            var volGo = new GameObject("GlobalPostProcessVolume");
            volGo.transform.SetParent(parent.transform);
            var vol = volGo.AddComponent<Volume>();
            vol.isGlobal = true;

            var profile = ScriptableObject.CreateInstance<VolumeProfile>();
            var tone = profile.Add<Tonemapping>(true);
            tone.mode.Override(TonemappingMode.ACES);

            var bloom = profile.Add<Bloom>(true);
            bloom.threshold.Override(0.95f);
            bloom.intensity.Override(0.32f);
            bloom.scatter.Override(0.62f);

            var vig = profile.Add<Vignette>(true);
            vig.intensity.Override(0.18f);
            vig.smoothness.Override(0.35f);

            var adj = profile.Add<ColorAdjustments>(true);
            adj.postExposure.Override(0.15f);
            adj.contrast.Override(12f);

            const string profilePath = "Assets/Settings/Mine4KVolumeProfile.asset";
            if (AssetDatabase.LoadAssetAtPath<VolumeProfile>(profilePath) != null)
            {
                AssetDatabase.DeleteAsset(profilePath);
            }
            AssetDatabase.CreateAsset(profile, profilePath);
            vol.sharedProfile = AssetDatabase.LoadAssetAtPath<VolumeProfile>(profilePath);
        }

        private static void CreateAtmosphericDustParticles(GameObject parent)
        {
            var pGo = new GameObject("SubterraneanDustParticles");
            pGo.transform.SetParent(parent.transform);
            pGo.transform.position = new Vector3(0f, 6f, 52f);

            var ps = pGo.AddComponent<ParticleSystem>();
            var main = ps.main;
            main.maxParticles = 620;
            main.startLifetime = 14f;
            main.startSpeed = 0.25f;
            main.startSize = 0.14f;
            main.startColor = new Color(0.75f, 0.82f, 0.9f, 0.28f);

            var shape = ps.shape;
            shape.shapeType = ParticleSystemShapeType.Box;
            shape.scale = new Vector3(155f, 26f, 155f);

            var psRend = pGo.GetComponent<ParticleSystemRenderer>();
            var shader = Shader.Find("Universal Render Pipeline/Particles/Unlit") ?? Shader.Find("Particles/Standard Unlit");
            if (shader != null)
            {
                var pMat = new Material(shader);
                pMat.color = new Color(0.8f, 0.86f, 0.94f, 0.28f);
                AssetDatabase.CreateAsset(pMat, "Assets/Materials/DustParticleMat.mat");
                psRend.sharedMaterial = pMat;
            }
        }

        private static void BuildMineEntrance(GameObject parent, Material rockMat, Material steelMat, Material hazardMat, Material floorMat, Material bulbMat)
        {
            var portal = CreateChild(parent, "MineEntrancePortal");
            CreatePrimitive(portal, PrimitiveType.Cube, "PortalDeck", new Vector3(0, -0.18f, -6f), new Vector3(18f, 0.36f, 14f), Quaternion.identity, floorMat);
            CreatePrimitive(portal, PrimitiveType.Cube, "PortalLeftHeadwall", new Vector3(-5.8f, 3.2f, -1.2f), new Vector3(2.4f, 6.6f, 2.2f), Quaternion.identity, rockMat);
            CreatePrimitive(portal, PrimitiveType.Cube, "PortalRightHeadwall", new Vector3(5.8f, 3.2f, -1.2f), new Vector3(2.4f, 6.6f, 2.2f), Quaternion.identity, rockMat);
            CreatePrimitive(portal, PrimitiveType.Cube, "PortalLintelBeam", new Vector3(0, 6.1f, -1.2f), new Vector3(14.2f, 1.3f, 2.2f), Quaternion.identity, hazardMat);
            CreatePrimitive(portal, PrimitiveType.Cube, "RfidPortalGateLeft", new Vector3(-3.8f, 1.8f, 1.4f), new Vector3(0.32f, 3.6f, 0.42f), Quaternion.identity, steelMat);
            CreatePrimitive(portal, PrimitiveType.Cube, "RfidPortalGateRight", new Vector3(3.8f, 1.8f, 1.4f), new Vector3(0.32f, 3.6f, 0.42f), Quaternion.identity, steelMat);
            for (float lx = -2.4f; lx <= 2.4f; lx += 2.4f)
            {
                CreatePrimitive(portal, PrimitiveType.Cube, $"PortalSpot_{lx:F0}", new Vector3(lx, 5.2f, -0.18f), new Vector3(0.55f, 0.24f, 0.22f), Quaternion.identity, bulbMat, false, false);
            }
        }

        private static void BuildPerimeterFloodlights(GameObject parent, Material steelMat, Material bulbMat)
        {
            var towers = CreateChild(parent, "PerimeterFloodlightTowers");
            Vector2[] coords =
            {
                new Vector2(-68f, -14f),
                new Vector2(68f, -14f),
                new Vector2(-72f, 118f),
                new Vector2(72f, 118f),
            };
            Mesh coneMesh = MineGeologyAndAssets.GetOrCreateConeRoofMesh();
            for (int i = 0; i < coords.Length; i++)
            {
                Vector3 pos = BenchPt(coords[i].x, coords[i].y);
                var mast = CreateChild(towers, $"FloodTower_{i + 1}");
                mast.transform.position = pos;
                CreatePrimitive(mast, PrimitiveType.Cube, "ConcreteBase", new Vector3(0, 0.35f, 0), new Vector3(1.8f, 0.7f, 1.8f), Quaternion.identity, steelMat);
                CreatePrimitive(mast, PrimitiveType.Cylinder, "SteelMast", new Vector3(0, 8.5f, 0), new Vector3(0.32f, 8.2f, 0.32f), Quaternion.identity, steelMat);
                CreatePrimitive(mast, PrimitiveType.Cube, "CrossBar", new Vector3(0, 16.8f, 0), new Vector3(3.2f, 0.28f, 0.32f), Quaternion.identity, steelMat, true, false);
                CreatePrimitive(mast, PrimitiveType.Cube, "LampArray", new Vector3(0, 16.55f, 0.22f), new Vector3(2.8f, 0.52f, 0.22f), Quaternion.Euler(18f, 0, 0), bulbMat, true, false);
                MineGeologyAndAssets.CreateMeshPart(mast, coneMesh, "MastCap", new Vector3(0, 17.0f, 0), new Vector3(0.9f, 0.45f, 0.9f), Quaternion.identity, steelMat, true, false);
            }
        }

        private static void BuildProcessingPlantAndSilos(GameObject parent, Material cladMat, Material blueMat, Material steelMat, Material beltMat, Material coalMat)
        {
            var sitePos = BenchPt(-46f, 82f);
            var plant = CreateChild(parent, "WasheryCrusherPlant");
            plant.transform.position = sitePos;

            CreatePrimitive(plant, PrimitiveType.Cube, "ConcretePad", new Vector3(0, 0.25f, 0), new Vector3(24f, 0.5f, 20f), Quaternion.identity, steelMat, true);
            CreatePrimitive(plant, PrimitiveType.Cube, "MainCrusherBuilding", new Vector3(0, 5.5f, 0), new Vector3(11.5f, 10.8f, 9.4f), Quaternion.identity, blueMat, true);
            CreatePrimitive(plant, PrimitiveType.Cube, "ScreeningTowerTop", new Vector3(0, 12.6f, 0), new Vector3(6.8f, 4.4f, 6.8f), Quaternion.identity, cladMat, true);
            CreatePrimitive(plant, PrimitiveType.Cylinder, "WasheryCyclone_1", new Vector3(-2.1f, 15.6f, 1.8f), new Vector3(1.5f, 1.3f, 1.5f), Quaternion.identity, blueMat, true);
            CreatePrimitive(plant, PrimitiveType.Cylinder, "WasheryCyclone_2", new Vector3(2.1f, 15.6f, 1.8f), new Vector3(1.5f, 1.3f, 1.5f), Quaternion.identity, blueMat, true);
            CreatePrimitive(plant, PrimitiveType.Cube, "SiloSkybridgeTruss", new Vector3(0, 13.8f, -3.2f), new Vector3(16.2f, 1.35f, 1.6f), Quaternion.identity, steelMat, true, false);

            // Twin Giant Industrial Coal Silos with Conical Steel Hopper Roofs (no smooth spheres)
            Mesh coneMesh = MineGeologyAndAssets.GetOrCreateConeRoofMesh();
            Mesh rockMesh = MineGeologyAndAssets.GetOrCreateFacetedRockMesh();
            foreach (float sx in new[] { -7.8f, 7.8f })
            {
                CreatePrimitive(plant, PrimitiveType.Cylinder, $"CoalSilo_{sx:F0}", new Vector3(sx, 6.5f, -5.8f), new Vector3(5.8f, 6.5f, 5.8f), Quaternion.identity, cladMat, true);
                MineGeologyAndAssets.CreateMeshPart(plant, coneMesh, $"SiloConeRoof_{sx:F0}", new Vector3(sx, 12.95f, -5.8f), new Vector3(6.4f, 3.6f, 6.4f), Quaternion.identity, blueMat, true);
            }

            // Jagged Faceted Conical Coal Stockpiles nearby
            MineGeologyAndAssets.CreateMeshPart(plant, rockMesh, "Stockpile_ROM", new Vector3(8.8f, 1.8f, 7.6f), new Vector3(9.4f, 4.6f, 9.2f), Quaternion.Euler(0, 25f, 0), coalMat, true);
            MineGeologyAndAssets.CreateMeshPart(plant, rockMesh, "Stockpile_Clean", new Vector3(-8.4f, 1.5f, 7.2f), new Vector3(7.8f, 3.8f, 7.8f), Quaternion.Euler(0, -40f, 0), coalMat, true);

            // Long Inclined Overland Conveyor rising out of West Pit Drift (-12, 0, 52) up to Washery (-46, rimY, 82)
            Vector3 overlandStart = BenchPt(-16f, 52f) + Vector3.up * 1.4f;
            Vector3 overlandEnd = sitePos + new Vector3(4.5f, 9.5f, -2f);
            BuildConveyorBelt(parent, overlandStart, overlandEnd, steelMat, beltMat, coalMat, "OverlandPitConveyor");
            MineGeologyAndAssets.AddDistanceLOD(plant, 0.02f);
        }

        private static void BuildDewateringSumpAndSubstation(GameObject parent, Material waterMat, Material steelMat, Material darkMat, Material hazardMat, Material glowMat)
        {
            Vector3 sumpPos = BenchPt(30f, 34f);
            var sump = CreateChild(parent, "DewateringSumpAndSubstation");
            sump.transform.position = sumpPos;

            var pond = CreatePrimitive(sump, PrimitiveType.Cylinder, "SumpWaterBasin", new Vector3(0, 0.3f, 0), new Vector3(13f, 0.45f, 13f), Quaternion.identity, waterMat, true, false);
            pond.GetComponent<Renderer>().shadowCastingMode = ShadowCastingMode.Off;
            CreatePrimitive(sump, PrimitiveType.Cube, "DewateringPumpSkid", new Vector3(7.8f, 1.0f, 0), new Vector3(3.4f, 1.8f, 2.4f), Quaternion.identity, darkMat, true);

            // Surface High-Voltage Substation Yard
            Vector3 subPos = BenchPt(38f, 74f);
            var subYard = CreateChild(parent, "SurfaceHVSubstation");
            subYard.transform.position = subPos;
            CreatePrimitive(subYard, PrimitiveType.Cube, "SubstationSlab", new Vector3(0, 0.2f, 0), new Vector3(18f, 0.4f, 12f), Quaternion.identity, steelMat, true);
            for (int i = -1; i <= 1; i++)
            {
                CreatePrimitive(subYard, PrimitiveType.Cube, $"HVTransformer_{i + 2}", new Vector3(i * 3.8f, 1.5f, 1.8f), new Vector3(2.0f, 2.6f, 2.2f), Quaternion.identity, darkMat, true);
                CreatePrimitive(subYard, PrimitiveType.Cylinder, $"CoolerBushing_{i + 2}", new Vector3(i * 3.8f, 3.05f, 1.8f), new Vector3(0.32f, 0.55f, 0.32f), Quaternion.identity, hazardMat, true, false);
                CreatePrimitive(subYard, PrimitiveType.Cylinder, $"InsulatorStack_{i + 2}", new Vector3(i * 3.8f + 0.55f, 3.15f, 1.8f), new Vector3(0.22f, 0.65f, 0.22f), Quaternion.identity, steelMat, true, false);
            }
            // Twin Horizontal Diesel Fuel Storage Tanks with Containment Cradles
            for (int t = 0; t < 2; t++)
            {
                float tx = 6.2f;
                float tz = -2.2f + t * 2.8f;
                CreatePrimitive(subYard, PrimitiveType.Cylinder, $"DieselTank_{t + 1}", new Vector3(tx, 1.55f, tz), new Vector3(1.85f, 2.4f, 1.85f), Quaternion.Euler(0, 0, 90f), hazardMat, true);
                CreatePrimitive(subYard, PrimitiveType.Cube, $"TankCradleA_{t + 1}", new Vector3(tx - 1.2f, 0.65f, tz), new Vector3(0.28f, 0.9f, 1.5f), Quaternion.identity, darkMat, true, false);
                CreatePrimitive(subYard, PrimitiveType.Cube, $"TankCradleB_{t + 1}", new Vector3(tx + 1.2f, 0.65f, tz), new Vector3(0.28f, 0.9f, 1.5f), Quaternion.identity, darkMat, true, false);
            }
            CreatePrimitive(subYard, PrimitiveType.Cube, "OpsControlCabin", new Vector3(-3.8f, 2.0f, -2.5f), new Vector3(6.2f, 3.6f, 4.0f), Quaternion.identity, steelMat, true);
            CreatePrimitive(subYard, PrimitiveType.Cube, "CabinStatusStrip", new Vector3(-3.8f, 3.85f, -2.5f), new Vector3(6.4f, 0.25f, 4.2f), Quaternion.identity, glowMat, true, false);
        }

        private static void BuildIlluminatedPipelineNetwork(GameObject parent, Material cyanMat, Material amberMat, Material greenMat)
        {
            var pipes = CreateChild(parent, "SubterraneanPipelineNetwork");
            void Pipe(string name, Vector3 a, Vector3 b, Material mat)
            {
                Vector3 dir = b - a;
                float len = dir.magnitude;
                if (len < 0.1f) return;
                Quaternion rot = Quaternion.LookRotation(dir.normalized) * Quaternion.Euler(90f, 0, 0);
                CreatePrimitive(pipes, PrimitiveType.Cylinder, name, (a + b) * 0.5f, new Vector3(0.28f, len * 0.5f, 0.28f), rot, mat, false, false);
            }

            // Continuous glowing ventilation/water/gas utility lines throughout tunnels & up vertical shaft
            Pipe("FreshAirLine_Main", new Vector3(-4.2f, 4.4f, 0f), new Vector3(-4.2f, 4.4f, 114f), greenMat);
            Pipe("MethaneLine_East", new Vector3(4.2f, 4.4f, 56f), new Vector3(54f, 4.4f, 56f), amberMat);
            Pipe("WaterPipe_West", new Vector3(-4.2f, 4.2f, 52f), new Vector3(-52f, 4.2f, 52f), cyanMat);
            Pipe("ShaftRiser_Air", new Vector3(45f, 4.4f, 88f), new Vector3(45f, 13f, 88f), greenMat);
            Pipe("ShaftRiser_Water", new Vector3(47f, 4.4f, 88f), new Vector3(47f, 13f, 88f), cyanMat);
        }

        private static void BuildTelemetryMeshArcs(GameObject parent, List<Vector3> pts, Material cyanMat)
        {
            var arcs = CreateChild(parent, "TelemetryFiberNetwork");
            int[][] pairs =
            {
                new[] { 0, 1 }, new[] { 1, 7 }, new[] { 7, 5 }, new[] { 5, 6 },
                new[] { 0, 4 }, new[] { 4, 2 }, new[] { 2, 3 }, new[] { 2, 8 },
                new[] { 8, 9 }, new[] { 9, 10 }, new[] { 10, 11 }, new[] { 9, 12 },
            };
            foreach (var pr in pairs)
            {
                if (pr[0] >= pts.Count || pr[1] >= pts.Count) continue;
                Vector3 a = pts[pr[0]] + Vector3.up * 0.4f;
                Vector3 b = pts[pr[1]] + Vector3.up * 0.4f;
                Vector3 dir = b - a;
                float len = dir.magnitude;
                if (len < 0.2f) continue;
                var link = CreatePrimitive(arcs, PrimitiveType.Cylinder, $"TelemetryLink_{pr[0]}_{pr[1]}", (a + b) * 0.5f, new Vector3(0.09f, len * 0.5f, 0.09f), Quaternion.LookRotation(dir.normalized) * Quaternion.Euler(90f, 0, 0), cyanMat, false, false);
                link.GetComponent<Renderer>().shadowCastingMode = ShadowCastingMode.Off;
            }
        }

        private static void BuildVaultedTunnel(GameObject parent, string name, Vector3 start, Vector3 end, float width, float height, Material rockMat, Material floorMat, Material steelMat, Material ductMat)
        {
            var tunnel = CreateChild(parent, name);
            Vector3 dir = (end - start);
            float length = dir.magnitude;
            Quaternion rot = Quaternion.LookRotation(dir.normalized, Vector3.up);
            Vector3 mid = (start + end) * 0.5f;

            CreatePrimitive(tunnel, PrimitiveType.Cube, "Floor", new Vector3(mid.x, -0.15f, mid.z), new Vector3(width, 0.3f, length), rot, floorMat);

            var archGo = new GameObject("VaultedRockShell");
            archGo.transform.SetParent(tunnel.transform);
            archGo.transform.position = start;
            archGo.transform.rotation = rot;
            Mesh archMesh = GenerateArchedTunnelMesh(width, height, length, 14, Mathf.Max(8, Mathf.RoundToInt(length / 2.2f)));
            string safeName = name.Replace(" ", "_");
            archMesh = MineGeologyAndAssets.SaveMeshAsset(archMesh, $"Assets/Models/Tunnel_{safeName}.asset");

            var mf = archGo.AddComponent<MeshFilter>();
            mf.sharedMesh = archMesh;
            var mr = archGo.AddComponent<MeshRenderer>();
            mr.sharedMaterial = rockMat;
            var mc = archGo.AddComponent<MeshCollider>();
            mc.sharedMesh = archMesh;

            // Steel I-beam arch pillars & explosion-proof work lights every 7m
            int steps = Mathf.Max(2, Mathf.FloorToInt(length / 7f));
            for (int i = 0; i <= steps; i++)
            {
                float d = (length / steps) * i;
                Vector3 pos = start + dir.normalized * d;
                CreatePrimitive(tunnel, PrimitiveType.Cube, $"RibLeft_{i}", pos + rot * new Vector3(-width * 0.45f, height * 0.42f, 0), new Vector3(0.32f, height * 0.84f, 0.36f), rot, steelMat);
                CreatePrimitive(tunnel, PrimitiveType.Cube, $"RibRight_{i}", pos + rot * new Vector3(width * 0.45f, height * 0.42f, 0), new Vector3(0.32f, height * 0.84f, 0.36f), rot, steelMat);
                CreatePrimitive(tunnel, PrimitiveType.Cube, $"RibTop_{i}", pos + rot * new Vector3(0, height * 0.86f, 0), new Vector3(width * 0.92f, 0.34f, 0.36f), rot, steelMat);

                if (i % 2 == 1)
                {
                    var lamp = new GameObject($"IndustrialLamp_{i}");
                    lamp.transform.SetParent(tunnel.transform);
                    lamp.transform.position = pos + Vector3.up * (height - 0.65f);
                    var light = lamp.AddComponent<Light>();
                    light.type = LightType.Point;
                    light.range = 19f;
                    light.intensity = 2.6f;
                    light.color = new Color(1.0f, 0.84f, 0.62f);
                    light.shadows = LightShadows.None;
                }
            }

            // Large Overhead Corrugated Exhaust Air Duct
            CreatePrimitive(tunnel, PrimitiveType.Cylinder, "VentilationDuct", mid + rot * new Vector3(width * 0.28f, height - 1.0f, 0), new Vector3(1.1f, length * 0.48f, 1.1f), rot * Quaternion.Euler(90f, 0, 0), ductMat);
        }

        private static Mesh GenerateArchedTunnelMesh(float width, float height, float length, int arcSegments, int lengthSegments)
        {
            var mesh = new Mesh { name = "VaultedCoalTunnelMesh" };
            var verts = new List<Vector3>();
            var uvs = new List<Vector2>();
            var tris = new List<int>();

            float halfW = width * 0.5f;
            float wallH = height * 0.46f;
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
                    float noise = (Mathf.PerlinNoise(z * 0.28f + aIdx, aIdx * 0.65f) - 0.5f) * 0.38f;
                    verts.Add(new Vector3(x + noise * 0.55f, y + noise * 0.42f, z));
                    uvs.Add(new Vector2(t * 3f, z * 0.2f));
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

        private static void BuildContinuousMiner(GameObject parent, Vector3 pos, Quaternion rot, Material bodyMat, Material darkMat, Material hazardMat, Material chromeMat, string objName = "ContinuousMiningMachine")
        {
            var miner = new GameObject(objName);
            miner.transform.SetParent(parent.transform);
            miner.transform.position = pos;
            miner.transform.rotation = rot;

            CreatePrimitive(miner, PrimitiveType.Cube, "Chassis", new Vector3(0, 1.05f, 0), new Vector3(2.8f, 1.2f, 5.4f), Quaternion.identity, bodyMat, true);
            CreatePrimitive(miner, PrimitiveType.Cube, "LeftTrack", new Vector3(-1.55f, 0.52f, 0), new Vector3(0.68f, 1.0f, 4.9f), Quaternion.identity, darkMat, true);
            CreatePrimitive(miner, PrimitiveType.Cube, "RightTrack", new Vector3(1.55f, 0.52f, 0), new Vector3(0.68f, 1.0f, 4.9f), Quaternion.identity, darkMat, true);
            CreatePrimitive(miner, PrimitiveType.Cube, "CutterBoom", new Vector3(0, 1.68f, 3.0f), new Vector3(2.0f, 0.68f, 2.5f), Quaternion.Euler(-12f, 0, 0), hazardMat, true);
            CreatePrimitive(miner, PrimitiveType.Cylinder, "CutterDrum", new Vector3(0, 2.05f, 4.35f), new Vector3(1.38f, 1.85f, 1.38f), Quaternion.Euler(0, 0, 90f), darkMat, true);
            CreatePrimitive(miner, PrimitiveType.Cylinder, "HydraulicCylinderL", new Vector3(-0.75f, 1.35f, 2.4f), new Vector3(0.14f, 1.05f, 0.14f), Quaternion.Euler(52f, 0, 0), chromeMat, true, false);
            CreatePrimitive(miner, PrimitiveType.Cylinder, "HydraulicCylinderR", new Vector3(0.75f, 1.35f, 2.4f), new Vector3(0.14f, 1.05f, 0.14f), Quaternion.Euler(52f, 0, 0), chromeMat, true, false);
            CreatePrimitive(miner, PrimitiveType.Cube, "RearConveyorTail", new Vector3(0, 1.35f, -3.9f), new Vector3(1.1f, 0.35f, 3.2f), Quaternion.Euler(10f, 0, 0), darkMat, true);
            MineGeologyAndAssets.AddDistanceLOD(miner, 0.03f);
        }

        private static void BuildConveyorBelt(GameObject parent, Vector3 start, Vector3 end, Material steelMat, Material beltMat, Material coalMat, string objName = "CoalConveyorBelt")
        {
            var conv = new GameObject(objName);
            conv.transform.SetParent(parent.transform);
            Vector3 mid = (start + end) * 0.5f;
            float len = Vector3.Distance(start, end);
            Quaternion rot = Quaternion.LookRotation((end - start).normalized);

            var belt = CreatePrimitive(conv, PrimitiveType.Cube, "MovingBelt", mid + Vector3.up * 0.92f, new Vector3(1.45f, 0.14f, len), rot, beltMat);
            var anim = belt.AddComponent<ConveyorBeltAnimator>();
            anim.startPoint = start;
            anim.endPoint = end;
            CreatePrimitive(conv, PrimitiveType.Cube, "Frame", mid + Vector3.up * 0.74f, new Vector3(1.65f, 0.22f, len), rot, steelMat);

            Mesh coalChunkMesh = MineGeologyAndAssets.GetOrCreateFacetedRockMesh();
            var chunks = new List<Transform>();
            for (float z = 0; z <= len; z += 4.2f)
            {
                Vector3 p = start + (end - start).normalized * z;
                CreatePrimitive(conv, PrimitiveType.Cube, $"LegL_{z:F0}", p + rot * new Vector3(-0.74f, 0.38f, 0), new Vector3(0.12f, 0.8f, 0.12f), rot, steelMat, false, false);
                CreatePrimitive(conv, PrimitiveType.Cube, $"LegR_{z:F0}", p + rot * new Vector3(0.74f, 0.38f, 0), new Vector3(0.12f, 0.8f, 0.12f), rot, steelMat, false, false);
                var coal = MineGeologyAndAssets.CreateMeshPart(conv, coalChunkMesh, $"CoalPile_{z:F0}", p + Vector3.up * 1.1f, new Vector3(0.84f, 0.38f, 0.92f), rot * Quaternion.Euler(0, (z * 37f) % 360f, 0), coalMat, false, false);
                chunks.Add(coal.transform);
            }
            anim.coalChunks = chunks.ToArray();
        }

        private static void BuildRailwayTracks(GameObject parent, Vector3 start, Vector3 end, Material steelMat, Material sleeperMat, Material coalMat)
        {
            var railRoot = CreateChild(parent, "MineRailwayTracks");
            Vector3 dir = (end - start).normalized;
            float len = Vector3.Distance(start, end);
            Quaternion rot = Quaternion.LookRotation(dir);
            Vector3 mid = (start + end) * 0.5f;
            CreatePrimitive(railRoot, PrimitiveType.Cube, "LeftRail", mid + rot * new Vector3(-0.72f, 0.06f, 0), new Vector3(0.12f, 0.1f, len), rot, steelMat, false, false);
            CreatePrimitive(railRoot, PrimitiveType.Cube, "RightRail", mid + rot * new Vector3(0.72f, 0.06f, 0), new Vector3(0.12f, 0.1f, len), rot, steelMat, false, false);
            for (float d = 0; d <= len; d += 2.2f)
            {
                Vector3 p = start + dir * d;
                CreatePrimitive(railRoot, PrimitiveType.Cube, $"Sleeper_{d:F0}", p, new Vector3(1.9f, 0.07f, 0.22f), rot, sleeperMat, false, false);
            }

            // Coupled Coal Rail Carts positioned near Portal Exit & Mid-Drift
            Mesh oreMesh = MineGeologyAndAssets.GetOrCreateFacetedRockMesh();
            foreach (float cz in new[] { 6f, 9.8f, 68f })
            {
                var cart = CreateChild(railRoot, $"OreCart_{cz:F0}");
                cart.transform.position = new Vector3(start.x, 0.12f, cz);
                CreatePrimitive(cart, PrimitiveType.Cube, "Tub", new Vector3(0, 0.65f, 0), new Vector3(1.65f, 0.95f, 2.6f), Quaternion.identity, steelMat, true);
                MineGeologyAndAssets.CreateMeshPart(cart, oreMesh, "OreLoad", new Vector3(0, 1.18f, 0), new Vector3(1.45f, 0.52f, 2.25f), Quaternion.Euler(0, cz * 17f, 0), coalMat, true, false);
            }
        }

        private static void BuildUndergroundControlRoom(GameObject parent, Vector3 pos, Material steelMat, Material darkMat, Material screenMat)
        {
            var room = CreateChild(parent, "UndergroundControlRoom");
            room.transform.position = pos;
            CreatePrimitive(room, PrimitiveType.Cube, "CabinBase", new Vector3(0, 1.65f, 0), new Vector3(3.0f, 3.3f, 5.2f), Quaternion.identity, steelMat, true);
            CreatePrimitive(room, PrimitiveType.Cube, "MonitorWall", new Vector3(-1.54f, 1.85f, 0), new Vector3(0.1f, 1.45f, 3.6f), Quaternion.identity, screenMat, true, false);
            CreatePrimitive(room, PrimitiveType.Cube, "DeskConsole", new Vector3(-0.85f, 0.9f, 0), new Vector3(1.0f, 0.95f, 3.4f), Quaternion.identity, darkMat, true);
        }

        private static void BuildEmergencyExit(GameObject parent, Vector3 pos, Quaternion rot, Material steelMat, Material greenMat)
        {
            var exit = CreateChild(parent, "EmergencyExitPortal");
            exit.transform.position = pos;
            exit.transform.rotation = rot;
            CreatePrimitive(exit, PrimitiveType.Cube, "DoorFrame", new Vector3(0, 1.55f, 0), new Vector3(2.2f, 3.1f, 0.35f), Quaternion.identity, steelMat, true);
            CreatePrimitive(exit, PrimitiveType.Cube, "ExitSign", new Vector3(0, 3.4f, 0.1f), new Vector3(1.6f, 0.48f, 0.12f), Quaternion.identity, greenMat, true, false);
        }

        private static void BuildRfidCheckpoint(GameObject parent, string name, Vector3 pos, Material steelMat)
            => BuildRfidCheckpoint(parent, name, pos, Quaternion.identity, steelMat);

        private static void BuildRfidCheckpoint(GameObject parent, string name, Vector3 pos, Quaternion rot, Material steelMat)
        {
            var gate = CreateChild(parent, name);
            gate.transform.position = pos;
            gate.transform.rotation = rot;
            var rfidMat = CreateEmissiveMaterial($"{name}_LedMat", new Color(0.15f, 0.85f, 1f), new Color(0.15f, 0.9f, 1f) * 1.4f);
            CreatePrimitive(gate, PrimitiveType.Cube, "ArchLeft", new Vector3(-2.4f, 1.6f, 0), new Vector3(0.24f, 3.2f, 0.24f), Quaternion.identity, steelMat, true);
            CreatePrimitive(gate, PrimitiveType.Cube, "ArchRight", new Vector3(2.4f, 1.6f, 0), new Vector3(0.24f, 3.2f, 0.24f), Quaternion.identity, steelMat, true);
            CreatePrimitive(gate, PrimitiveType.Cube, "RfidScannerBar", new Vector3(0, 3.25f, 0), new Vector3(5.2f, 0.28f, 0.32f), Quaternion.identity, rfidMat, true, false);
        }

        private static void BuildElectricalControlPanel(GameObject parent, Vector3 pos, Quaternion rot, Material steelMat, Material hazardMat, Material darkMat)
        {
            var panel = new GameObject("ElectricalControlPanel");
            panel.transform.SetParent(parent.transform);
            panel.transform.position = pos;
            panel.transform.rotation = rot;
            CreatePrimitive(panel, PrimitiveType.Cube, "Cabinet", new Vector3(0, 1.25f, 0), new Vector3(2.2f, 2.5f, 0.8f), Quaternion.identity, steelMat, true);
            CreatePrimitive(panel, PrimitiveType.Cube, "HazardBase", new Vector3(0, 0.15f, 0), new Vector3(2.28f, 0.28f, 0.86f), Quaternion.identity, hazardMat, true);
            CreatePrimitive(panel, PrimitiveType.Cube, "BreakerFace", new Vector3(0, 1.55f, 0.42f), new Vector3(1.7f, 1.1f, 0.06f), Quaternion.identity, darkMat, true, false);
        }

        private static void CreateZone(GameObject parent, string zoneId, string zoneName, Vector3 pos, Vector3 fanPos, Quaternion fanRot, Material ductMat, Material steelMat)
        {
            var zoneGo = new GameObject(zoneId);
            zoneGo.transform.SetParent(parent.transform);
            zoneGo.transform.position = pos;
            var col = zoneGo.AddComponent<BoxCollider>();
            col.size = new Vector3(10f, 4.5f, 10f);
            col.isTrigger = true;

            var ctrl = zoneGo.AddComponent<ZoneController>();
            ctrl.zoneId = zoneId;
            ctrl.zoneName = zoneName;

            var fanHousing = new GameObject($"VentilationFan_{zoneId}");
            fanHousing.transform.SetParent(zoneGo.transform);
            fanHousing.transform.position = fanPos;
            fanHousing.transform.rotation = fanRot;
            CreatePrimitive(fanHousing, PrimitiveType.Cylinder, "Shroud", Vector3.zero, new Vector3(1.95f, 0.72f, 1.95f), Quaternion.Euler(90f, 0, 0), ductMat, true);

            var hub = new GameObject("FanHub");
            hub.transform.SetParent(fanHousing.transform);
            hub.transform.localPosition = Vector3.zero;
            hub.transform.localRotation = Quaternion.identity;
            for (int b = 0; b < 6; b++)
            {
                CreatePrimitive(hub, PrimitiveType.Cube, $"Blade_{b}", Vector3.zero, new Vector3(1.55f, 0.18f, 0.06f), Quaternion.Euler(0, 0, b * 30f), steelMat, true, false);
            }

            var beacon = CreatePrimitive(zoneGo, PrimitiveType.Sphere, "ZoneStatusBeacon", fanPos + Vector3.down * 1.35f, new Vector3(0.42f, 0.42f, 0.42f), Quaternion.identity, CreateEmissiveMaterial($"{zoneId}_BeaconMat", Color.cyan, Color.cyan), false, false);
            var hLightGo = new GameObject("ZoneHazardLight");
            hLightGo.transform.SetParent(zoneGo.transform);
            hLightGo.transform.position = pos + Vector3.up * 1.5f;
            var hLight = hLightGo.AddComponent<Light>();
            hLight.type = LightType.Point;
            hLight.range = 20f;
            hLight.intensity = 1.6f;
            hLight.color = Color.cyan;
            hLight.shadows = LightShadows.None;

            ctrl.fanBlades = new[] { hub.transform };
            ctrl.hazardLights = new[] { hLight };
            ctrl.zoneBeaconRenderer = beacon.GetComponent<Renderer>();
        }

        private static void CreateSensorNode(GameObject parent, string id, string name, string category, string zoneId, string unit, Vector3 pos, Material bodyMat, Material bracketMat, Material tetherMat)
        {
            var go = new GameObject(id);
            go.transform.SetParent(parent.transform);
            go.transform.position = pos;

            var col = go.AddComponent<BoxCollider>();
            col.size = new Vector3(1.4f, 2.2f, 1.4f);

            var ctrl = go.AddComponent<SensorNodeController>();
            ctrl.sensorId = id;
            ctrl.sensorName = name;
            ctrl.category = category;
            ctrl.zoneId = zoneId;
            ctrl.unit = unit;

            // Detailed Industrial Sensor Pylon + NEMA Electronics Cabinet + Brass Gas Head + Beacon
            CreatePrimitive(go, PrimitiveType.Cylinder, "SensorMast", new Vector3(0, -0.55f, 0), new Vector3(0.18f, 1.15f, 0.18f), Quaternion.identity, bracketMat, true, false);
            CreatePrimitive(go, PrimitiveType.Cube, "TransmitterEnclosure", new Vector3(0, 0.12f, 0), new Vector3(0.58f, 0.65f, 0.36f), Quaternion.identity, bodyMat, true);
            CreatePrimitive(go, PrimitiveType.Cylinder, "SinteredGasCap", new Vector3(0, -0.32f, 0), new Vector3(0.24f, 0.18f, 0.24f), Quaternion.identity, bracketMat, true, false);
            var beacon = CreatePrimitive(go, PrimitiveType.Sphere, "StatusLED", new Vector3(0, 0.65f, 0), new Vector3(0.42f, 0.42f, 0.42f), Quaternion.identity, CreateEmissiveMaterial($"{id}_Mat", Color.green, Color.green), true, false);
            var ring = CreatePrimitive(go, PrimitiveType.Cylinder, "HighlightRing", new Vector3(0, -1.6f, 0), new Vector3(1.4f, 0.04f, 1.4f), Quaternion.identity, CreateEmissiveMaterial($"{id}_RingMat", Color.cyan, Color.cyan), true, false);
            ring.SetActive(false);

            var warnCone = CreatePrimitive(go, PrimitiveType.Cube, "WarningMarker", new Vector3(0, 1.25f, 0), new Vector3(0.36f, 0.36f, 0.36f), Quaternion.Euler(45f, 45f, 0), CreateEmissiveMaterial($"{id}_WarnMat", Color.red, Color.red), true, false);
            warnCone.SetActive(false);

            // Callout Stem + Billboard Floating Badge (visible clearly from overview & zoom)
            CreatePrimitive(go, PrimitiveType.Cylinder, "CalloutTether", new Vector3(0, 1.75f, 0), new Vector3(0.05f, 1.0f, 0.05f), Quaternion.identity, tetherMat, true, false);

            var lblGo = new GameObject("FloatingLabel");
            lblGo.transform.SetParent(go.transform);
            lblGo.transform.localPosition = new Vector3(0, 2.95f, 0);
            var tm = lblGo.AddComponent<TextMesh>();
            tm.text = $"{id} [{category}]\n0.0 {unit} (NORMAL)";
            tm.characterSize = 0.18f;
            tm.fontSize = 38;
            tm.anchor = TextAnchor.MiddleCenter;
            tm.alignment = TextAlignment.Center;
            tm.color = new Color(0.2f, 0.95f, 0.55f);

            var backdropMat = CreateSolidMaterial($"{id}_BadgeBgMat", new Color(0.05f, 0.08f, 0.13f), 0.1f, 0.2f);
            CreatePrimitive(lblGo, PrimitiveType.Cube, "BadgePlate", new Vector3(0, 0, 0.08f), new Vector3(3.8f, 1.25f, 0.05f), Quaternion.identity, backdropMat, true, false);

            var lGo = new GameObject("SensorLight");
            lGo.transform.SetParent(go.transform);
            lGo.transform.localPosition = new Vector3(0, 0.6f, 0);
            var pt = lGo.AddComponent<Light>();
            pt.type = LightType.Point;
            pt.range = 8.5f;
            pt.intensity = 1.6f;
            pt.shadows = LightShadows.None;

            ctrl.beaconRenderer = beacon.GetComponent<Renderer>();
            ctrl.statusLight = pt;
            ctrl.highlightRing = ring;
            ctrl.floatingLabel = tm;
            ctrl.warningMarker = warnCone;
            MineGeologyAndAssets.AddDistanceLOD(go, 0.02f);
        }

        private static void CreateWorkerAvatar(GameObject parent, string id, string name, string role, string zoneId, Vector3 pos, bool inside, Material vestMat, Material helmetMat, Material darkMat, Material chromeMat, bool enableSpotlight)
        {
            var go = new GameObject(id);
            go.transform.SetParent(parent.transform);
            go.transform.position = pos;
            var cap = go.AddComponent<CapsuleCollider>();
            cap.center = new Vector3(0, 1.05f, 0);
            cap.height = 2.1f;
            cap.radius = 0.42f;

            var ctrl = go.AddComponent<WorkerAvatarController>();
            ctrl.workerId = id;
            ctrl.workerName = name;
            ctrl.designation = role;
            ctrl.assignedZoneId = zoneId;
            ctrl.currentZoneId = inside ? zoneId : "";
            ctrl.isInsideMine = inside;

            ctrl.leftLeg = CreatePrimitive(go, PrimitiveType.Capsule, "LeftLeg", new Vector3(-0.17f, 0.48f, 0), new Vector3(0.22f, 0.48f, 0.22f), Quaternion.identity, darkMat, true).transform;
            ctrl.rightLeg = CreatePrimitive(go, PrimitiveType.Capsule, "RightLeg", new Vector3(0.17f, 0.48f, 0), new Vector3(0.22f, 0.48f, 0.22f), Quaternion.identity, darkMat, true).transform;
            CreatePrimitive(go, PrimitiveType.Cube, "TorsoVest", new Vector3(0, 1.24f, 0), new Vector3(0.56f, 0.68f, 0.34f), Quaternion.identity, vestMat, true);
            CreatePrimitive(go, PrimitiveType.Cube, "ReflectiveBand", new Vector3(0, 1.22f, 0), new Vector3(0.58f, 0.12f, 0.36f), Quaternion.identity, chromeMat, true, false);
            CreatePrimitive(go, PrimitiveType.Cube, "OxygenRescuerPack", new Vector3(-0.28f, 0.92f, -0.15f), new Vector3(0.18f, 0.32f, 0.2f), Quaternion.identity, chromeMat, true, false);
            ctrl.leftArm = CreatePrimitive(go, PrimitiveType.Capsule, "LeftArm", new Vector3(-0.38f, 1.2f, 0), new Vector3(0.16f, 0.4f, 0.16f), Quaternion.identity, vestMat, true).transform;
            ctrl.rightArm = CreatePrimitive(go, PrimitiveType.Capsule, "RightArm", new Vector3(0.38f, 1.2f, 0), new Vector3(0.16f, 0.4f, 0.16f), Quaternion.identity, vestMat, true).transform;
            CreatePrimitive(go, PrimitiveType.Sphere, "Head", new Vector3(0, 1.78f, 0), new Vector3(0.34f, 0.36f, 0.34f), Quaternion.identity, darkMat, true);
            CreatePrimitive(go, PrimitiveType.Sphere, "SafetyHelmet", new Vector3(0, 1.9f, 0), new Vector3(0.42f, 0.26f, 0.44f), Quaternion.identity, helmetMat, true);

            if (enableSpotlight)
            {
                var lampGo = new GameObject("HelmetLamp");
                lampGo.transform.SetParent(go.transform);
                lampGo.transform.localPosition = new Vector3(0, 1.92f, 0.25f);
                var spot = lampGo.AddComponent<Light>();
                spot.type = LightType.Spot;
                spot.range = 12f;
                spot.spotAngle = 48f;
                spot.intensity = 2.6f;
                spot.color = new Color(0.96f, 0.98f, 1f);
                spot.shadows = LightShadows.None;
                ctrl.headlamp = spot;
            }

            MineGeologyAndAssets.AddDistanceLOD(go, 0.02f);
            go.SetActive(inside);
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

        private static GameObject CreatePrimitive(GameObject parent, PrimitiveType type, string name, Vector3 pos, Vector3 scale, Quaternion rot, Material mat, bool local = false, bool castShadows = true)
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
            if (r != null)
            {
                if (mat != null) r.sharedMaterial = mat;
                r.shadowCastingMode = castShadows ? ShadowCastingMode.On : ShadowCastingMode.Off;
            }
            return go;
        }

        private static Shader FindLitShader()
        {
            return Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard");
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

        private static Material CreateTransparentMaterial(string name, Color color, float metallic, float smoothness)
        {
            var mat = new Material(FindLitShader());
            mat.color = color;
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", color);
            if (mat.HasProperty("_Surface")) mat.SetFloat("_Surface", 1f); // Transparent URP
            if (mat.HasProperty("_Blend")) mat.SetFloat("_Blend", 0f);
            mat.SetInt("_SrcBlend", (int)BlendMode.SrcAlpha);
            mat.SetInt("_DstBlend", (int)BlendMode.OneMinusSrcAlpha);
            mat.SetInt("_ZWrite", 0);
            mat.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            mat.renderQueue = (int)RenderQueue.Transparent;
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
                mat.SetColor("_EmissionColor", emission * 1.4f);
            }
            AssetDatabase.CreateAsset(mat, $"Assets/Materials/{name}.mat");
            return mat;
        }

        private static Material CreatePbrMaterial(string name, MineTextureGenerator.PbrTextureSet texSet, Color tint, float metallic, float smoothness, float bumpScale, Vector2 tiling)
        {
            var mat = new Material(FindLitShader());
            mat.mainTexture = texSet.albedo;
            mat.mainTextureScale = tiling;
            mat.color = tint;
            if (mat.HasProperty("_BaseMap"))
            {
                mat.SetTexture("_BaseMap", texSet.albedo);
                mat.SetTextureScale("_BaseMap", tiling);
            }
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", tint);
            if (texSet.normal != null && mat.HasProperty("_BumpMap"))
            {
                mat.SetTexture("_BumpMap", texSet.normal);
                mat.SetTextureScale("_BumpMap", tiling);
                mat.SetFloat("_BumpScale", bumpScale);
                mat.EnableKeyword("_NORMALMAP");
            }
            if (texSet.mask != null && mat.HasProperty("_MetallicGlossMap"))
            {
                mat.SetTexture("_MetallicGlossMap", texSet.mask);
                mat.EnableKeyword("_METALLICSPECGLOSSMAP");
            }
            if (mat.HasProperty("_Metallic")) mat.SetFloat("_Metallic", metallic);
            if (mat.HasProperty("_Smoothness")) mat.SetFloat("_Smoothness", smoothness);
            AssetDatabase.CreateAsset(mat, $"Assets/Materials/{name}.mat");
            return mat;
        }
    }
}
