import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Box,
  Compass,
  Droplets,
  Factory,
  Flame,
  Layers,
  Maximize2,
  RotateCcw,
  ShieldCheck,
  Wind,
} from 'lucide-react';
import { unityBridge } from './unityBridge';

const VIEW_MODES = [
  { id: 'overview', label: 'Panoramic Site', icon: Box },
  { id: 'blueprint', label: 'Top Site Plan', icon: Layers },
  { id: 'portal', label: 'Entry Portal', icon: ShieldCheck },
  { id: 'extraction', label: 'Extraction Pit', icon: Flame },
  { id: 'conveyor', label: 'Crusher & Belt', icon: Factory },
  { id: 'deep', label: 'Dewatering Sump', icon: Droplets },
  { id: 'ventilation', label: 'Fan & Substation', icon: Wind },
];

// Expanded 44m x 44m multi-bench open-pit + adit mining terrain elevation
function getPitElevation(x, z) {
  // Primary deep extraction bowl centered near (2.5, 2.5)
  const dx1 = x - 2.5;
  const dz1 = z - 2.5;
  let d = Math.hypot(dx1, dz1);

  // Secondary deep dewatering pocket near (8.5, -5.5)
  const dSump = Math.hypot(x - 8.5, z + 5.5);
  d = Math.min(d, dSump * 1.18 + 1.6);

  // Subtle geological ridge & natural rock roughness
  const ridge = Math.sin(x * 0.24 - z * 0.19) * 0.55;
  const microBump =
    Math.sin(x * 0.65) * Math.cos(z * 0.6) * 0.12 +
    Math.sin(x * 1.55 + z * 1.3) * 0.05;
  const dist = d + ridge;

  const smooth = (edge0, edge1, val) => {
    const t = Math.max(0, Math.min(1, (val - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };

  // 5 realistic stepped mining benches from -3.1m pit floor up to +6.4m surface rim
  let y = -3.1;
  y += smooth(3.0, 4.4, dist) * 1.85;
  y += smooth(6.2, 7.8, dist) * 1.9;
  y += smooth(9.6, 11.4, dist) * 1.9;
  y += smooth(13.2, 15.0, dist) * 1.95;
  y += smooth(16.6, 18.6, dist) * 1.85;

  // Flatten service pads along NW portal apron, SW crusher yard, & East fan substation yard
  const portalPad = smooth(4.5, 2.0, Math.hypot(x + 12.5, z + 13.5));
  const crusherPad = smooth(4.8, 2.2, Math.hypot(x + 15.5, z - 12.5));
  const utilityPad = smooth(5.2, 2.5, Math.hypot(x - 16.0, z - 12.5));
  const rimY = 6.35;
  y = y * (1 - portalPad * 0.55) + rimY * (portalPad * 0.55);
  y = y * (1 - crusherPad * 0.65) + rimY * (crusherPad * 0.65);
  y = y * (1 - utilityPad * 0.7) + rimY * (utilityPad * 0.7);

  return y + microBump * (1 - Math.max(crusherPad, utilityPad) * 0.7);
}

// Crisp geological strata coloring (overburden -> clay -> sandstone -> shale -> glossy coal seam -> bedrock)
function getGeologicalColor(x, y, z, normalY) {
  const c = new THREE.Color();
  const grain = (Math.sin(x * 2.9 + z * 2.4 + y * 4.8) * 0.5 + 0.5) * 0.06 - 0.03;

  // Flat bench haul roads & pads vs steep cutaway bench faces
  if (normalY > 0.88) {
    if (y > 5.7) {
      // Surface rim slate-gravel & weathered scrub
      c.setRGB(0.32 + grain, 0.37 + grain, 0.42 + grain);
      return c;
    }
    if (y < -2.35) {
      // Deep anthracite seam bench floor
      c.setRGB(0.14 + grain * 0.5, 0.16 + grain * 0.5, 0.19 + grain * 0.5);
      return c;
    }
    // Crushed haul-road aggregate terrace
    c.setRGB(0.49 + grain, 0.42 + grain, 0.36 + grain);
    return c;
  }

  if (y >= 5.2) c.setRGB(0.34 + grain, 0.39 + grain, 0.44 + grain);
  else if (y >= 3.3) c.setRGB(0.58 + grain, 0.35 + grain, 0.24 + grain); // Iron-rich overburden clay
  else if (y >= 1.45) c.setRGB(0.74 + grain, 0.58 + grain, 0.41 + grain); // Sandstone seam
  else if (y >= -0.35) c.setRGB(0.46 + grain, 0.29 + grain, 0.22 + grain); // Shale band
  else if (y >= -2.1) c.setRGB(0.11 + grain * 0.4, 0.12 + grain * 0.4, 0.15 + grain * 0.4); // Primary Coal Seam
  else if (y >= -4.2) c.setRGB(0.51 + grain, 0.35 + grain, 0.26 + grain);
  else if (y >= -5.6) c.setRGB(0.66 + grain, 0.52 + grain, 0.37 + grain);
  else c.setRGB(0.22 + grain, 0.25 + grain, 0.30 + grain); // Deep Granite Bedrock
  return c;
}

// High-resolution procedural rock micro-bump texture for 4K close-up crispness
function createProceduralRockMaps(maxAnisotropy = 4) {
  const size = 512;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const ctx = bumpCanvas.getContext('2d');
  const img = ctx.createImageData(size, size);

  for (let i = 0; i < img.data.length; i += 4) {
    const idx = i / 4;
    const x = idx % size;
    const y = Math.floor(idx / size);
    const strata = Math.sin((y / size) * Math.PI * 16 + Math.sin(x * 0.08) * 2.0) * 28;
    const grit = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) * 48;
    const val = Math.max(0, Math.min(255, Math.floor(128 + strata + grit - 24)));
    img.data[i] = val;
    img.data[i + 1] = val;
    img.data[i + 2] = val;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(14, 14);
  bumpTex.anisotropy = maxAnisotropy;
  return bumpTex;
}

function createGeologicalCutawayMesh(bumpTex) {
  const half = 22; // 44m x 44m site (3.4x larger footprint than earlier 24m)
  const segs = 168; // ~56,400 ultra-crisp triangles
  const step = (half * 2) / segs;
  const baseBottomY = -6.8;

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

  // Thick geological cross-section cutaway skirts on all 4 sides
  const yRows = 36;
  const addCutawaySkirt = (getPointAtIdx, reverseWinding) => {
    const startIdx = positions.length / 3;
    for (let iy = 0; iy <= yRows; iy++) {
      const ty = iy / yRows;
      for (let i = 0; i <= segs; i++) {
        const { x, z, topY } = getPointAtIdx(i);
        const y = baseBottomY + (topY - baseBottomY) * ty;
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
  const bCol = new THREE.Color(0x181e28);
  [
    [-half, baseBottomY, -half],
    [half, baseBottomY, -half],
    [half, baseBottomY, half],
    [-half, baseBottomY, half],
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

  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: bumpTex,
      bumpScale: 0.14,
      roughness: 0.86,
      metalness: 0.08,
    })
  );
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

function createHaulTruckMesh() {
  const g = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32, metalness: 0.38 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.6 });
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.9 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.28, 0.84), darkMat);
  chassis.position.y = 0.28;
  g.add(chassis);

  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.48, 0.92), yellowMat);
  bed.position.set(-0.2, 0.64, 0);
  g.add(bed);

  const coal = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 1), coalMat);
  coal.scale.set(1.1, 0.45, 0.85);
  coal.position.set(-0.22, 0.9, 0);
  g.add(coal);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.68), yellowMat);
  cab.position.set(0.56, 0.62, 0);
  g.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.56), glassMat);
  windshield.position.set(0.79, 0.7, 0);
  g.add(windshield);

  // Twin headlights
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  [-0.24, 0.24].forEach((hz) => {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), headMat);
    hl.position.set(0.78, 0.36, hz);
    g.add(hl);
  });

  const wheelGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.2, 16);
  [
    [-0.44, 0.26, 0.46],
    [-0.44, 0.26, -0.46],
    [0.44, 0.26, 0.46],
    [0.44, 0.26, -0.46],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, darkMat);
    w.rotation.x = Math.PI / 2;
    w.position.set(wx, wy, wz);
    g.add(w);
  });
  return g;
}

