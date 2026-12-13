using System.IO;
using UnityEditor;
using UnityEngine;

namespace MineTwin.Editor
{
    /// <summary>
    /// High-speed deterministic 4K (4096x4096) & 2K procedural PBR texture generator
    /// creating Albedo, Tangent-Space Normal, and Metallic/Smoothness maps.
    /// </summary>
    public static class MineTextureGenerator
    {
        public struct PbrTextureSet
        {
            public Texture2D albedo;
            public Texture2D normal;
            public Texture2D mask;
        }

        private static float Hash2D(int x, int y, int seed)
        {
            unchecked
            {
                int n = x * 374761393 + y * 668265263 + seed * 1442695041;
                n = (n ^ (n >> 13)) * 1274126177;
                return ((n ^ (n >> 16)) & 0x7FFFFFFF) / (float)0x7FFFFFFF;
            }
        }

        private static float SmoothNoise(float x, float y, int period, int seed)
        {
            int ix = Mathf.FloorToInt(x);
            int iy = Mathf.FloorToInt(y);
            float fx = x - ix;
            float fy = y - iy;
            float ux = fx * fx * (3f - 2f * fx);
            float uy = fy * fy * (3f - 2f * fy);

            int x0 = ((ix % period) + period) % period;
            int x1 = (x0 + 1) % period;
            int y0 = ((iy % period) + period) % period;
            int y1 = (y0 + 1) % period;

            float a = Hash2D(x0, y0, seed);
            float b = Hash2D(x1, y0, seed);
            float c = Hash2D(x0, y1, seed);
            float d = Hash2D(x1, y1, seed);

            return Mathf.Lerp(Mathf.Lerp(a, b, ux), Mathf.Lerp(c, d, ux), uy);
        }

        private static float FractalRockNoise(float u, float v, int baseFreq, int octaves, int seed)
        {
            float sum = 0f;
            float amp = 0.55f;
            float norm = 0f;
            int freq = baseFreq;
            for (int o = 0; o < octaves; o++)
            {
                sum += SmoothNoise(u * freq, v * freq, freq, seed + o * 31) * amp;
                norm += amp;
                freq *= 2;
                amp *= 0.5f;
            }
            return sum / norm;
        }

        private static Texture2D SavePngAsset(string assetPath, Texture2D tex, bool isNormalMap, bool isLinear, int maxSize)
        {
            tex.Apply(false, false);
            byte[] png = tex.EncodeToPNG();
            string fullPath = Path.GetFullPath(Path.Combine(Application.dataPath, "..", assetPath));
            Directory.CreateDirectory(Path.GetDirectoryName(fullPath));
            File.WriteAllBytes(fullPath, png);
            Object.DestroyImmediate(tex);

            AssetDatabase.ImportAsset(assetPath, ImportAssetOptions.ForceUpdate);
            var importer = AssetImporter.GetAtPath(assetPath) as TextureImporter;
            if (importer != null)
            {
                importer.textureType = isNormalMap ? TextureImporterType.NormalMap : TextureImporterType.Default;
                importer.sRGBTexture = !isNormalMap && !isLinear;
                importer.maxTextureSize = maxSize;
                importer.anisoLevel = 8;
                importer.filterMode = FilterMode.Trilinear;
                importer.mipmapEnabled = true;
                importer.wrapMode = TextureWrapMode.Repeat;
                importer.SaveAndReimport();
            }

            return AssetDatabase.LoadAssetAtPath<Texture2D>(assetPath);
        }

