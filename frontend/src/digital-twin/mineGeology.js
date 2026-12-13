import * as THREE from 'three';
import { createFacetedRockGeometry } from './mineTextures';

export const SITE_HALF = 90; // 180m x 180m monumental mining canyon complex (~3.5x larger area)
export const BASE_BOTTOM_Y = -22.0; // Deep 38m geological cutaway depth (-22m bedrock -> +16m rim peaks)

const smooth = (edge0, edge1, val) => {
  const t = Math.max(0, Math.min(1, (val - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/**
 * Multi-bench 180m x 180m open-pit amphitheater + perimeter ridge elevation + service pads.
 */
export function getPitElevation(x, z) {
  const dPit = Math.hypot(x - 4, z - 4);
  const dSump = Math.hypot(x - 32, z + 20) * 1.15 + 6;
  const dLowerGallery = Math.hypot((x + 6) * 0.72, (z - 34) * 1.12) * 1.1 + 9;

  const d = Math.min(dPit, dSump, dLowerGallery);
  const ridge = Math.sin(x * 0.085 - z * 0.075) * 1.9 + Math.cos(x * 0.045 + z * 0.055) * 1.1;
  const microBump =
    Math.sin(x * 0.34) * Math.cos(z * 0.31) * 0.24 +
    Math.sin(x * 0.95 + z * 0.85) * 0.08;
  const dist = d + ridge;

  // 7 sweeping mining benches rising from -10.5m bottom seam up to +14.2m outer plateau
  let y = -10.5;
  y += smooth(8, 12.5, dist) * 3.4;
  y += smooth(17, 22, dist) * 3.5;
  y += smooth(27, 32, dist) * 3.5;
  y += smooth(37, 43, dist) * 3.6;
  y += smooth(48, 54, dist) * 3.6;
  y += smooth(59, 66, dist) * 3.6;
  y += smooth(70, 77, dist) * 3.5;

  // Elevated rocky rim hills along the NW & NE outer corners for natural scale
  const hillNW = smooth(44, 18, Math.hypot(x + 74, z + 68)) * 5.2;
  const hillNE = smooth(46, 20, Math.hypot(x - 74, z + 72)) * 4.8;
  y += hillNW + hillNE;

  // Level heavy industrial pads along the upper rim & main approach
  const rimY = 14.0;
  const portalPad = smooth(18, 7, Math.hypot(x + 50, z + 46));
  const washeryPad = smooth(22, 9, Math.hypot(x + 56, z - 50));
  const headframePad = smooth(21, 9, Math.hypot(x - 54, z - 44));
  const opsYardPad = smooth(18, 8, Math.hypot(x - 52, z + 38));
  const drillBenchPad = smooth(14, 5, Math.hypot(x + 12, z + 52));

  y = y * (1 - portalPad * 0.8) + rimY * (portalPad * 0.8);
  y = y * (1 - washeryPad * 0.88) + rimY * (washeryPad * 0.88);
  y = y * (1 - headframePad * 0.86) + rimY * (headframePad * 0.86);
  y = y * (1 - opsYardPad * 0.85) + rimY * (opsYardPad * 0.85);
  y = y * (1 - drillBenchPad * 0.72) + 10.6 * (drillBenchPad * 0.72);

  const flatness = Math.max(portalPad, washeryPad, headframePad, opsYardPad, drillBenchPad);
  return y + microBump * (1 - flatness * 0.82);
}

/**
 * Multi-band geological cross-section coloring across 10 natural strata horizons.
 */
export function getGeologicalColor(x, y, z, normalY) {
  const c = new THREE.Color();
  const grain = (Math.sin(x * 1.6 + z * 1.4 + y * 3.5) * 0.5 + 0.5) * 0.065 - 0.032;

  if (normalY > 0.88) {
    if (y > 12.6) {
      c.setRGB(0.29 + grain, 0.34 + grain, 0.39 + grain); // High overburden slate yard
      return c;
    }
    if (y < -8.2) {
      c.setRGB(0.11 + grain * 0.4, 0.13 + grain * 0.4, 0.17 + grain * 0.4); // Exposed deep coal pit floor
      return c;
    }
    c.setRGB(0.45 + grain, 0.39 + grain, 0.33 + grain); // Compacted haulage terrace road
    return c;
  }

  if (y >= 12.0) c.setRGB(0.32 + grain, 0.37 + grain, 0.42 + grain); // Surface slate gravel
  else if (y >= 8.2) c.setRGB(0.58 + grain, 0.35 + grain, 0.24 + grain); // Ferric red clay overburden
  else if (y >= 4.2) c.setRGB(0.75 + grain, 0.59 + grain, 0.42 + grain); // Massive sandstone band
  else if (y >= 0.8) c.setRGB(0.44 + grain, 0.29 + grain, 0.23 + grain); // Dark shale bench
  else if (y >= -2.6) c.setRGB(0.08 + grain * 0.35, 0.1 + grain * 0.35, 0.13 + grain * 0.35); // Upper Anthracite Seam 1
  else if (y >= -5.6) c.setRGB(0.54 + grain, 0.45 + grain, 0.36 + grain); // Buff sandstone interburden
  else if (y >= -9.8) c.setRGB(0.09 + grain * 0.35, 0.11 + grain * 0.35, 0.15 + grain * 0.35); // Main Deep Anthracite Seam 2
  else if (y >= -15.0) c.setRGB(0.46 + grain, 0.32 + grain, 0.25 + grain); // Ironstone / Mudstone
  else c.setRGB(0.18 + grain, 0.21 + grain, 0.27 + grain); // Crystalline basement granite

  return c;
}

/**
 * Builds the 180m x 180m sculpted 4-sided geological cutaway terrain + boulder scatter.
 */
export function createGeologicalCutawayMesh(rockPbr) {
  const group = new THREE.Group();
  const half = SITE_HALF;
  const segs = 220; // ~96,800 triangles across 180m x 180m
  const step = (half * 2) / segs;

  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  const elevGrid = [];
  for (let iz = 0; iz <= segs; iz++) {
    elevGrid[iz] = [];
    for (let ix = 0; ix <= segs; ix++) {
      elevGrid[iz][ix] = getPitElevation(-half + ix * step, -half + iz * step);
    }
  }

  for (let iz = 0; iz <= segs; iz++) {
    for (let ix = 0; ix <= segs; ix++) {
      const x = -half + ix * step;
      const z = -half + iz * step;
      const y = elevGrid[iz][ix];
      const yL = elevGrid[iz][Math.max(0, ix - 1)];
      const yR = elevGrid[iz][Math.min(segs, ix + 1)];
      const yD = elevGrid[Math.max(0, iz - 1)][ix];
      const yU = elevGrid[Math.min(segs, iz + 1)][ix];
      const nx = (yL - yR) / (2 * step);
      const nz = (yD - yU) / (2 * step);
      const normalY = 1 / Math.hypot(nx, 1, nz);

      positions.push(x, y, z);
      uvs.push(ix / segs, iz / segs);
      const col = getGeologicalColor(x, y, z, normalY);
      colors.push(col.r, col.g, col.b);
    }
  }

  for (let iz = 0; iz < segs; iz++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iz * (segs + 1) + ix;
      const b = a + 1;
      const c = a + (segs + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const yRows = 48;
  const addCutawaySkirt = (getPointAtIdx, reverseWinding) => {
    const startIdx = positions.length / 3;
    for (let iy = 0; iy <= yRows; iy++) {
      const ty = iy / yRows;
      for (let i = 0; i <= segs; i++) {
        const { x, z, topY } = getPointAtIdx(i);
        const y = BASE_BOTTOM_Y + (topY - BASE_BOTTOM_Y) * ty;
        positions.push(x, y, z);
        uvs.push(i / segs, ty);
        const col = getGeologicalColor(x, y, z, 0);
        colors.push(col.r, col.g, col.b);
      }
    }
    for (let iy = 0; iy < yRows; iy++) {
      for (let i = 0; i < segs; i++) {
        const a = startIdx + iy * (segs + 1) + i;
        const b = a + 1;
        const c = a + (segs + 1);
        const d = c + 1;
        if (reverseWinding) indices.push(a, b, c, b, d, c);
        else indices.push(a, c, b, b, c, d);
      }
    }
  };

  addCutawaySkirt((ix) => ({ x: -half + ix * step, z: half, topY: elevGrid[segs][ix] }), true);
  addCutawaySkirt((ix) => ({ x: -half + ix * step, z: -half, topY: elevGrid[0][ix] }), false);
  addCutawaySkirt((iz) => ({ x: half, z: -half + iz * step, topY: elevGrid[iz][segs] }), false);
  addCutawaySkirt((iz) => ({ x: -half, z: -half + iz * step, topY: elevGrid[iz][0] }), true);

  const bIdx = positions.length / 3;
  const bCol = new THREE.Color(0x111722);
  [
    [-half, BASE_BOTTOM_Y, -half],
    [half, BASE_BOTTOM_Y, -half],
    [half, BASE_BOTTOM_Y, half],
    [-half, BASE_BOTTOM_Y, half],
  ].forEach(([bx, by, bz], k) => {
    positions.push(bx, by, bz);
    uvs.push(k % 2, k >= 2 ? 1 : 0);
    colors.push(bCol.r, bCol.g, bCol.b);
  });
  indices.push(bIdx, bIdx + 1, bIdx + 2, bIdx, bIdx + 2, bIdx + 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const terrainMesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: rockPbr.map,
      normalMap: rockPbr.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: rockPbr.roughnessMap,
      roughness: 0.9,
      metalness: 0.08,
    })
  );
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  group.add(terrainMesh);

  // Scatter 64 organic sculpted blast rock boulders & glossy coal face chunks along benches
  const rockGeo = createFacetedRockGeometry(1.1, 1, 3.1, 0.72);
  const coalGeo = createFacetedRockGeometry(1.25, 1, 7.7, 0.65);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x5c4b3f,
    normalMap: rockPbr.normalMap,
    roughness: 0.88,
    flatShading: true,
  });
  const coalMat = new THREE.MeshStandardMaterial({
    color: 0x0d121b,
    normalMap: rockPbr.normalMap,
    roughness: 0.42,
    metalness: 0.35,
    flatShading: true,
  });

  for (let i = 0; i < 64; i++) {
    const angle = i * 2.39996; // golden angle spiral around pit benches
    const rad = 12 + (i % 7) * 9.5;
    const rx = Math.cos(angle) * rad;
    const rz = Math.sin(angle) * rad;
    const ry = getPitElevation(rx, rz);
    const isCoal = ry < 0.5;
    const bMesh = new THREE.Mesh(isCoal ? coalGeo : rockGeo, isCoal ? coalMat : rockMat);
    const s = 0.75 + ((i * 37) % 10) * 0.14;
    bMesh.scale.set(s * 1.2, s * 0.85, s);
    bMesh.rotation.set(i * 0.5, i * 1.1, i * 0.3);
    bMesh.position.set(rx, ry + s * 0.25, rz);
    bMesh.castShadow = true;
    bMesh.receiveShadow = true;
    group.add(bMesh);
  }

  return group;
}

/**
 * Multi-deck Subterranean Coal Drift Gallery Complex:
 * Carved steel-ribbed arched coal chamber with upper seam haulage + lower deep seam crosscut + ventilation ducting.
 */
export function createUndergroundDriftGallery() {
  const g = new THREE.Group();
  const baseY = getPitElevation(-6, 34) - 0.15;
  g.position.set(-6, baseY, 34);

  const steelRibMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.38, metalness: 0.78 });
  const coalWallMat = new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.46, metalness: 0.32, flatShading: true });
  const ventDuctMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.38, metalness: 0.25 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
  const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const meshWireMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55, wireframe: true });

  // Massive Concrete Haulage Floor Slab (32m long x 12.5m wide)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(34, 0.55, 13.5), floorMat);
  deck.position.set(0, 0.25, 0);
  g.add(deck);

  // Rear Carved Jagged Anthracite Coal Rib Wall + Steel Arched Roof Mesh Liner
  const backCoalRib = new THREE.Mesh(new THREE.BoxGeometry(34, 6.2, 1.8), coalWallMat);
  backCoalRib.position.set(0, 3.1, 6.6);
  g.add(backCoalRib);

  const wireRoof = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 34, 18, 6, true, 0, Math.PI), meshWireMat);
  wireRoof.rotation.z = Math.PI / 2;
  wireRoof.rotation.x = Math.PI;
  wireRoof.scale.set(1, 0.88, 0.92);
  wireRoof.position.set(0, 3.6, 0);
  g.add(wireRoof);

  // 11 Heavy Horseshoe Steel Arch Rib Supports + Work Lights + Cable Trays
  for (let i = -5; i <= 5; i++) {
    const xPos = i * 3.1;
    const rib = new THREE.Group();
    rib.position.set(xPos, 0.4, 0);

    const colF = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.6, 0.36), steelRibMat);
    colF.position.set(0, 2.3, -6.1);
    const colB = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.6, 0.36), steelRibMat);
    colB.position.set(0, 2.3, 5.7);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 12.2), steelRibMat);
    crown.position.set(0, 4.8, -0.2);

    const braceL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.5, 0.24), steelRibMat);
    braceL.position.set(0, 4.1, -5.3);
    braceL.rotation.x = Math.PI / 4;
    const braceR = braceL.clone();
    braceR.position.z = 4.9;
    braceR.rotation.x = -Math.PI / 4;

    rib.add(colF, colB, crown, braceL, braceR);
    g.add(rib);

    if (i % 2 === 0) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.3), lampBulbMat);
      lamp.position.set(xPos, 4.48, 0);
      g.add(lamp);
    }
  }

  // Twin Overhead Pressurized Orange Ventilation Air Ducts with Flanges
  [-3.2, 3.6].forEach((dz) => {
    const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 33.2, 18), ventDuctMat);
    duct.rotation.z = Math.PI / 2;
    duct.position.set(0, 3.85, dz);
    g.add(duct);
    for (let x = -15; x <= 15; x += 3) {
      const flange = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 8, 18), steelRibMat);
      flange.rotation.y = Math.PI / 2;
      flange.position.set(x, 3.85, dz);
      g.add(flange);
    }
  });

  // Glowing Amber & Cyan High-Pressure Utility Conduits running along tunnel rib wall
  const pipeCyan = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 33, 12),
    new THREE.MeshBasicMaterial({ color: 0x06b6d4 })
  );
  pipeCyan.rotation.z = Math.PI / 2;
  pipeCyan.position.set(0, 2.2, 5.3);
  const pipeAmber = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 33, 12),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b })
  );
  pipeAmber.rotation.z = Math.PI / 2;
  pipeAmber.position.set(0, 2.75, 5.3);
  g.add(pipeCyan, pipeAmber);

  // Switchable Overburden Geological Cap
  const overburdenCap = new THREE.Mesh(
    new THREE.BoxGeometry(34.6, 1.1, 13.8),
    new THREE.MeshStandardMaterial({
      color: 0x2d241e,
      roughness: 0.92,
      transparent: true,
      opacity: 0.34,
    })
  );
  overburdenCap.position.set(0, 5.75, 0);
  g.add(overburdenCap);

  return { group: g, overburdenCap };
}