function createExcavatorMesh() {
  const g = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.4 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.2, metalness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.65 });

  const trackL = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.28, 0.26), darkMat);
  trackL.position.set(0, 0.14, 0.34);
  const trackR = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.28, 0.26), darkMat);
  trackR.position.set(0, 0.14, -0.34);
  g.add(trackL, trackR);

  const house = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.48, 0.8), yellowMat);
  house.position.set(-0.1, 0.5, 0);
  g.add(house);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.44, 0.38), glassMat);
  cab.position.set(0.16, 0.78, 0.18);
  g.add(cab);

  const armGroup = new THREE.Group();
  armGroup.position.set(0.32, 0.54, -0.05);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.16, 0.16), yellowMat);
  boom.position.set(0.42, 0.38, 0);
  boom.rotation.z = 0.65;
  armGroup.add(boom);

  const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 8), chromeMat);
  piston.position.set(0.22, 0.32, 0.12);
  piston.rotation.z = 0.55;
  armGroup.add(piston);

  const stick = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 0.14), yellowMat);
  stick.position.set(0.92, 0.42, 0);
  stick.rotation.z = -1.08;
  armGroup.add(stick);

  const bucket = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.32), darkMat);
  bucket.position.set(1.08, 0.04, 0);
  armGroup.add(bucket);

  g.add(armGroup);
  g.userData.armGroup = armGroup;
  return g;
}

// Underground Tunnel Adit Portal + Ore Rail + RFID Security Gate (ZONE-A)
function createPortalAditMesh() {
  const g = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8, metalness: 0.15 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.65 });
  const cautionMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 });
  const tunnelDarkMat = new THREE.MeshBasicMaterial({ color: 0x05080f });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  // Outer arch housing
  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.2, 2.2), concreteMat);
  leftPillar.position.set(-1.35, 1.1, 0);
  const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.2, 2.2), concreteMat);
  rightPillar.position.set(1.35, 1.1, 0);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.55, 2.4), concreteMat);
  lintel.position.set(0, 2.35, 0);
  const cautionBeam = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 0.15), cautionMat);
  cautionBeam.position.set(0, 2.02, 1.18);
  const voidBox = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.0, 1.9), tunnelDarkMat);
  voidBox.position.set(0, 1.0, 0.05);
  g.add(leftPillar, rightPillar, lintel, cautionBeam, voidBox);

  // Portal ceiling floodlights
  [-0.65, 0, 0.65].forEach((lx) => {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), lightMat);
    bulb.position.set(lx, 1.88, 1.05);
    g.add(bulb);
  });

  // Steel narrow-gauge ore rail tracks exiting portal
  [-0.52, 0.52].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 4.6), steelMat);
    rail.position.set(rx, 0.04, 2.1);
    g.add(rail);
  });
  for (let i = 0; i < 8; i++) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 0.14), steelMat);
    tie.position.set(0, 0.02, 0.3 + i * 0.55);
    g.add(tie);
  }

  // Coal Ore Rail Cart on track
  const cart = new THREE.Group();
  const tub = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.58, 1.45), steelMat);
  tub.position.y = 0.42;
  const load = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.25, 1.25), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 }));
  load.position.y = 0.72;
  cart.add(tub, load);
  cart.position.set(0, 0.05, 2.35);
  g.add(cart);

  // RFID Security Checkpoint Turnstile & Booth next to portal
  const booth = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.65, 1.1), steelMat);
  booth.position.set(2.55, 0.82, 1.7);
  const rfidScreen = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.08), new THREE.MeshBasicMaterial({ color: 0x06b6d4 }));
  rfidScreen.position.set(2.55, 1.2, 2.26);
  g.add(booth, rfidScreen);

  return g;
}