        public static PbrTextureSet GenerateCoalRock4KSet()
        {
            const int size = 4096;
            const int maskSize = 2048;

            float[] heightMap = new float[size * size];
            Color32[] albedoPixels = new Color32[size * size];

            // Multi-octave tileable stratified coal rock height + crisp mineral detail
            for (int y = 0; y < size; y++)
            {
                float v = y / (float)size;
                float seamBand = Mathf.Sin(v * Mathf.PI * 16f) * 0.14f + Mathf.Sin(v * Mathf.PI * 42f) * 0.06f;

                for (int x = 0; x < size; x++)
                {
                    float u = x / (float)size;
                    float macro = FractalRockNoise(u, v * 1.6f, 16, 4, 101);
                    float micro = SmoothNoise(u * 256f, v * 256f, 256, 307);
                    float fracture = Mathf.Abs(SmoothNoise(u * 48f + seamBand, v * 96f, 96, 509) - 0.5f) * 2f;

                    float h = Mathf.Clamp01(macro * 0.58f + micro * 0.24f + (1f - fracture) * 0.18f + seamBand * 0.35f);
                    int idx = y * size + x;
                    heightMap[idx] = h;

                    float shade = Mathf.Clamp01(0.28f + h * 0.68f - (fracture < 0.12f ? 0.14f : 0f));
                    byte r = (byte)Mathf.Clamp(Mathf.RoundToInt(shade * 238f), 0, 255);
                    byte g = (byte)Mathf.Clamp(Mathf.RoundToInt(shade * 234f), 0, 255);
                    byte b = (byte)Mathf.Clamp(Mathf.RoundToInt(shade * 232f), 0, 255);
                    albedoPixels[idx] = new Color32(r, g, b, 255);
                }
            }

            // Compute true 4K tangent-space normal map via central Sobel differences
            Color32[] normalPixels = new Color32[size * size];
            const float strength = 3.2f;
            for (int y = 0; y < size; y++)
            {
                int ym = (y - 1 + size) & (size - 1);
                int yp = (y + 1) & (size - 1);
                for (int x = 0; x < size; x++)
                {
                    int xm = (x - 1 + size) & (size - 1);
                    int xp = (x + 1) & (size - 1);

                    float hL = heightMap[y * size + xm];
                    float hR = heightMap[y * size + xp];
                    float hD = heightMap[ym * size + x];
                    float hU = heightMap[yp * size + x];

                    float dx = (hL - hR) * strength;
                    float dy = (hD - hU) * strength;
                    Vector3 n = new Vector3(dx, dy, 1f).normalized;

                    normalPixels[y * size + x] = new Color32(
                        (byte)Mathf.RoundToInt((n.x * 0.5f + 0.5f) * 255f),
                        (byte)Mathf.RoundToInt((n.y * 0.5f + 0.5f) * 255f),
                        (byte)Mathf.RoundToInt((n.z * 0.5f + 0.5f) * 255f),
                        255
                    );
                }
            }

            // Metallic (R) & Gloss/Smoothness (A) mask for realistic anthracite sparkle vs matte rock
            Color32[] maskPixels = new Color32[maskSize * maskSize];
            for (int y = 0; y < maskSize; y++)
            {
                for (int x = 0; x < maskSize; x++)
                {
                    float h = heightMap[(y * 2) * size + (x * 2)];
                    byte met = (byte)(h > 0.72f ? 55 : 18);
                    byte smooth = (byte)Mathf.Clamp(Mathf.RoundToInt((0.18f + h * 0.42f) * 255f), 20, 210);
                    maskPixels[y * maskSize + x] = new Color32(met, smooth, met, smooth);
                }
            }

            var albTex = new Texture2D(size, size, TextureFormat.RGBA32, true);
            albTex.SetPixels32(albedoPixels);
            var nrmTex = new Texture2D(size, size, TextureFormat.RGBA32, true, true);
            nrmTex.SetPixels32(normalPixels);
            var mskTex = new Texture2D(maskSize, maskSize, TextureFormat.RGBA32, true, true);
            mskTex.SetPixels32(maskPixels);

            return new PbrTextureSet
            {
                albedo = SavePngAsset("Assets/Textures/CoalRock4K_Albedo.png", albTex, false, false, 4096),
                normal = SavePngAsset("Assets/Textures/CoalRock4K_Normal.png", nrmTex, true, true, 4096),
                mask = SavePngAsset("Assets/Textures/CoalRock2K_Mask.png", mskTex, false, true, 2048),
            };
        }

