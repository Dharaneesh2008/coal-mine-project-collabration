using System.Collections.Generic;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;
using MineTwin.Equipment;
using MineTwin.Runtime;

namespace MineTwin.Editor
{
    public static class MineGeologyAndAssets
    {
        public static Mesh SaveMeshAsset(Mesh mesh, string assetPath)
        {
            mesh.RecalculateBounds();
            if (AssetDatabase.LoadAssetAtPath<Mesh>(assetPath) != null)
            {
                AssetDatabase.DeleteAsset(assetPath);
            }
            AssetDatabase.CreateAsset(mesh, assetPath);
            return AssetDatabase.LoadAssetAtPath<Mesh>(assetPath);
        }

        private static Mesh cachedFacetedRockMesh;
        private static Mesh cachedConeRoofMesh;

        public static Mesh GetOrCreateFacetedRockMesh(string assetPath = "Assets/Models/FacetedCoalMound.asset")
        {
            if (cachedFacetedRockMesh != null) return cachedFacetedRockMesh;

            // Create a flat-shaded irregular polyhedral boulder/coal-heap mesh (zero smooth sphere look)
            var tmp = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            var src = tmp.GetComponent<MeshFilter>().sharedMesh;
            var srcVerts = src.vertices;
            var srcTris = src.triangles;
            Object.DestroyImmediate(tmp);

            var displaced = new Vector3[srcVerts.Length];
            for (int i = 0; i < srcVerts.Length; i++)
            {
                Vector3 v = srcVerts[i];
                float h1 = Mathf.Sin(v.x * 5.7f + v.y * 4.3f + v.z * 6.1f);
                float h2 = Mathf.Cos(v.x * 11.2f - v.z * 9.4f + v.y * 7.8f);
                float crag = 1.0f + h1 * 0.22f + h2 * 0.12f;
                // Slightly flatten underside while keeping angular top peaks
                float yMul = v.y < 0f ? 0.65f : (1.0f + Mathf.Abs(h1) * 0.16f);
                displaced[i] = new Vector3(v.x * crag, v.y * yMul * crag, v.z * crag);
            }

            // Duplicate vertices per triangle so every face renders crisp angular facets
            var flatVerts = new Vector3[srcTris.Length];
            var flatUvs = new Vector2[srcTris.Length];
            var flatTris = new int[srcTris.Length];
            for (int t = 0; t < srcTris.Length; t++)
            {
                Vector3 p = displaced[srcTris[t]];
                flatVerts[t] = p;
                flatUvs[t] = new Vector2(p.x * 0.5f + 0.5f, p.z * 0.5f + 0.5f);
                flatTris[t] = t;
            }

            var rockMesh = new Mesh { name = "FacetedCoalRockMesh" };
            rockMesh.SetVertices(flatVerts);
            rockMesh.SetUVs(0, flatUvs);
            rockMesh.SetTriangles(flatTris, 0);
            rockMesh.RecalculateNormals();
            cachedFacetedRockMesh = SaveMeshAsset(rockMesh, assetPath);
            return cachedFacetedRockMesh;
        }

        public static Mesh GetOrCreateConeRoofMesh(string assetPath = "Assets/Models/IndustrialConeRoof.asset")
        {
            if (cachedConeRoofMesh != null) return cachedConeRoofMesh;

            const int sides = 16;
            var verts = new List<Vector3> { new Vector3(0f, 1.0f, 0f) }; // Apex
            var uvs = new List<Vector2> { new Vector2(0.5f, 1.0f) };
            for (int i = 0; i <= sides; i++)
            {
                float a = (i / (float)sides) * Mathf.PI * 2f;
                verts.Add(new Vector3(Mathf.Cos(a) * 0.5f, 0f, Mathf.Sin(a) * 0.5f));
                uvs.Add(new Vector2(i / (float)sides, 0f));
            }
            var tris = new List<int>();
            for (int i = 1; i <= sides; i++)
            {
                tris.Add(0);
                tris.Add(i + 1);
                tris.Add(i);
            }

            var cone = new Mesh { name = "IndustrialConeRoofMesh" };
            cone.SetVertices(verts);
            cone.SetUVs(0, uvs);
            cone.SetTriangles(tris, 0);
            cone.RecalculateNormals();
            cachedConeRoofMesh = SaveMeshAsset(cone, assetPath);
            return cachedConeRoofMesh;
        }