// Inclined Conveyor Belt + Primary Crusher Plant + Coal Stockpiles (ZONE-C)
function createConveyorAndCrusher() {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.65 });
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5, metalness: 0.55 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.3 });
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x090d14, roughness: 0.88 });

  // Crusher Tower at rim [-16, 13]
  const startPt = new THREE.Vector3(-4.5, getPitElevation(-4.5, 4.5) + 0.6, 4.5);
  const endPt = new THREE.Vector3(-15.5, getPitElevation(-15.5, 13.0) + 2.9, 13.0);
  const beltDir = new THREE.Vector3().subVectors(endPt, startPt);
  const length = beltDir.length();
  const midPt = new THREE.Vector3().addVectors(startPt, endPt).multiplyScalar(0.5);

  const beltFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, length), steelMat);
  beltFrame.position.copy(midPt);
  beltFrame.lookAt(endPt);
  const beltTrack = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, length - 0.1), beltMat);
  beltTrack.position.copy(midPt).add(new THREE.Vector3(0, 0.14, 0));
  beltTrack.lookAt(endPt.clone().add(new THREE.Vector3(0, 0.14, 0)));
  g.add(beltFrame, beltTrack);

  // Support stanchions along the incline
  for (let t = 0.2; t <= 0.85; t += 0.22) {
    const p = new THREE.Vector3().lerpVectors(startPt, endPt, t);
    const groundY = getPitElevation(p.x, p.z);
    const h = Math.max(0.5, p.y - groundY);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, h, 0.24), trussMat);
    post.position.set(p.x, groundY + h * 0.5, p.z);
    g.add(post);
  }

  // Primary Crusher & Screening Building at endPt
  const groundEnd = getPitElevation(endPt.x, endPt.z);
  const tower = new THREE.Group();
  tower.position.set(endPt.x, groundEnd, endPt.z);
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 3.0), steelMat);
  body.position.y = 1.8;
  const hopper = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 0.45, 1.4, 4), roofMat);
  hopper.position.y = 4.1;
  hopper.rotation.y = Math.PI / 4;
  tower.add(body, hopper);
  g.add(tower);

  // Coal stockpiles next to crusher
  [
    { x: endPt.x + 3.2, z: endPt.z + 2.4, r: 2.1, h: 1.8 },
    { x: endPt.x - 1.5, z: endPt.z + 3.6, r: 1.6, h: 1.4 },
  ].forEach((s) => {
    const sy = getPitElevation(s.x, s.z);
    const pile = new THREE.Mesh(new THREE.ConeGeometry(s.r, s.h, 16), coalMat);
    pile.position.set(s.x, sy + s.h * 0.45, s.z);
    g.add(pile);
  });

  // Animated coal chunks moving along conveyor belt
  const lumps = [];
  for (let i = 0; i < 14; i++) {
    const lump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), coalMat);
    g.add(lump);
    lumps.push({ mesh: lump, offset: i / 14 });
  }

  return { group: g, startPt, endPt, lumps };
}

// Industrial Ventilation Fan House with Rotating 6-Blade Rotor
function createVentFanStation(fanId, zoneId, x, z) {
  const y = getPitElevation(x, z);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.userData = { type: 'FAN', fanId, zoneId };

  const housingMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.65 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0891b2, roughness: 0.35, metalness: 0.45 });
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.8 });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.35, 1.7), housingMat);
  plinth.position.y = 0.175;
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 1.35, 20, 1, true), trimMat);
  shroud.material.side = THREE.DoubleSide;
  shroud.rotation.z = Math.PI / 2;
  shroud.position.y = 1.05;
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.9, 16), housingMat);
  stack.position.set(-0.55, 1.35, 0);
  g.add(plinth, shroud, stack);

  // Spinning turbine rotor group
  const rotorGroup = new THREE.Group();
  rotorGroup.position.set(0.62, 1.05, 0);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.22, 12), bladeMat);
  hub.rotation.z = Math.PI / 2;
  rotorGroup.add(hub);
  for (let b = 0; b < 6; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.16), bladeMat);
    const angle = (b / 6) * Math.PI * 2;
    blade.position.set(0, Math.cos(angle) * 0.34, Math.sin(angle) * 0.34);
    blade.rotation.x = angle;
    blade.rotation.y = 0.35;
    rotorGroup.add(blade);
  }
  g.add(rotorGroup);

  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x16a34a });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), beaconMat);
  beacon.position.set(0, 1.92, 0);
  g.add(beacon);

  return { group: g, rotorGroup, beaconMat, zoneId };
}

// Control Substation, Operations Cabin, & Radio Telemetry Mast (ZONE-E Utility Yard)
function createUtilitySubstationYard(x, z) {
  const g = new THREE.Group();
  const baseY = getPitElevation(x, z);
  g.position.set(x, baseY, z);

  const padMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 });
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });

  // Concrete pad
  const pad = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.22, 5.4), padMat);
  pad.position.y = 0.11;
  g.add(pad);

  // Operations Control Cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.55, 2.0), cabinMat);
  cabin.position.set(-1.3, 0.98, -1.0);
  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.2, 2.15), accentMat);
  roofTrim.position.set(-1.3, 1.82, -1.0);
  g.add(cabin, roofTrim);

  // Twin High-Voltage Step-Down Transformers
  [1.2, 2.4].forEach((tx) => {
    const xfmr = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.25, 1.1), metalMat);
    xfmr.position.set(tx, 0.84, 1.05);
    const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.45, 8), bollardMat);
    fin.position.set(tx, 1.65, 1.05);
    g.add(xfmr, fin);
  });

  // Safety Bollards around transformers
  [0.6, 1.8, 3.0].forEach((bx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.65, 8), bollardMat);
    post.position.set(bx, 0.54, 2.2);
    g.add(post);
  });

  // Communications / Sensor Telemetry Antenna Mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, 4.2, 8), metalMat);
  mast.position.set(-2.6, 2.3, 1.6);
  const dish = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.25, 12), accentMat);
  dish.position.set(-2.4, 3.7, 1.6);
  dish.rotation.z = -Math.PI / 3;
  const mastBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
  mastBeacon.position.set(-2.6, 4.45, 1.6);
  g.add(mast, dish, mastBeacon);

  return g;
}

// Hard-hat Worker Mesh (Helmet + Hi-Vis Jacket + Boots)
function createWorkerMesh(workerId, zoneId, x, z) {
  const y = getPitElevation(x, z);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.userData = { type: 'WORKER', workerId, zoneId };

  const legsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 });

  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.45, 10), legsMat);
  legs.position.y = 0.225;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.48, 10), vestMat);
  torso.position.y = 0.68;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), new THREE.MeshStandardMaterial({ color: 0xfdba74 }));
  head.position.y = 1.05;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), helmetMat);
  helmet.position.y = 1.09;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
  lamp.position.set(0, 1.13, 0.14);

  g.add(legs, torso, head, helmet, lamp);
  return g;
}