        public static PbrTextureSet GenerateMineFloor2KSet()
        {
            const int size = 2048;
            float[] heights = new float[size * size];
            Color32[] albedo = new Color32[size * size];
            Color32[] normal = new Color32[size * size];

            for (int y = 0; y < size; y++)
            {
                float v = y / (float)size;
                for (int x = 0; x < size; x++)
                {
                    float u = x / (float)size;
                    float n = FractalRockNoise(u, v, 24, 4, 809);
                    float gravel = SmoothNoise(u * 192f, v * 192f, 192, 911);
                    // Subtle wheel rut tire track darkening along haul road lanes
                    float distLane1 = Mathf.Abs(u - 0.34f);
                    float distLane2 = Mathf.Abs(u - 0.66f);
                    float rut = (distLane1 < 0.045f || distLane2 < 0.045f) ? 0.14f : 0f;

                    float h = Mathf.Clamp01(n * 0.62f + gravel * 0.38f - rut);
                    heights[y * size + x] = h;
                    float col = Mathf.Clamp01(0.32f + h * 0.45f - rut * 0.6f);
                    byte b = (byte)Mathf.RoundToInt(col * 255f);
                    albedo[y * size + x] = new Color32(b, (byte)Mathf.Min(255, b + 3), (byte)Mathf.Min(255, b + 8), 255);
                }
            }

            const float str = 2.6f;
            for (int y = 0; y < size; y++)
            {
                int ym = (y - 1 + size) & (size - 1);
                int yp = (y + 1) & (size - 1);
                for (int x = 0; x < size; x++)
                {
                    int xm = (x - 1 + size) & (size - 1);
                    int xp = (x + 1) & (size - 1);
                    Vector3 n = new Vector3(
                        (heights[y * size + xm] - heights[y * size + xp]) * str,
                        (heights[ym * size + x] - heights[yp * size + x]) * str,
                        1f
                    ).normalized;
                    normal[y * size + x] = new Color32(
                        (byte)Mathf.RoundToInt((n.x * 0.5f + 0.5f) * 255f),
                        (byte)Mathf.RoundToInt((n.y * 0.5f + 0.5f) * 255f),
                        (byte)Mathf.RoundToInt((n.z * 0.5f + 0.5f) * 255f),
                        255
                    );
                }
            }

            var aTex = new Texture2D(size, size, TextureFormat.RGBA32, true);
            aTex.SetPixels32(albedo);
            var nTex = new Texture2D(size, size, TextureFormat.RGBA32, true, true);
            nTex.SetPixels32(normal);

            return new PbrTextureSet
            {
                albedo = SavePngAsset("Assets/Textures/MineFloorAlbedo.png", aTex, false, false, 2048),
                normal = SavePngAsset("Assets/Textures/MineFloorNormal.png", nTex, true, true, 2048),
                mask = null,
            };
        }

        public static Texture2D GenerateHazardStripe1K()
        {
            const int size = 1024;
            Color32[] pixels = new Color32[size * size];
            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    bool stripe = ((x + y) / 96) % 2 == 0;
                    pixels[y * size + x] = stripe
                        ? new Color32(244, 180, 16, 255)
                        : new Color32(20, 24, 30, 255);
                }
            }
            var tex = new Texture2D(size, size, TextureFormat.RGBA32, true);
            tex.SetPixels32(pixels);
            return SavePngAsset("Assets/Textures/HazardStripeAlbedo.png", tex, false, false, 1024);
        }

        public static Texture2D GenerateConveyorRubber1K()
        {
            const int size = 1024;
            Color32[] pixels = new Color32[size * size];
            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    int chev = Mathf.Abs(x - size / 2) / 3 + y;
                    bool rib = (chev % 96) < 22;
                    byte v = (byte)(rib ? 72 : 28);
                    pixels[y * size + x] = new Color32(v, v, (byte)(v + 3), 255);
                }
            }
            var tex = new Texture2D(size, size, TextureFormat.RGBA32, true);
            tex.SetPixels32(pixels);
            return SavePngAsset("Assets/Textures/ConveyorRubberAlbedo.png", tex, false, false, 1024);
        }

        public static Texture2D GenerateCorrugatedSteel1K()
        {
            const int size = 1024;
            Color32[] pixels = new Color32[size * size];
            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float wave = Mathf.Sin((x / (float)size) * Mathf.PI * 32f) * 0.12f;
                    bool seam = (y % 512) < 8;
                    float v = Mathf.Clamp01(0.42f + wave - (seam ? 0.18f : 0f));
                    byte b = (byte)Mathf.RoundToInt(v * 255f);
                    pixels[y * size + x] = new Color32(b, (byte)(b + 8), (byte)(b + 16), 255);
                }
            }
            var tex = new Texture2D(size, size, TextureFormat.RGBA32, true);
            tex.SetPixels32(pixels);
            return SavePngAsset("Assets/Textures/CorrugatedSteelAlbedo.png", tex, false, false, 1024);
        }
    }
}