        public static GameObject CreateMeshPart(
            GameObject parent,
            Mesh mesh,
            string name,
            Vector3 pos,
            Vector3 scale,
            Quaternion rot,
            Material mat,
            bool local = true,
            bool castShadows = true)
        {
            var go = new GameObject(name);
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
            var mf = go.AddComponent<MeshFilter>();
            mf.sharedMesh = mesh;
            var mr = go.AddComponent<MeshRenderer>();
            if (mat != null) mr.sharedMaterial = mat;
            mr.shadowCastingMode = castShadows ? ShadowCastingMode.On : ShadowCastingMode.Off;
            return go;
        }

        public static float GetTerrainElevation(float x, float z)
        {
            // Expanded 180m x 180m multi-pit geological complex centered around (2, 52), plus East sump & West gallery
            float dPit = Vector2.Distance(new Vector2(x, z), new Vector2(2f, 52f));
            float dSump = Vector2.Distance(new Vector2(x, z), new Vector2(30f, 34f)) * 1.12f + 6f;
            float dGallery = Vector2.Distance(new Vector2((x + 6f) * 0.78f, (z - 76f) * 1.15f), Vector2.zero) * 1.12f + 9f;

            float d = Mathf.Min(dPit, dSump, dGallery);
            float ridge = Mathf.Sin(x * 0.11f - z * 0.1f) * 1.6f + Mathf.Cos(x * 0.06f + z * 0.08f) * 0.9f;
            float micro = Mathf.Sin(x * 0.38f) * Mathf.Cos(z * 0.35f) * 0.24f;
            float dist = d + ridge;

            float Smooth(float e0, float e1, float val)
            {
                float t = Mathf.Clamp01((val - e0) / (e1 - e0));
                return t * t * (3f - 2f * t);
            }

            // 7 massive stepped excavation benches: -5.5m pit floor up to +15.2m outer highwall ridge
            float y = -5.5f;
            y += Smooth(8f, 12f, dist) * 2.9f;
            y += Smooth(17f, 21f, dist) * 3.0f;
            y += Smooth(26f, 31f, dist) * 3.0f;
            y += Smooth(36f, 41f, dist) * 3.1f;
            y += Smooth(46f, 51f, dist) * 3.0f;
            y += Smooth(56f, 62f, dist) * 3.0f;
            y += Smooth(70f, 78f, dist) * 2.7f;

            // Level industrial yards: North Portal, West Washery/Silos, East Headframe/Substation
            float rimY = 12.2f;
            float portalPad = Smooth(18f, 7f, Vector2.Distance(new Vector2(x, z), new Vector2(0f, -8f)));
            float washeryPad = Smooth(20f, 8f, Vector2.Distance(new Vector2(x, z), new Vector2(-46f, 82f)));
            float headframePad = Smooth(20f, 8f, Vector2.Distance(new Vector2(x, z), new Vector2(46f, 88f)));

            // Carve extended portal approach canyon descending from Z=-38 into Z=0 tunnel mouth at y=0
            float portalAlongZ = z <= 0f ? 1f : Smooth(8f, 0f, z);
            float portalTrench = Smooth(13.5f, 4.2f, Mathf.Abs(x)) * portalAlongZ;
            y = Mathf.Lerp(y, 0.0f, portalTrench * 0.96f);

            // Carve subterranean cutaway window across the central pit benches to expose inner chambers at y=0
            float tunnelReveal = Smooth(14f, 4f, Vector2.Distance(new Vector2(x, z), new Vector2(0f, 52f)));
            y = Mathf.Lerp(y, -0.35f, tunnelReveal * 0.45f);

            y = Mathf.Lerp(y, rimY, portalPad * 0.65f * (1f - portalTrench));
            y = Mathf.Lerp(y, rimY, washeryPad * 0.85f);
            y = Mathf.Lerp(y, rimY, headframePad * 0.82f);

            return y + micro * (1f - Mathf.Max(portalTrench, Mathf.Max(washeryPad, headframePad)) * 0.8f);
        }

        private static int ClassifyStrataSubmesh(float y, float normalY)
        {
            if (normalY > 0.88f)
            {
                if (y > 13.4f) return 1; // Outer ferric clay highwall crown
                if (y > 10.2f) return 0; // Surface slate plateau
                if (y < -3.2f) return 5; // Exposed deep pit floor
                return 2; // Sandstone bench haul terrace
            }
            if (y >= 9.6f) return 0;      // Surface slate overburden
            if (y >= 6.4f) return 1;      // Ferric clay overburden
            if (y >= 3.2f) return 2;      // Sandstone strata
            if (y >= 0.4f) return 3;      // Carbonaceous shale
            if (y >= -3.0f) return 4;     // Primary anthracite coal seam
            if (y >= -5.6f) return 2;     // Fireclay / sandstone parting
            if (y >= -9.0f) return 4;     // Lower deep coal seam
            return 6;                     // Deep bedrock
        }