export default function UnityTwinCanvas({
  sensors = [],
  zones = [],
  workers = [],
  selectedSensorId,
  isolateZoneId = 'ALL',
  layers = {
    showSensors: true,
    showLabels: true,
    showWorkers: true,
    showVehicles: true,
    showVentilation: true,
    showWarnings: true,
  },
  cameraPreset = 'overview',
  onCameraPresetChange,
  onSelectSensor,
  onSelectWorker,
  onSelectFan,
  onSelectZone,
  viewportRef,
  compactPreview = false,
  wideViewport = false,
}) {
  const internalRef = useRef(null);
  const containerRef = viewportRef || internalRef;
  const threeMountRef = useRef(null);
  const unityCanvasRef = useRef(null);

  const [unityState, setUnityState] = useState('checking');
  const [useUnityWebGLView, setUseUnityWebGLView] = useState(false);
  const [projectedPins, setProjectedPins] = useState([]);

  const zonesRef = useRef(zones);
  zonesRef.current = zones;

  const threeStateRef = useRef({
    scene: null,
    camera: null,
    renderer: null,
    animFrameId: null,
    isDragging: false,
    dragButton: 0,
    prevMouse: { x: 0, y: 0 },
    spherical: { radius: 64, phi: 0.98, theta: 0.78 },
    target: new THREE.Vector3(0, 0.4, 0),
    sensorMeshes: new Map(),
    workerMeshes: null,
    beaconGroup: null,
    fanObjects: [],
    vehiclesGroup: null,
    telemetryGroup: null,
    vehicleObjects: [],
    conveyorAnim: null,
    dustPoints: null,
    pinAnchors: [],
    interactiveObjects: [],
    raycaster: new THREE.Raycaster(),
    mouse: new THREE.Vector2(),
    selectedMarker: null,
  });

  const buildBase = import.meta.env.VITE_UNITY_BUILD_PATH || '/unity-webgl';

  const loadUnityWebGL = useCallback(async () => {
    try {
      const loaderUrl = `${buildBase}/Build/UnityWebGL.loader.js`;
      const probe = await fetch(loaderUrl, { method: 'HEAD' });
      if (!probe.ok || probe.headers.get('content-type')?.includes('text/html')) {
        setUnityState('fallback');
        return;
      }
      setUnityState('loading');
      const scriptEl = document.createElement('script');
      scriptEl.src = loaderUrl;
      scriptEl.async = true;
      scriptEl.onload = async () => {
        if (typeof window.createUnityInstance !== 'function' || !unityCanvasRef.current) {
          setUnityState('fallback');
          return;
        }
        try {
          const instance = await window.createUnityInstance(unityCanvasRef.current, {
            dataUrl: `${buildBase}/Build/UnityWebGL.data`,
            frameworkUrl: `${buildBase}/Build/UnityWebGL.framework.js`,
            codeUrl: `${buildBase}/Build/UnityWebGL.wasm`,
            streamingAssetsUrl: `${buildBase}/StreamingAssets`,
            companyName: 'MineTwin',
            productName: 'CoalMineDigitalTwin',
            productVersion: '1.0.0',
          });
          unityBridge.setUnityInstance(instance);
          setUnityState('ready');
          setUseUnityWebGLView(true);
          unityBridge.syncState({ sensors, zones, workers });
        } catch {
          setUnityState('fallback');
        }
      };
      scriptEl.onerror = () => setUnityState('fallback');
      document.body.appendChild(scriptEl);
    } catch {
      setUnityState('fallback');
    }
  }, [buildBase]);

  useEffect(() => {
    loadUnityWebGL();
  }, [loadUnityWebGL]);

  useEffect(() => {
    if (unityState === 'ready') {
      unityBridge.updateSensorData(sensors);
      unityBridge.updateWorkerData(workers);
      zones.forEach((z) => unityBridge.updateFanStatus(z));
      unityBridge.setVisualizationLayers({ ...layers, isolateZoneId });
    }
  }, [unityState, sensors, zones, workers, layers, isolateZoneId]);

  useEffect(() => {
    const unsub = unityBridge.subscribe((evt) => {
      if (evt.type === 'SENSOR_SELECTED' && evt.payload?.sensorId) onSelectSensor?.(evt.payload.sensorId);
      else if (evt.type === 'WORKER_SELECTED' && evt.payload?.workerId) onSelectWorker?.(evt.payload.workerId);
      else if (evt.type === 'FAN_SELECTED' && evt.payload?.fanId) onSelectFan?.(evt.payload.fanId, evt.payload.zoneId);
      else if (evt.type === 'ZONE_SELECTED' && evt.payload?.zoneId) onSelectZone?.(evt.payload.zoneId);
    });
    return unsub;
  }, [onSelectSensor, onSelectWorker, onSelectFan, onSelectZone]);

  useEffect(() => {
    if (unityState === 'ready') {
      if (cameraPreset === 'overview') unityBridge.resetCamera();
      else unityBridge.setViewMode(cameraPreset);
    }
    const s = threeStateRef.current;
    if (!s.camera) return;
    if (cameraPreset === 'overview') {
      s.spherical = { radius: 64, phi: 0.98, theta: 0.78 };
      s.target.set(0, 0.4, 0);
    } else if (cameraPreset === 'blueprint') {
      s.spherical = { radius: 66, phi: 0.08, theta: 0 };
      s.target.set(0, 0, 0);
    } else if (cameraPreset === 'portal') {
      s.spherical = { radius: 22, phi: 1.02, theta: -0.55 };
      s.target.set(-12.5, 5.8, -12.5);
    } else if (cameraPreset === 'extraction') {
      s.spherical = { radius: 26, phi: 1.05, theta: 0.85 };
      s.target.set(3.0, -1.8, 3.0);
    } else if (cameraPreset === 'conveyor') {
      s.spherical = { radius: 28, phi: 1.0, theta: 0.35 };
      s.target.set(-11.0, 4.0, 9.0);
    } else if (cameraPreset === 'deep') {
      s.spherical = { radius: 22, phi: 1.06, theta: 1.15 };
      s.target.set(8.5, -1.5, -5.5);
    } else if (cameraPreset === 'ventilation') {
      s.spherical = { radius: 24, phi: 0.98, theta: 0.55 };
      s.target.set(14.5, 6.2, 12.0);
    }
  }, [cameraPreset, unityState]);

  useEffect(() => {
    const mount = threeMountRef.current;
    if (!mount) return;

    const width = mount.clientWidth || 1000;
    const height = mount.clientHeight || (compactPreview ? 360 : 720);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);
    scene.fog = new THREE.FogExp2(0x0b1220, 0.0068);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.5, 340);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    mount.appendChild(renderer.domElement);

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 4);
    const shadowSize = Math.min(4096, renderer.capabilities.maxTextureSize || 2048);
    const bumpTex = createProceduralRockMaps(maxAniso);

    const s = threeStateRef.current;
    s.scene = scene;
    s.camera = camera;
    s.renderer = renderer;
    s.interactiveObjects = [];
    s.sensorMeshes.clear();
    s.vehicleObjects = [];
    s.fanObjects = [];
    s.pinAnchors = [];

    // Expansive Engineering Reference Grid beneath cutaway
    const grid = new THREE.GridHelper(110, 55, 0x253549, 0x162132);
    grid.position.y = -6.85;
    scene.add(grid);

    // 4K Geological Cutaway Terrain Mesh
    scene.add(createGeologicalCutawayMesh(bumpTex));

    // Place 1: Entry Portal Adit & RFID Gate (ZONE-A NW Rim)
    const portal = createPortalAditMesh();
    const portalY = getPitElevation(-12.5, -13.5);
    portal.position.set(-12.5, portalY, -13.5);
    portal.rotation.y = Math.PI * 0.25;
    portal.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    portal.userData = { type: 'ZONE', zoneId: 'ZONE-A' };
    scene.add(portal);
    s.interactiveObjects.push(portal);

    // Place 2: Inclined Conveyor & Crusher Plant + Stockpiles (ZONE-C)
    const conv = createConveyorAndCrusher();
    conv.group.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    scene.add(conv.group);
    s.conveyorAnim = conv;

    // Place 3: Deep Dewatering Water Basin & Pump Station (ZONE-D)
    const sumpY = getPitElevation(8.5, -5.5);
    const waterMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 2.9, 0.28, 32),
      new THREE.MeshStandardMaterial({
        color: 0x0e7490,
        roughness: 0.12,
        metalness: 0.45,
        transparent: true,
        opacity: 0.86,
      })
    );
    waterMesh.position.set(8.5, sumpY + 0.14, -5.5);
    waterMesh.userData = { type: 'ZONE', zoneId: 'ZONE-D' };
    scene.add(waterMesh);
    s.interactiveObjects.push(waterMesh);

    // Dewatering Pump Skid & Pipeline ascending bench
    const pumpHouse = new THREE.Group();
    const pY = getPitElevation(11.4, -4.6);
    pumpHouse.position.set(11.4, pY, -4.6);
    const pumpSkid = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.85, 1.0),
      new THREE.MeshStandardMaterial({ color: 0x0891b2, roughness: 0.4, metalness: 0.5 })
    );
    pumpSkid.position.y = 0.42;
    pumpHouse.add(pumpSkid);
    scene.add(pumpHouse);

    // Place 4: Surface Utility Substation, Control Cabin & Comms Tower (ZONE-E East Rim)
    const substation = createUtilitySubstationYard(15.5, 12.0);
    substation.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    substation.userData = { type: 'ZONE', zoneId: 'ZONE-E' };
    scene.add(substation);
    s.interactiveObjects.push(substation);

    // Light Towers at Extraction Pit & Rim Safety Bollards
    const lightTowerCoords = [
      { x: -1.5, z: -3.5 },
      { x: 6.5, z: 7.0 },
    ];
    lightTowerCoords.forEach((lt) => {
      const ly = getPitElevation(lt.x, lt.z);
      const ltGroup = new THREE.Group();
      ltGroup.position.set(lt.x, ly, lt.z);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.12, 3.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7 })
      );
      pole.position.y = 1.6;
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.25, 0.25),
        new THREE.MeshBasicMaterial({ color: 0xfef9c3 })
      );
      head.position.y = 3.25;
      ltGroup.add(pole, head);
      scene.add(ltGroup);
    });

    // Heavy Mining Vehicles across expanded benches
    const vehiclesGroup = new THREE.Group();
    scene.add(vehiclesGroup);
    s.vehiclesGroup = vehiclesGroup;

    const vehiclePlacements = [
      { id: 'EQ-EX-01', type: 'excavator', x: -14.0, z: -5.0, rotY: -0.4, zoneId: 'ZONE-A', sensorId: 'SENSOR-001' },
      { id: 'EQ-TR-02', type: 'truck', x: -6.8, z: 1.5, rotY: 0.45, zoneId: 'ZONE-C', sensorId: 'SENSOR-006' },
      { id: 'EQ-EX-03', type: 'excavator', x: -2.2, z: -7.2, rotY: -1.1, zoneId: 'ZONE-C', sensorId: 'SENSOR-008' },
      { id: 'EQ-TR-04', type: 'truck', x: 7.0, z: -13.5, rotY: 2.3, zoneId: 'ZONE-A', sensorId: 'SENSOR-002' },
      { id: 'EQ-EX-05', type: 'excavator', x: 2.2, z: 3.4, rotY: 0.8, zoneId: 'ZONE-B', sensorId: 'SENSOR-003' },
      { id: 'EQ-TR-06', type: 'truck', x: 5.5, z: 10.5, rotY: -0.6, zoneId: 'ZONE-B', sensorId: 'SENSOR-004' },
      { id: 'EQ-TR-07', type: 'truck', x: 12.5, z: 1.5, rotY: 1.7, zoneId: 'ZONE-D', sensorId: 'SENSOR-009' },
      { id: 'EQ-EX-08', type: 'excavator', x: 1.6, z: 11.2, rotY: -2.1, zoneId: 'ZONE-D', sensorId: 'SENSOR-010' },
      { id: 'EQ-EX-09', type: 'excavator', x: -9.5, z: 8.0, rotY: 0.5, zoneId: 'ZONE-C', sensorId: 'SENSOR-007' },
      { id: 'EQ-TR-10', type: 'truck', x: 16.5, z: -11.5, rotY: 2.8, zoneId: 'ZONE-E', sensorId: 'SENSOR-013' },
    ];

    vehiclePlacements.forEach((vp) => {
      const y = getPitElevation(vp.x, vp.z);
      const mesh = vp.type === 'excavator' ? createExcavatorMesh() : createHaulTruckMesh();
      mesh.position.set(vp.x, y, vp.z);
      mesh.rotation.y = vp.rotY;
      mesh.scale.setScalar(1.12);
      mesh.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      mesh.userData = { type: 'ZONE', zoneId: vp.zoneId, sensorId: vp.sensorId };
      vehiclesGroup.add(mesh);
      s.interactiveObjects.push(mesh);
      s.vehicleObjects.push({ mesh, basePos: new THREE.Vector3(vp.x, y, vp.z), spec: vp });
    });

    // All 5 Zone Exhaust Ventilation Fan Stations with spinning rotors
    const beaconGroup = new THREE.Group();
    scene.add(beaconGroup);
    s.beaconGroup = beaconGroup;
    [
      { id: 'FAN-ZONE-A', x: -7.5, z: -16.5, zoneId: 'ZONE-A' },
      { id: 'FAN-ZONE-B', x: 11.5, z: 7.0, zoneId: 'ZONE-B' },
      { id: 'FAN-ZONE-C', x: -12.0, z: 7.5, zoneId: 'ZONE-C' },
      { id: 'FAN-ZONE-D', x: 14.0, z: -7.5, zoneId: 'ZONE-D' },
      { id: 'FAN-ZONE-E', x: 11.2, z: 14.5, zoneId: 'ZONE-E' },
    ].forEach((b) => {
      const fanObj = createVentFanStation(b.id, b.zoneId, b.x, b.z);
      fanObj.group.traverse((c) => {
        if (c.isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      beaconGroup.add(fanObj.group);
      s.interactiveObjects.push(fanObj.group);
      s.fanObjects.push(fanObj);
    });

    // Workforce Miners distributed across real operational checkpoints
    const workerGroup = new THREE.Group();
    scene.add(workerGroup);
    s.workerMeshes = workerGroup;
    [
      { workerId: 'WRK-101', x: -9.5, z: -11.5, zoneId: 'ZONE-A' },
      { workerId: 'WRK-102', x: 4.5, z: 5.5, zoneId: 'ZONE-B' },
      { workerId: 'WRK-103', x: -13.5, z: 11.2, zoneId: 'ZONE-C' },
      { workerId: 'WRK-104', x: 10.5, z: -2.8, zoneId: 'ZONE-D' },
      { workerId: 'WRK-105', x: 14.2, z: 10.5, zoneId: 'ZONE-E' },
      { workerId: 'WRK-106', x: -3.5, z: 2.2, zoneId: 'ZONE-B' },
    ].forEach((w) => {
      const wm = createWorkerMesh(w.workerId, w.zoneId, w.x, w.z);
      workerGroup.add(wm);
      s.interactiveObjects.push(wm);
    });

    // 13 Sensor Telemetry Nodes spread across the 44x44 site
    const telemetryGroup = new THREE.Group();
    scene.add(telemetryGroup);
    s.telemetryGroup = telemetryGroup;

    const SENSOR_COORDS = {
      'SENSOR-001': { x: -10.5, z: -12.8, zoneId: 'ZONE-A' },
      'SENSOR-002': { x: 4.2, z: -14.8, zoneId: 'ZONE-A' },
      'SENSOR-003': { x: 4.2, z: 4.2, zoneId: 'ZONE-B' },
      'SENSOR-004': { x: 8.6, z: 8.8, zoneId: 'ZONE-B' },
      'SENSOR-005': { x: 1.0, z: 1.5, zoneId: 'ZONE-B' },
      'SENSOR-006': { x: -5.8, z: 4.2, zoneId: 'ZONE-C' },
      'SENSOR-007': { x: -11.2, z: 11.5, zoneId: 'ZONE-C' },
      'SENSOR-008': { x: -1.2, z: -5.6, zoneId: 'ZONE-C' },
      'SENSOR-009': { x: 9.2, z: -5.2, zoneId: 'ZONE-D' },
      'SENSOR-010': { x: 2.6, z: 13.5, zoneId: 'ZONE-D' },
      'SENSOR-011': { x: 14.8, z: 12.8, zoneId: 'ZONE-E' },
      'SENSOR-012': { x: -15.5, z: 3.5, zoneId: 'ZONE-E' },
      'SENSOR-013': { x: 15.0, z: -4.2, zoneId: 'ZONE-E' },
    };

    Object.entries(SENSOR_COORDS).forEach(([sensorId, coord]) => {
      const sy = getPitElevation(coord.x, coord.z);
      const node = new THREE.Group();
      node.position.set(coord.x, sy + 0.12, coord.z);
      node.userData = { type: 'SENSOR', sensorId, zoneId: coord.zoneId };

      // Industrial Sensor Post Base
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.12, 0.85, 10),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 })
      );
      pole.position.y = 0.42;
      node.add(pole);

      const sphereMat = new THREE.MeshStandardMaterial({
        color: 0x16a34a,
        emissive: 0x16a34a,
        emissiveIntensity: 0.75,
      });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 16), sphereMat);
      sphere.position.y = 0.96;
      node.add(sphere);

      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x16a34a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.5,
      });
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.68, 28), haloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.06;
      node.add(halo);

      telemetryGroup.add(node);
      s.interactiveObjects.push(sphere);
      s.sensorMeshes.set(sensorId, { group: node, sphereMat, haloMat, halo });
      s.pinAnchors.push({
        sensorId,
        zoneId: coord.zoneId,
        worldPos: new THREE.Vector3(coord.x, sy + 1.38, coord.z),
      });
    });

    // Fiber Telemetry Network Links connecting underground sensors
    [
      ['SENSOR-001', 'SENSOR-008'],
      ['SENSOR-008', 'SENSOR-005'],
      ['SENSOR-005', 'SENSOR-003'],
      ['SENSOR-003', 'SENSOR-004'],
      ['SENSOR-005', 'SENSOR-006'],
      ['SENSOR-006', 'SENSOR-007'],
      ['SENSOR-003', 'SENSOR-009'],
      ['SENSOR-009', 'SENSOR-013'],
      ['SENSOR-013', 'SENSOR-011'],
    ].forEach(([idA, idB]) => {
      const a = SENSOR_COORDS[idA];
      const b = SENSOR_COORDS[idB];
      const ya = getPitElevation(a.x, a.z) + 1.05;
      const yb = getPitElevation(b.x, b.z) + 1.05;
      const midX = (a.x + b.x) * 0.5;
      const midZ = (a.z + b.z) * 0.5;
      const midY = Math.max(ya, yb, getPitElevation(midX, midZ)) + 1.4;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(a.x, ya, a.z),
        new THREE.Vector3(midX, midY, midZ),
        new THREE.Vector3(b.x, yb, b.z)
      );
      telemetryGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(curve, 24, 0.045, 8, false),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 })
        )
      );
    });

    // Atmospheric Airborne Dust & Ventilation Particles
    const particleCount = 180;
    const pPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 34;
      pPositions[i * 3 + 1] = -2 + Math.random() * 11;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 34;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const dustPoints = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ color: 0x94a3b8, size: 0.14, transparent: true, opacity: 0.45 })
    );
    scene.add(dustPoints);
    s.dustPoints = dustPoints;

    // Highlight Ring for Selected Sensor
    const selectedMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.15, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    selectedMarker.rotation.x = -Math.PI / 2;
    selectedMarker.visible = false;
    scene.add(selectedMarker);
    s.selectedMarker = selectedMarker;

    // 4K Studio & Industrial Lighting Rig
    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.15));

    const sunLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
    sunLight.position.set(28, 44, 22);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 110;
    sunLight.shadow.camera.left = -32;
    sunLight.shadow.camera.right = 32;
    sunLight.shadow.camera.top = 32;
    sunLight.shadow.camera.bottom = -32;
    sunLight.shadow.bias = -0.0003;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(-28, 18, -26);
    scene.add(rimLight);

    const clock = new THREE.Clock();
    let frameCount = 0;

    const animate = () => {
      s.animFrameId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const time = clock.elapsedTime;

      const { radius, phi, theta } = s.spherical;
      camera.position.x = s.target.x + radius * Math.sin(phi) * Math.sin(theta);
      camera.position.y = s.target.y + radius * Math.cos(phi);
      camera.position.z = s.target.z + radius * Math.sin(phi) * Math.cos(theta);
      camera.lookAt(s.target);

      // Live Mining Machinery Animation
      s.vehicleObjects.forEach((v, idx) => {
        if (v.spec.type === 'excavator' && v.mesh.userData.armGroup) {
          v.mesh.userData.armGroup.rotation.y = Math.sin(time * 0.85 + idx) * 0.28;
        } else if (v.spec.type === 'truck') {
          const drift = Math.sin(time * 0.4 + idx * 1.4) * 1.15;
          const nx = v.basePos.x + Math.cos(v.spec.rotY) * drift;
          const nz = v.basePos.z - Math.sin(v.spec.rotY) * drift;
          v.mesh.position.set(nx, getPitElevation(nx, nz), nz);
        }
      });

      // Live Animated Coal Conveyor Lumps
      if (s.conveyorAnim) {
        s.conveyorAnim.lumps.forEach((item) => {
          const t = (time * 0.14 + item.offset) % 1;
          item.mesh.position.lerpVectors(s.conveyorAnim.startPt, s.conveyorAnim.endPt, t);
          item.mesh.position.y += 0.26;
          item.mesh.rotation.x += dt * 1.1;
        });
      }

      // Live Ventilation Fan Blades synchronized with backend fanSpeedPercent
      s.fanObjects.forEach((f) => {
        const liveZone = zonesRef.current.find((z) => z.zoneId === f.zoneId);
        const speedPct = liveZone?.fanSpeedPercent ?? 25;
        if (speedPct > 0) {
          f.rotorGroup.rotation.x += dt * (2.5 + (speedPct / 100) * 16);
        }
        const zStatus = liveZone?.status || 'NORMAL';
        f.beaconMat.color.setHex(
          zStatus === 'CRITICAL' ? 0xdc2626 : zStatus === 'WARNING' ? 0xd97706 : speedPct > 0 ? 0x16a34a : 0x64748b
        );
      });

      // Subtle Radar Pulse on Sensor Halos
      s.sensorMeshes.forEach((m) => {
        const pulse = 1 + Math.sin(time * 3.2) * 0.12;
        m.halo.scale.set(pulse, pulse, 1);
      });

      // Gentle drift of ambient pit dust particles
      if (s.dustPoints) {
        s.dustPoints.rotation.y = time * 0.015;
      }

      renderer.render(scene, camera);

      frameCount++;
      if (frameCount % 3 === 0 && mount) {
        const w = mount.clientWidth;
        const h = mount.clientHeight;
        setProjectedPins(
          s.pinAnchors.map((p) => {
            const vec = p.worldPos.clone().project(camera);
            return { ...p, x: (vec.x * 0.5 + 0.5) * w, y: (-vec.y * 0.5 + 0.5) * h, visible: vec.z < 1 };
          })
        );
      }
    };

    animate();

    const handleResize = () => {
      if (!mount) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(mount);
    window.addEventListener('resize', handleResize);

    return () => {
      resizeObs.disconnect();
      window.removeEventListener('resize', handleResize);
      if (s.animFrameId) cancelAnimationFrame(s.animFrameId);
      bumpTex.dispose();
      if (renderer.domElement && mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
      renderer.dispose();
    };
  }, [compactPreview]);

  // Trigger resize cleanly when theater/wide mode toggles
  useEffect(() => {
    const mount = threeMountRef.current;
    const s = threeStateRef.current;
    if (!mount || !s.camera || !s.renderer) return;
    const id = requestAnimationFrame(() => {
      if (!mount.clientWidth || !mount.clientHeight) return;
      s.camera.aspect = mount.clientWidth / mount.clientHeight;
      s.camera.updateProjectionMatrix();
      s.renderer.setSize(mount.clientWidth, mount.clientHeight);
    });
    return () => cancelAnimationFrame(id);
  }, [wideViewport]);

  useEffect(() => {
    const s = threeStateRef.current;
    if (!s.sensorMeshes) return;

    const showSensors = layers.showSensors !== false;
    const showWarnings = layers.showWarnings !== false;

    if (s.telemetryGroup) s.telemetryGroup.visible = showSensors;

    sensors.forEach((sensor) => {
      const m = s.sensorMeshes.get(sensor.sensorId);
      if (!m) return;
      const isIsolated = isolateZoneId === 'ALL' || isolateZoneId === sensor.zoneId;
      m.group.visible = showSensors && isIsolated;

      let hex = 0x16a34a;
      if (sensor.status === 'CRITICAL' && showWarnings) hex = 0xdc2626;
      else if ((sensor.status === 'WARNING' || sensor.status === 'MALFUNCTION') && showWarnings) hex = 0xd97706;
      else if (sensor.status === 'OFFLINE') hex = 0x64748b;

      m.sphereMat.color.setHex(hex);
      m.sphereMat.emissive.setHex(hex);
      m.haloMat.color.setHex(hex);

      if (selectedSensorId === sensor.sensorId && s.selectedMarker) {
        s.selectedMarker.position.copy(m.group.position);
        s.selectedMarker.position.y += 0.05;
        s.selectedMarker.visible = showSensors;
      }
    });

    if (s.workerMeshes) s.workerMeshes.visible = layers.showWorkers;
    if (s.vehiclesGroup) s.vehiclesGroup.visible = layers.showVehicles;
    if (s.beaconGroup) s.beaconGroup.visible = layers.showVentilation;
    if (s.dustPoints) s.dustPoints.visible = layers.showVentilation !== false;
  }, [sensors, selectedSensorId, isolateZoneId, layers]);

  const handlePointerDown = (e) => {
    const s = threeStateRef.current;
    s.isDragging = true;
    s.dragButton = e.button;
    s.prevMouse = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e) => {
    const s = threeStateRef.current;
    if (!s.isDragging) return;
    const dx = e.clientX - s.prevMouse.x;
    const dy = e.clientY - s.prevMouse.y;
    s.prevMouse = { x: e.clientX, y: e.clientY };

    if (s.dragButton === 0) {
      s.spherical.theta -= dx * 0.0065;
      s.spherical.phi = Math.max(0.08, Math.min(Math.PI * 0.46, s.spherical.phi - dy * 0.0065));
    } else if (s.dragButton === 2) {
      s.target.x -= dx * 0.045;
      s.target.z -= dy * 0.045;
    }
  };

  const handlePointerUp = () => {
    threeStateRef.current.isDragging = false;
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const s = threeStateRef.current;
    s.spherical.radius = Math.max(14, Math.min(115, s.spherical.radius + e.deltaY * 0.04));
  };

  const handleClick = (e) => {
    const s = threeStateRef.current;
    const mount = threeMountRef.current;
    if (!mount || !s.camera) return;
    const rect = mount.getBoundingClientRect();
    s.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    s.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    s.raycaster.setFromCamera(s.mouse, s.camera);
    const hits = s.raycaster.intersectObjects(s.interactiveObjects, true);
    if (hits.length > 0) {
      let cur = hits[0].object;
      while (cur && !cur.userData?.type) cur = cur.parent;
      if (cur?.userData?.type === 'SENSOR') onSelectSensor?.(cur.userData.sensorId);
      else if (cur?.userData?.type === 'WORKER') onSelectWorker?.(cur.userData.workerId);
      else if (cur?.userData?.type === 'FAN') onSelectFan?.(cur.userData.fanId, cur.userData.zoneId);
      else if (cur?.userData?.zoneId) onSelectZone?.(cur.userData.zoneId);
    }
  };

  return (
    <div ref={containerRef} className="mono-card overflow-hidden flex flex-col bg-[#0B1220]">
      {/* Deep Steel Navy Place Presets & Viewport Controls */}
      <div className="px-3.5 py-2.5 bg-[#0F172A] text-[#F8FAFC] border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {VIEW_MODES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => onCameraPresetChange?.(id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 transition-colors ${
                cameraPreset === id
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'bg-[#1E293B] text-[#94A3B8] hover:text-white hover:bg-[#334155]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="hidden xl:inline-flex items-center px-2 py-1 rounded bg-[#1E293B] border border-[#334155] text-[10px] font-mono text-[#38BDF8]">
            4K PBR • 44m×44m Complex
          </span>
          {unityState === 'ready' && (
            <button
              onClick={() => setUseUnityWebGLView((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#0891B2] text-white hover:bg-[#0E7490]"
            >
              {useUnityWebGLView ? '3D Cutaway' : 'Unity WebGL'}
            </button>
          )}
          <button
            onClick={() => onCameraPresetChange?.('overview')}
            className="p-1.5 rounded-lg bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1] hover:text-white"
            title="Reset Camera"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => containerRef.current?.requestFullscreen?.()}
            className="p-1.5 rounded-lg bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1] hover:text-white"
            title="Fullscreen"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Larger High-Resolution 3D Viewport */}
      <div
        className={`relative ${
          compactPreview
            ? 'h-[380px]'
            : wideViewport
            ? 'h-[640px] lg:h-[780px] 2xl:h-[840px]'
            : 'h-[600px] lg:h-[740px] 2xl:h-[800px]'
        } bg-[#0B1220] overflow-hidden select-none`}
        onContextMenu={(e) => e.preventDefault()}
      >
        <canvas ref={unityCanvasRef} className={`w-full h-full block ${useUnityWebGLView ? 'block' : 'hidden'}`} />
        <div
          ref={threeMountRef}
          className={`w-full h-full cursor-grab active:cursor-grabbing ${useUnityWebGLView ? 'hidden' : 'block'}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onWheel={handleWheel}
          onClick={handleClick}
        />

        {/* Crisp Telemetry Marker Pins */}
        {layers.showLabels && layers.showSensors !== false && !useUnityWebGLView && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            {projectedPins.map((p) => {
              if (!p.visible || (isolateZoneId !== 'ALL' && isolateZoneId !== p.zoneId)) return null;
              const sn = sensors.find((item) => item.sensorId === p.sensorId);
              if (!sn) return null;
              const isSel = selectedSensorId === p.sensorId;
              const isAwaiting = sn.status === 'OFFLINE' || sn.deviceId === 'AWAITING-WOKWI';
              const dotCol =
                sn.status === 'CRITICAL'
                  ? 'bg-[#DC2626]'
                  : sn.status === 'WARNING'
                  ? 'bg-[#D97706]'
                  : sn.status === 'OFFLINE'
                  ? 'bg-[#64748B]'
                  : 'bg-[#16A34A]';

              return (
                <button
                  key={p.sensorId}
                  onClick={() => onSelectSensor?.(p.sensorId)}
                  style={{ left: `${p.x}px`, top: `${p.y}px`, transform: 'translate(-50%, -125%)' }}
                  className={`pointer-events-auto absolute px-2 py-0.5 rounded-md text-[10px] font-mono whitespace-nowrap shadow-md flex items-center gap-1.5 transition-transform ${
                    isSel
                      ? 'bg-[#2563EB] text-white border border-white scale-110 z-20 font-semibold'
                      : 'bg-[#0F172A]/90 text-[#F8FAFC] border border-[#334155] z-10'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${dotCol}`} />
                  <span>
                    {sn.sensorId.slice(-3)}: {isAwaiting ? '--' : `${sn.latestValue}${sn.unit}`}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="absolute bottom-3 left-3 pointer-events-none text-[11px] font-mono text-[#CBD5E1] bg-[#0F172A]/85 px-2.5 py-1 rounded-md border border-[#334155]">
          Left-drag: Rotate • Right-drag: Pan • Scroll: Zoom • Click places, sensors, fans, or miners
        </div>
      </div>
    </div>
  );
}