        public static GameObject BuildGeologicalCutawayTerrain(GameObject parent, Material[] strataMats)
        {
            const int segs = 160; // ~51k high-res top triangles + 4 deep cutaway skirts over 180m x 180m
            const float xMin = -90f, xMax = 90f;
            const float zMin = -38f, zMax = 142f;
            const float baseBottomY = -21.0f;
            float dx = (xMax - xMin) / segs;
            float dz = (zMax - zMin) / segs;

            float[,] elev = new float[segs + 1, segs + 1];
            for (int iz = 0; iz <= segs; iz++)
            {
                for (int ix = 0; ix <= segs; ix++)
                {
                    elev[iz, ix] = GetTerrainElevation(xMin + ix * dx, zMin + iz * dz);
                }
            }

            var verts = new List<Vector3>();
            var uvs = new List<Vector2>();
            var subTris = new List<int>[strataMats.Length];
            for (int i = 0; i < subTris.Length; i++) subTris[i] = new List<int>();

            float[,] normY = new float[segs + 1, segs + 1];
            for (int iz = 0; iz <= segs; iz++)
            {
                for (int ix = 0; ix <= segs; ix++)
                {
                    float x = xMin + ix * dx;
                    float z = zMin + iz * dz;
                    float y = elev[iz, ix];
                    float yL = elev[iz, Mathf.Max(0, ix - 1)];
                    float yR = elev[iz, Mathf.Min(segs, ix + 1)];
                    float yD = elev[Mathf.Max(0, iz - 1), ix];
                    float yU = elev[Mathf.Min(segs, iz + 1), ix];
                    float nx = (yL - yR) / (2f * dx);
                    float nz = (yD - yU) / (2f * dz);
                    normY[iz, ix] = 1f / Mathf.Sqrt(nx * nx + 1f + nz * nz);

                    verts.Add(new Vector3(x, y, z));
                    uvs.Add(new Vector2(ix / (float)segs * 10f, iz / (float)segs * 10f));
                }
            }

            for (int iz = 0; iz < segs; iz++)
            {
                for (int ix = 0; ix < segs; ix++)
                {
                    int a = iz * (segs + 1) + ix;
                    int b = a + 1;
                    int c = a + (segs + 1);
                    int d = c + 1;
                    float avgY = (elev[iz, ix] + elev[iz, ix + 1] + elev[iz + 1, ix]) / 3f;
                    float avgN = (normY[iz, ix] + normY[iz, ix + 1] + normY[iz + 1, ix]) / 3f;
                    int sm = ClassifyStrataSubmesh(avgY, avgN);

                    subTris[sm].Add(a); subTris[sm].Add(c); subTris[sm].Add(b);
                    subTris[sm].Add(b); subTris[sm].Add(c); subTris[sm].Add(d);
                }
            }

            // 4-sided 26m deep vertical cross-section skirts revealing layered geological bands
            const int yRows = 28;
            void AddSkirt(System.Func<int, (float x, float z, float topY)> ptFn, bool reverse)
            {
                int start = verts.Count;
                for (int iy = 0; iy <= yRows; iy++)
                {
                    float ty = iy / (float)yRows;
                    for (int i = 0; i <= segs; i++)
                    {
                        var pt = ptFn(i);
                        float y = Mathf.Lerp(baseBottomY, pt.topY, ty);
                        verts.Add(new Vector3(pt.x, y, pt.z));
                        uvs.Add(new Vector2(i / (float)segs * 8f, ty * 2.5f));
                    }
                }
                for (int iy = 0; iy < yRows; iy++)
                {
                    for (int i = 0; i < segs; i++)
                    {
                        int a = start + iy * (segs + 1) + i;
                        int b = a + 1;
                        int c = a + (segs + 1);
                        int d = c + 1;
                        float midY = (verts[a].y + verts[c].y) * 0.5f;
                        int sm = ClassifyStrataSubmesh(midY, 0f);
                        if (reverse)
                        {
                            subTris[sm].Add(a); subTris[sm].Add(b); subTris[sm].Add(c);
                            subTris[sm].Add(b); subTris[sm].Add(d); subTris[sm].Add(c);
                        }
                        else
                        {
                            subTris[sm].Add(a); subTris[sm].Add(c); subTris[sm].Add(b);
                            subTris[sm].Add(b); subTris[sm].Add(c); subTris[sm].Add(d);
                        }
                    }
                }
            }

            AddSkirt(ix => (xMin + ix * dx, zMax, elev[segs, ix]), true);
            AddSkirt(ix => (xMin + ix * dx, zMin, elev[0, ix]), false);
            AddSkirt(iz => (xMax, zMin + iz * dz, elev[iz, segs]), false);
            AddSkirt(iz => (xMin, zMin + iz * dz, elev[iz, 0]), true);

            var mesh = new Mesh { name = "GeologicalCutawayComplex" };
            mesh.indexFormat = IndexFormat.UInt32;
            mesh.SetVertices(verts);
            mesh.SetUVs(0, uvs);
            mesh.subMeshCount = subTris.Length;
            for (int i = 0; i < subTris.Length; i++)
            {
                mesh.SetTriangles(subTris[i], i);
            }
            mesh.RecalculateNormals();
            Mesh savedMesh = SaveMeshAsset(mesh, "Assets/Models/GeologicalMineComplex.asset");

            var go = new GameObject("GeologicalCutawayComplex");
            go.transform.SetParent(parent.transform);
            var mf = go.AddComponent<MeshFilter>();
            mf.sharedMesh = savedMesh;
            var mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterials = strataMats;
            mr.receiveShadows = true;
            mr.shadowCastingMode = ShadowCastingMode.On;
            var mc = go.AddComponent<MeshCollider>();
            mc.sharedMesh = savedMesh;

            // Scatter 56 sculpted faceted rock & coal boulders across open pit benches (outside roads & sump)
            BuildBenchBoulderScatter(go, strataMats);
            return go;
        }

        private static void BuildBenchBoulderScatter(GameObject terrainRoot, Material[] strataMats)
        {
            Mesh rockMesh = GetOrCreateFacetedRockMesh();
            var scatterGroup = new GameObject("BenchRockFormations");
            scatterGroup.transform.SetParent(terrainRoot.transform);
            var rng = new System.Random(2026);
            int placed = 0;

            for (int attempt = 0; attempt < 260 && placed < 56; attempt++)
            {
                float bx = (float)(rng.NextDouble() * 158.0 - 79.0);
                float bz = (float)(rng.NextDouble() * 158.0 - 28.0);
                // Keep main portal canyon road, sump pond, and industrial pads unobstructed
                if (Mathf.Abs(bx) < 9.5f && bz < 12f) continue;
                if (Vector2.Distance(new Vector2(bx, bz), new Vector2(30f, 34f)) < 14f) continue;
                if (Vector2.Distance(new Vector2(bx, bz), new Vector2(-46f, 82f)) < 19f) continue;
                if (Vector2.Distance(new Vector2(bx, bz), new Vector2(46f, 88f)) < 17f) continue;
                if (Vector2.Distance(new Vector2(bx, bz), new Vector2(38f, 74f)) < 12f) continue;
                if (Vector2.Distance(new Vector2(bx, bz), new Vector2(0f, 52f)) < 10f) continue;

                float by = GetTerrainElevation(bx, bz);
                float sx = 1.15f + (float)rng.NextDouble() * 2.5f;
                float sy = 0.65f + (float)rng.NextDouble() * 1.45f;
                float sz = 1.1f + (float)rng.NextDouble() * 2.3f;
                Material bMat = (by < 1.2f || placed % 3 == 0) ? strataMats[4] : strataMats[2];

                CreateMeshPart(
                    scatterGroup,
                    rockMesh,
                    $"BenchBoulder_{placed:D2}",
                    new Vector3(bx, by + sy * 0.25f, bz),
                    new Vector3(sx, sy, sz),
                    Quaternion.Euler((float)rng.NextDouble() * 28f, (float)rng.NextDouble() * 360f, (float)rng.NextDouble() * 28f),
                    bMat,
                    true,
                    true
                );
                placed++;
            }
            AddDistanceLOD(scatterGroup, 0.02f);
        }

        public static void AddDistanceLOD(GameObject root, float cullRatio = 0.04f)
        {
            var renderers = root.GetComponentsInChildren<Renderer>(true);
            if (renderers.Length == 0) return;
            var lod = root.AddComponent<LODGroup>();
            lod.SetLODs(new[] { new LOD(cullRatio, renderers) });
            lod.RecalculateBounds();
        }

        public static GameObject CreatePart(
            GameObject parent,
            PrimitiveType type,
            string name,
            Vector3 pos,
            Vector3 scale,
            Quaternion rot,
            Material mat,
            bool local = true,
            bool castShadows = true)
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

        public static GameObject BuildDetailedHaulTruck(
            GameObject parent,
            string name,
            Vector3 pos,
            Quaternion rot,
            Material yellowMat,
            Material darkMat,
            Material chromeMat,
            Material glassMat,
            Material hazardMat,
            Material coalMat,
            Material lampMat,
            Vector3[] waypoints,
            string zoneId)
        {
            var truck = new GameObject(name);
            truck.transform.SetParent(parent.transform);
            truck.transform.position = pos;
            truck.transform.rotation = rot;

            var mover = truck.AddComponent<VehiclePathMover>();
            mover.vehicleId = name;
            mover.zoneId = zoneId;
            mover.speed = 3.2f;
            mover.waypoints = waypoints;

            CreatePart(truck, PrimitiveType.Cube, "Chassis", new Vector3(0, 0.78f, 0), new Vector3(2.4f, 0.58f, 5.4f), Quaternion.identity, darkMat);
            CreatePart(truck, PrimitiveType.Cube, "FrontBumper", new Vector3(0, 0.68f, 2.78f), new Vector3(2.58f, 0.45f, 0.32f), Quaternion.identity, hazardMat);
            CreatePart(truck, PrimitiveType.Cube, "RadiatorGrille", new Vector3(0, 1.38f, 2.7f), new Vector3(1.55f, 0.85f, 0.14f), Quaternion.identity, chromeMat, true, false);
            CreatePart(truck, PrimitiveType.Cube, "DumpHopper", new Vector3(0, 1.65f, -0.68f), new Vector3(2.6f, 1.28f, 3.65f), Quaternion.identity, yellowMat);
            // Side structural hopper ribs & chrome hydraulic hoist pistons
            foreach (float rz in new[] { -1.9f, -0.7f, 0.5f })
            {
                CreatePart(truck, PrimitiveType.Cube, $"HopperRibL_{rz:F1}", new Vector3(-1.32f, 1.65f, rz), new Vector3(0.08f, 1.24f, 0.18f), Quaternion.identity, hazardMat, true, false);
                CreatePart(truck, PrimitiveType.Cube, $"HopperRibR_{rz:F1}", new Vector3(1.32f, 1.65f, rz), new Vector3(0.08f, 1.24f, 0.18f), Quaternion.identity, hazardMat, true, false);
            }
            CreatePart(truck, PrimitiveType.Cylinder, "DumpHoistRamL", new Vector3(-0.62f, 1.18f, 0.52f), new Vector3(0.16f, 0.72f, 0.16f), Quaternion.Euler(36f, 0, 0), chromeMat, true, false);
            CreatePart(truck, PrimitiveType.Cylinder, "DumpHoistRamR", new Vector3(0.62f, 1.18f, 0.52f), new Vector3(0.16f, 0.72f, 0.16f), Quaternion.Euler(36f, 0, 0), chromeMat, true, false);

            CreatePart(truck, PrimitiveType.Cube, "CanopyVisor", new Vector3(0, 2.34f, 1.48f), new Vector3(2.6f, 0.18f, 1.28f), Quaternion.identity, yellowMat);
            CreateMeshPart(truck, GetOrCreateFacetedRockMesh(), "CoalHeap", new Vector3(0, 2.32f, -0.68f), new Vector3(2.15f, 0.88f, 2.85f), Quaternion.identity, coalMat);
            CreatePart(truck, PrimitiveType.Cube, "OperatorCab", new Vector3(-0.42f, 1.68f, 1.88f), new Vector3(1.38f, 1.08f, 1.18f), Quaternion.identity, yellowMat);
            CreatePart(truck, PrimitiveType.Cube, "WindshieldGlass", new Vector3(-0.42f, 1.78f, 2.48f), new Vector3(1.16f, 0.56f, 0.08f), Quaternion.identity, glassMat, true, false);
            CreatePart(truck, PrimitiveType.Cylinder, "ExhaustPipe", new Vector3(0.75f, 2.15f, 1.15f), new Vector3(0.15f, 0.92f, 0.15f), Quaternion.identity, chromeMat, true, false);
            CreatePart(truck, PrimitiveType.Cube, "CabHandrailFront", new Vector3(0.45f, 1.98f, 2.66f), new Vector3(1.45f, 0.06f, 0.06f), Quaternion.identity, hazardMat, true, false);
            CreatePart(truck, PrimitiveType.Cylinder, "RoofBeacon", new Vector3(-0.42f, 2.48f, 1.88f), new Vector3(0.18f, 0.14f, 0.18f), Quaternion.identity, lampMat, true, false);
            CreatePart(truck, PrimitiveType.Cube, "HeadlightBezelL", new Vector3(-0.92f, 0.92f, 2.92f), new Vector3(0.28f, 0.22f, 0.08f), Quaternion.identity, lampMat, true, false);
            CreatePart(truck, PrimitiveType.Cube, "HeadlightBezelR", new Vector3(0.92f, 0.92f, 2.92f), new Vector3(0.28f, 0.22f, 0.08f), Quaternion.identity, lampMat, true, false);

            // 6 heavy off-highway mining tires (2 front steer + 4 tandem rear bogie wheels)
            Vector3[] wheels =
            {
                new Vector3(-1.32f, 0.65f, 1.68f),
                new Vector3(1.32f, 0.65f, 1.68f),
                new Vector3(-1.34f, 0.65f, -0.78f),
                new Vector3(1.34f, 0.65f, -0.78f),
                new Vector3(-1.34f, 0.65f, -2.05f),
                new Vector3(1.34f, 0.65f, -2.05f),
            };
            for (int i = 0; i < wheels.Length; i++)
            {
                float tireWidth = i >= 2 ? 0.48f : 0.36f;
                CreatePart(truck, PrimitiveType.Cylinder, $"Tire_{i}", wheels[i], new Vector3(1.28f, tireWidth, 1.28f), Quaternion.Euler(0, 0, 90f), darkMat);
                CreatePart(truck, PrimitiveType.Cylinder, $"Hub_{i}", wheels[i], new Vector3(0.72f, tireWidth + 0.04f, 0.72f), Quaternion.Euler(0, 0, 90f), chromeMat, true, false);
            }

            AddDistanceLOD(truck, 0.03f);
            return truck;
        }

        public static GameObject BuildDetailedExcavator(
            GameObject parent,
            string name,
            Vector3 pos,
            Quaternion rot,
            Material yellowMat,
            Material darkMat,
            Material chromeMat,
            Material glassMat,
            Material hazardMat)
        {
            var ex = new GameObject(name);
            ex.transform.SetParent(parent.transform);
            ex.transform.position = pos;
            ex.transform.rotation = rot;

            CreatePart(ex, PrimitiveType.Cube, "TrackL", new Vector3(-0.98f, 0.38f, 0), new Vector3(0.68f, 0.72f, 3.85f), Quaternion.identity, darkMat);
            CreatePart(ex, PrimitiveType.Cube, "TrackR", new Vector3(0.98f, 0.38f, 0), new Vector3(0.68f, 0.72f, 3.85f), Quaternion.identity, darkMat);
            CreatePart(ex, PrimitiveType.Cylinder, "SlewTurret", new Vector3(0, 0.85f, 0), new Vector3(1.85f, 0.25f, 1.85f), Quaternion.identity, darkMat);
            CreatePart(ex, PrimitiveType.Cube, "UpperHouse", new Vector3(0, 1.56f, -0.35f), new Vector3(2.45f, 1.2f, 2.95f), Quaternion.identity, yellowMat);
            CreatePart(ex, PrimitiveType.Cube, "Counterweight", new Vector3(0, 1.58f, -1.92f), new Vector3(2.45f, 1.12f, 0.58f), Quaternion.identity, hazardMat);
            CreatePart(ex, PrimitiveType.Cylinder, "ExhaustStackL", new Vector3(-0.62f, 2.48f, -1.35f), new Vector3(0.14f, 0.45f, 0.14f), Quaternion.identity, chromeMat, true, false);
            CreatePart(ex, PrimitiveType.Cylinder, "ExhaustStackR", new Vector3(0.62f, 2.48f, -1.35f), new Vector3(0.14f, 0.45f, 0.14f), Quaternion.identity, chromeMat, true, false);
            CreatePart(ex, PrimitiveType.Cube, "CabHouse", new Vector3(-0.58f, 1.82f, 0.68f), new Vector3(1.08f, 1.18f, 1.28f), Quaternion.identity, glassMat, true, false);

            CreatePart(ex, PrimitiveType.Cube, "MainBoom", new Vector3(0.45f, 2.55f, 1.72f), new Vector3(0.46f, 0.48f, 3.25f), Quaternion.Euler(-38f, 0, 0), yellowMat);
            CreatePart(ex, PrimitiveType.Cylinder, "HydraulicRamL", new Vector3(0.28f, 2.08f, 1.35f), new Vector3(0.14f, 1.15f, 0.14f), Quaternion.Euler(48f, 0, 0), chromeMat, true, false);
            CreatePart(ex, PrimitiveType.Cylinder, "HydraulicRamR", new Vector3(0.62f, 2.08f, 1.35f), new Vector3(0.14f, 1.15f, 0.14f), Quaternion.Euler(48f, 0, 0), chromeMat, true, false);
            CreatePart(ex, PrimitiveType.Cube, "StickArm", new Vector3(0.45f, 2.62f, 3.4f), new Vector3(0.38f, 0.38f, 2.45f), Quaternion.Euler(58f, 0, 0), yellowMat);
            CreatePart(ex, PrimitiveType.Cylinder, "StickRam", new Vector3(0.45f, 3.35f, 2.65f), new Vector3(0.14f, 0.85f, 0.14f), Quaternion.Euler(78f, 0, 0), chromeMat, true, false);
            CreatePart(ex, PrimitiveType.Cube, "DigBucket", new Vector3(0.45f, 1.45f, 3.98f), new Vector3(1.18f, 0.82f, 0.96f), Quaternion.Euler(18f, 0, 0), darkMat);
            for (int t = 0; t < 4; t++)
            {
                float tx = 0.02f + t * 0.29f;
                CreatePart(ex, PrimitiveType.Cube, $"BucketTooth_{t}", new Vector3(tx, 1.12f, 4.46f), new Vector3(0.11f, 0.12f, 0.34f), Quaternion.Euler(12f, 0, 0), chromeMat, true, false);
            }

            AddDistanceLOD(ex, 0.03f);
            return ex;
        }

        public static GameObject BuildHeadframeAndShaft(
            GameObject parent,
            Vector3 surfacePos,
            float tunnelFloorY,
            Material steelMat,
            Material craneYellowMat,
            Material wallCladMat,
            Material glowCyanMat)
        {
            var group = new GameObject("ShaftHeadframeAndHoist");
            group.transform.SetParent(parent.transform);
            group.transform.position = surfacePos;

            float shaftHeight = surfacePos.y - tunnelFloorY;
            // Translucent illuminated vertical shaft column descending into underground chambers
            var shaftCol = CreatePart(group, PrimitiveType.Cylinder, "VerticalHoistShaft", new Vector3(0, -shaftHeight * 0.5f, 0), new Vector3(3.4f, shaftHeight * 0.5f, 3.4f), Quaternion.identity, glowCyanMat, true, false);
            shaftCol.GetComponent<Renderer>().shadowCastingMode = ShadowCastingMode.Off;

            // Concrete Collar + 25m Steel Lattice Winding Headframe Tower with Diagonal X-Braces & Raker Backstays
            CreatePart(group, PrimitiveType.Cube, "ShaftCollar", new Vector3(0, 0.4f, 0), new Vector3(8.0f, 0.8f, 8.0f), Quaternion.identity, steelMat);
            float legH = 24f;
            float[] offsets = { -2.6f, 2.6f };
            foreach (float ox in offsets)
            {
                foreach (float oz in offsets)
                {
                    CreatePart(group, PrimitiveType.Cube, $"TowerLeg_{ox}_{oz}", new Vector3(ox, legH * 0.5f, oz), new Vector3(0.48f, legH, 0.48f), Quaternion.identity, steelMat);
                }
            }
            for (float h = 4.5f; h <= 20f; h += 4.5f)
            {
                CreatePart(group, PrimitiveType.Cube, $"CrossF_{h}", new Vector3(0, h, 2.6f), new Vector3(5.4f, 0.28f, 0.28f), Quaternion.identity, steelMat, true, false);
                CreatePart(group, PrimitiveType.Cube, $"CrossB_{h}", new Vector3(0, h, -2.6f), new Vector3(5.4f, 0.28f, 0.28f), Quaternion.identity, steelMat, true, false);
                CreatePart(group, PrimitiveType.Cube, $"DiagF_{h}", new Vector3(0, h - 2.25f, 2.6f), new Vector3(6.8f, 0.16f, 0.16f), Quaternion.Euler(0, 0, 39f), steelMat, true, false);
                CreatePart(group, PrimitiveType.Cube, $"DiagB_{h}", new Vector3(0, h - 2.25f, -2.6f), new Vector3(6.8f, 0.16f, 0.16f), Quaternion.Euler(0, 0, -39f), steelMat, true, false);
            }
            // Inclined Steel Raker Backstays bracing crown toward Winding Engine House
            foreach (float rz in new[] { -2.2f, 2.2f })
            {
                CreatePart(group, PrimitiveType.Cube, $"RakerStrut_{rz:F1}", new Vector3(-5.8f, 11.4f, rz), new Vector3(0.42f, 24.5f, 0.42f), Quaternion.Euler(0, 0, -18f), steelMat);
            }
            CreatePart(group, PrimitiveType.Cube, "CrownDeck", new Vector3(0, legH + 0.35f, 0), new Vector3(6.4f, 0.6f, 6.4f), Quaternion.identity, steelMat);
            CreatePart(group, PrimitiveType.Cylinder, "CrownSheaveWheel", new Vector3(0, legH + 2.1f, 0), new Vector3(3.6f, 0.38f, 3.6f), Quaternion.Euler(0, 0, 90f), craneYellowMat);
            CreatePart(group, PrimitiveType.Cylinder, "HoistWireRopeL", new Vector3(-3.8f, legH * 0.56f, 1.2f), new Vector3(0.08f, legH * 0.55f, 0.08f), Quaternion.Euler(0, 0, -24f), craneYellowMat, true, false);
            CreatePart(group, PrimitiveType.Cylinder, "HoistWireRopeR", new Vector3(-3.8f, legH * 0.56f, -1.2f), new Vector3(0.08f, legH * 0.55f, 0.08f), Quaternion.Euler(0, 0, -24f), craneYellowMat, true, false);
            CreatePart(group, PrimitiveType.Cube, "WindingEngineHouse", new Vector3(-9.5f, 2.6f, 0), new Vector3(8.2f, 5.2f, 6.8f), Quaternion.identity, wallCladMat);

            AddDistanceLOD(group, 0.02f);
            return group;
        }

        public static GameObject BuildSurfaceDrillRig(
            GameObject parent,
            string name,
            Vector3 pos,
            Quaternion rot,
            Material yellowMat,
            Material darkMat,
            Material steelMat,
            Material chromeMat,
            Material hazardMat,
            Material glassMat,
            Material beaconMat)
        {
            var rig = new GameObject(name);
            rig.transform.SetParent(parent.transform);
            rig.transform.position = pos;
            rig.transform.rotation = rot;

            // Tracked Crawler Base + Leveling Hydraulic Outriggers
            CreatePart(rig, PrimitiveType.Cube, "TrackL", new Vector3(-1.35f, 0.42f, 0), new Vector3(0.75f, 0.82f, 5.6f), Quaternion.identity, darkMat);
            CreatePart(rig, PrimitiveType.Cube, "TrackR", new Vector3(1.35f, 0.42f, 0), new Vector3(0.75f, 0.82f, 5.6f), Quaternion.identity, darkMat);
            CreatePart(rig, PrimitiveType.Cube, "DeckFrame", new Vector3(0, 1.25f, -0.35f), new Vector3(2.85f, 0.72f, 6.4f), Quaternion.identity, yellowMat);
            CreatePart(rig, PrimitiveType.Cube, "CompressorHouse", new Vector3(-0.35f, 2.35f, -1.45f), new Vector3(2.15f, 1.75f, 3.4f), Quaternion.identity, yellowMat);
            CreatePart(rig, PrimitiveType.Cylinder, "CycloneDustCollector", new Vector3(1.1f, 2.65f, -1.6f), new Vector3(0.82f, 1.45f, 0.82f), Quaternion.identity, hazardMat);
            CreatePart(rig, PrimitiveType.Cube, "DrillerCab", new Vector3(-0.85f, 2.45f, 1.25f), new Vector3(1.25f, 1.65f, 1.55f), Quaternion.identity, glassMat, true, false);

            // 13.5m Structural Vertical Rotary Drill Mast + Kelly Bar + Top Drive
            CreatePart(rig, PrimitiveType.Cube, "MastColumnL", new Vector3(-0.48f, 7.6f, 2.75f), new Vector3(0.24f, 13.5f, 0.24f), Quaternion.identity, steelMat);
            CreatePart(rig, PrimitiveType.Cube, "MastColumnR", new Vector3(0.48f, 7.6f, 2.75f), new Vector3(0.24f, 13.5f, 0.24f), Quaternion.identity, steelMat);
            for (float h = 2.2f; h <= 13.2f; h += 2.2f)
            {
                CreatePart(rig, PrimitiveType.Cube, $"MastRung_{h:F0}", new Vector3(0, h, 2.75f), new Vector3(1.1f, 0.16f, 0.16f), Quaternion.identity, steelMat, true, false);
            }
            CreatePart(rig, PrimitiveType.Cube, "MastCrown", new Vector3(0, 14.35f, 2.75f), new Vector3(1.35f, 0.42f, 0.9f), Quaternion.identity, hazardMat);
            CreatePart(rig, PrimitiveType.Cylinder, "KellyDrillRod", new Vector3(0, 6.2f, 3.08f), new Vector3(0.2f, 6.2f, 0.2f), Quaternion.identity, chromeMat, true, false);
            CreatePart(rig, PrimitiveType.Cube, "RotaryDriveHead", new Vector3(0, 8.8f, 3.08f), new Vector3(0.75f, 1.2f, 0.75f), Quaternion.identity, yellowMat);
            CreatePart(rig, PrimitiveType.Cylinder, "MastBeacon", new Vector3(0, 14.72f, 2.75f), new Vector3(0.24f, 0.2f, 0.24f), Quaternion.identity, beaconMat, true, false);

            AddDistanceLOD(rig, 0.02f);
            return rig;
        }
    }
}
