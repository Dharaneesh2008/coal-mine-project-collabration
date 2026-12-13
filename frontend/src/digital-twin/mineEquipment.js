import * as THREE from 'three';
import { getPitElevation } from './mineGeology';
import { createFacetedRockGeometry, createSafetySignTexture } from './mineTextures';

/**
 * Helper to create an authentic steel X-braced truss beam between two 3D points or vertical span.
 */
function addVerticalLatticeTower(group, width, height, segments, x, yBase, z, mat) {
  const hw = width * 0.5;
  [
    [-hw, -hw],
    [hw, -hw],
    [-hw, hw],
    [hw, hw],
  ].forEach(([cx, cz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, height, 0.32), mat);
    leg.position.set(x + cx, yBase + height * 0.5, z + cz);
    group.add(leg);
  });

  const stepH = height / segments;
  for (let s = 0; s < segments; s++) {
    const y0 = yBase + s * stepH;
    const ym = y0 + stepH * 0.5;
    // Horizontal girts
    const ringF = new THREE.Mesh(new THREE.BoxGeometry(width, 0.16, 0.16), mat);
    ringF.position.set(x, y0 + stepH, z + hw);
    const ringB = ringF.clone();
    ringB.position.z = z - hw;
    const ringL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, width), mat);
    ringL.position.set(x - hw, y0 + stepH, z);
    const ringR = ringL.clone();
    ringR.position.x = x + hw;
    group.add(ringF, ringB, ringL, ringR);

    // Diagonal X-bracing struts
    const diagLen = Math.hypot(width, stepH);
    const angle = Math.atan2(width, stepH);
    [z + hw, z - hw].forEach((fz) => {
      const d1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, diagLen, 0.12), mat);
      d1.position.set(x, ym, fz);
      d1.rotation.z = angle;
      const d2 = d1.clone();
      d2.rotation.z = -angle;
      group.add(d1, d2);
    });
    [x - hw, x + hw].forEach((fx) => {
      const d1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, diagLen, 0.12), mat);
      d1.position.set(fx, ym, z);
      d1.rotation.x = angle;
      const d2 = d1.clone();
      d2.rotation.x = -angle;
      group.add(d1, d2);
    });
  }
}

/**
 * Ultra-Class CAT 797F Mining Haul Truck:
 * Tandem rear dual-wheel bogies (6 tires), staircase access, safety deck rails,
 * twin chrome dump hoist cylinders, ribbed hopper with faceted coal mound, headlights & strobe.
 */
export function createHaulTruckMesh(cautionTex) {
  const g = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.28, metalness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x161f2c, roughness: 0.72, metalness: 0.35 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.88 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.1, metalness: 0.75 });
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x090d14, roughness: 0.55, metalness: 0.25, flatShading: true });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
  const bumperMat = cautionTex
    ? new THREE.MeshStandardMaterial({ map: cautionTex, roughness: 0.45 })
    : railMat;

  // Heavy Frame Chassis + Front Ladder & Radiator Grille
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.58, 2.2), darkMat);
  chassis.position.y = 0.85;
  const frontDeck = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 2.75), darkMat);
  frontDeck.position.set(1.9, 1.55, 0);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.9, 1.45), chromeMat);
  grille.position.set(2.38, 1.15, 0);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.45, 2.85), bumperMat);
  bumper.position.set(2.42, 0.68, 0);
  const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.14), railMat);
  ladder.position.set(2.45, 1.12, 0.65);
  ladder.rotation.z = -0.35;
  g.add(chassis, frontDeck, grille, bumper, ladder);

  // Ribbed Dump Body + Over-Cab ROPS Visor + Twin Chrome Hoist Pistons
  const bed = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.35, 2.65), yellowMat);
  bed.position.set(-0.55, 1.92, 0);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.18, 2.65), yellowMat);
  visor.position.set(1.35, 2.68, 0);
  for (let rx = -1.65; rx <= 0.65; rx += 0.58) {
    const ribL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.25, 0.12), darkMat);
    ribL.position.set(rx, 1.92, 1.34);
    const ribR = ribL.clone();
    ribR.position.z = -1.34;
    g.add(ribL, ribR);
  }
  [-0.55, 0.55].forEach((pz) => {
    const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.15, 10), chromeMat);
    ram.position.set(0.35, 1.35, pz);
    ram.rotation.z = -0.45;
    g.add(ram);
  });

  // Faceted Glossy Coal Pile Inside Dump Hopper
  const coalGeo = createFacetedRockGeometry(1.22, 1, 2.3, 0.48);
  const coal = new THREE.Mesh(coalGeo, coalMat);
  coal.scale.set(1.25, 0.72, 0.92);
  coal.position.set(-0.6, 2.68, 0);
  g.add(coal);

  // Offset Cab + Deck Handrails + Mufflers + Beacon
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.05, 1.25), yellowMat);
  cab.position.set(1.6, 2.1, -0.55);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 1.08), glassMat);
  glass.position.set(2.24, 2.2, -0.55);
  const railBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.6), railMat);
  railBar.position.set(2.42, 2.15, 0);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.05, 10), chromeMat);
  exhaust.position.set(0.95, 2.25, 0.98);
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
  strobe.position.set(1.6, 2.82, -0.55);
  g.add(cab, glass, railBar, exhaust, strobe);

  // Twin Glowing Headlights
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  [-0.95, 0.95].forEach((hz) => {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), headMat);
    hl.position.set(2.48, 0.92, hz);
    g.add(hl);
  });

  // 6 Heavy Grooved Mining Tires (Front Singles + Rear Tandem Duals)
  const tireGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.44, 22);
  const rimGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.46, 12);
  const wheelCoords = [
    [1.45, 0.68, 1.32],
    [1.45, 0.68, -1.32],
    [-1.15, 0.68, 1.12],
    [-1.15, 0.68, 1.6],
    [-1.15, 0.68, -1.12],
    [-1.15, 0.68, -1.6],
  ];
  wheelCoords.forEach(([wx, wy, wz]) => {
    const tire = new THREE.Mesh(tireGeo, darkMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(wx, wy, wz);
    const hub = new THREE.Mesh(rimGeo, chromeMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(wx, wy, wz);
    g.add(tire, hub);
  });

  return g;
}

/**
 * Heavy Crawler Face-Shovel Excavator with counterweight louvres, dual rams, & 5-tooth bucket.
 */
export function createExcavatorMesh(cautionTex) {
  const g = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, metalness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x161f2c, roughness: 0.72 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.9 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.75 });
  const trimMat = cautionTex
    ? new THREE.MeshStandardMaterial({ map: cautionTex, roughness: 0.45 })
    : darkMat;

  [-1.08, 1.08].forEach((tz) => {
    const track = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.72, 0.72), darkMat);
    track.position.set(0, 0.36, tz);
    g.add(track);
    [-1.72, 1.72].forEach((sx) => {
      const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.75, 16), darkMat);
      sprocket.rotation.x = Math.PI / 2;
      sprocket.position.set(sx, 0.38, tz);
      g.add(sprocket);
    });
  });

  const slew = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.1, 0.42, 18), darkMat);
  slew.position.y = 0.85;
  g.add(slew);

  const armGroup = new THREE.Group();
  armGroup.position.set(0, 1.08, 0);

  const house = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.38, 2.45), yellowMat);
  house.position.set(-0.42, 0.68, 0);
  const counterweight = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.2, 2.45), trimMat);
  counterweight.position.set(-1.85, 0.68, 0);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.25, 1.05), glassMat);
  cab.position.set(0.48, 1.38, 0.62);
  armGroup.add(house, counterweight, cab);

  const boom = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.48, 0.45), yellowMat);
  boom.position.set(1.65, 1.65, -0.15);
  boom.rotation.z = 0.62;
  [-0.25, 0.25].forEach((rz) => {
    const ram = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.1, 10), chromeMat);
    ram.position.set(1.1, 1.3, -0.15 + rz);
    ram.rotation.z = 0.45;
    armGroup.add(ram);
  });
  const stick = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.38, 0.38), yellowMat);
  stick.position.set(3.2, 1.62, -0.15);
  stick.rotation.z = -1.12;
  const bucket = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 1.05), darkMat);
  bucket.position.set(3.75, 0.42, -0.15);
  // 4 forged steel digging teeth on bucket lip
  for (let t = -0.36; t <= 0.36; t += 0.24) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.38, 4), chromeMat);
    tooth.rotation.z = -Math.PI / 2;
    tooth.position.set(4.42, 0.14, -0.15 + t);
    armGroup.add(tooth);
  }
  const workLight = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
  workLight.position.set(2.3, 2.52, -0.15);

  armGroup.add(boom, stick, bucket, workLight);
  g.add(armGroup);
  g.userData.armGroup = armGroup;
  return g;
}

/**
 * Surface Rotary Blast-Hole Drill Rig with 16m Vertical Lattice Mast & Dust Cyclone.
 */
export function createSurfaceDrillRigMesh(cautionTex) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32, metalness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.75 });
  const trimMat = cautionTex ? new THREE.MeshStandardMaterial({ map: cautionTex }) : bodyMat;

  [-1.1, 1.1].forEach((tz) => {
    const track = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.65, 0.7), darkMat);
    track.position.set(0, 0.32, tz);
    g.add(track);
  });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.72, 2.6), trimMat);
  deck.position.y = 0.95;
  const compressorHouse = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.45, 2.2), bodyMat);
  compressorHouse.position.set(-0.7, 2.0, 0);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 1.15), darkMat);
  cab.position.set(1.25, 1.98, 0.55);
  const cyclone = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.18, 1.8, 12), steelMat);
  cyclone.position.set(1.2, 2.4, -0.7);
  g.add(deck, compressorHouse, cab, cyclone);

  // 14m Tall Lattice Vertical Mast + Rotating Kelly Drill String
  addVerticalLatticeTower(g, 1.1, 13.5, 6, 1.8, 1.2, 0, steelMat);
  const kellyPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 14.2, 10), steelMat);
  kellyPipe.position.set(1.8, 7.2, 0);
  g.add(kellyPipe);

  return g;
}

/**
 * Heavy Underground Continuous Miner with rotating spiked tungsten drum & articulated conveyor tail.
 */
export function createContinuousMinerMesh() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.35, metalness: 0.52 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.78 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.78 });
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.25, metalness: 0.9 });

  [-1.02, 1.02].forEach((tz) => {
    const track = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.62, 0.58), darkMat);
    track.position.set(0, 0.31, tz);
    g.add(track);
  });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.88, 2.1), bodyMat);
  deck.position.set(0, 0.92, 0);
  const rearTail = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.38, 1.0), steelMat);
  rearTail.position.set(-3.1, 1.15, 0);
  rearTail.rotation.z = -0.18;
  const cutterBoom = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.45, 1.95), bodyMat);
  cutterBoom.position.set(2.5, 1.48, 0);
  cutterBoom.rotation.z = 0.24;
  g.add(deck, rearTail, cutterBoom);

  const drumGroup = new THREE.Group();
  drumGroup.position.set(3.65, 1.72, 0);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 3.2, 18), steelMat);
  core.rotation.x = Math.PI / 2;
  drumGroup.add(core);

  for (let b = 0; b < 24; b++) {
    const angle = (b / 24) * Math.PI * 2;
    const zOff = ((b % 8) - 3.5) * 0.4;
    const bit = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 6), toothMat);
    bit.position.set(Math.cos(angle) * 0.7, Math.sin(angle) * 0.7, zOff);
    bit.rotation.z = angle - Math.PI / 2;
    drumGroup.add(bit);
  }
  g.add(drumGroup);

  const headlamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
  headlamp.position.set(2.15, 1.65, 0.88);
  g.add(headlamp);

  g.userData.cutterDrum = drumGroup;
  return g;
}

/**
 * Reinforced Concrete Main Portal Adit + Ribbed Steel Tunnel Arches + Narrow-Gauge Rail + Loaded Ore Train.
 */
export function createPortalAditMesh(cautionTex, signTex) {
  const g = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78, metalness: 0.16 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.72 });
  const cautionMat = cautionTex
    ? new THREE.MeshStandardMaterial({ map: cautionTex, roughness: 0.45 })
    : new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 });
  const tunnelDarkMat = new THREE.MeshBasicMaterial({ color: 0x04070c });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const coalGeo = createFacetedRockGeometry(1.15, 1, 5.2, 0.5);
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.55, metalness: 0.25, flatShading: true });

  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 6.4, 7.2), concreteMat);
  leftPillar.position.set(-4.0, 3.2, 0);
  const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 6.4, 7.2), concreteMat);
  rightPillar.position.set(4.0, 3.2, 0);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(10.6, 1.7, 7.6), concreteMat);
  lintel.position.set(0, 6.9, 0);
  const cautionBeam = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.65, 0.35), cautionMat);
  cautionBeam.position.set(0, 5.8, 3.85);
  const voidBox = new THREE.Mesh(new THREE.BoxGeometry(6.2, 5.8, 6.8), tunnelDarkMat);
  voidBox.position.set(0, 2.9, -0.1);
  g.add(leftPillar, rightPillar, lintel, cautionBeam, voidBox);

  if (signTex) {
    const portalSign = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.55), new THREE.MeshBasicMaterial({ map: signTex }));
    portalSign.position.set(0, 7.05, 3.88);
    g.add(portalSign);
  }

  [-1.9, 0, 1.9].forEach((lx) => {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), lightMat);
    bulb.position.set(lx, 5.4, 3.45);
    g.add(bulb);
  });

  // Heavy Rail Tracks extending 16m outward + 3 Coupled Ore Rail Carts
  [-1.2, 1.2].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 17.5), steelMat);
    rail.position.set(rx, 0.08, 8.2);
    g.add(rail);
  });
  for (let i = 0; i < 24; i++) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 0.28), steelMat);
    tie.position.set(0, 0.04, 0.5 + i * 0.72);
    g.add(tie);
  }

  [4.8, 8.8, 12.8].forEach((cz) => {
    const cart = new THREE.Group();
    const tub = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.28, 3.2), steelMat);
    tub.position.y = 0.92;
    const load = new THREE.Mesh(coalGeo, coalMat);
    load.scale.set(1.0, 0.5, 1.25);
    load.position.y = 1.62;
    cart.add(tub, load);
    cart.position.set(0, 0.12, cz);
    g.add(cart);
  });

  // RFID Security Guardhouse + Barrier Arm
  const booth = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, 3.2), steelMat);
  booth.position.set(6.8, 1.8, 5.2);
  const rfidScreen = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 0.16), new THREE.MeshBasicMaterial({ color: 0x06b6d4 }));
  rfidScreen.position.set(6.8, 2.35, 6.85);
  g.add(booth, rfidScreen);

  return g;
}

/**
 * Massive 86m Truss Conveyor Bridge -> Multi-Story Crusher & Cyclone Washery -> Triple Storage Silos & Jagged Coal Heaps (ZONE-C).
 */
export function createConveyorAndProcessingPlant(corrugatedTex, cautionTex) {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.7 });
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.65 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
  const claddingMat = corrugatedTex
    ? new THREE.MeshStandardMaterial({ map: corrugatedTex, roughness: 0.42, metalness: 0.38 })
    : new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.35 });
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x090d14, roughness: 0.48, metalness: 0.28, flatShading: true });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
  const trimMat = cautionTex ? new THREE.MeshStandardMaterial({ map: cautionTex }) : railMat;

  // 86m Overland Conveyor Bridge ascending from Deep Pit Loader (-8, y, 22) up to Washery (-56, y, 50)
  const startPt = new THREE.Vector3(-8.0, getPitElevation(-8.0, 22.0) + 1.8, 22.0);
  const endPt = new THREE.Vector3(-56.0, getPitElevation(-56.0, 50.0) + 12.2, 50.0);
  const beltDir = new THREE.Vector3().subVectors(endPt, startPt);
  const length = beltDir.length();
  const midPt = new THREE.Vector3().addVectors(startPt, endPt).multiplyScalar(0.5);

  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.copy(midPt);
  bridgeGroup.lookAt(endPt);

  const beltFrame = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.55, length), steelMat);
  const beltTrack = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.16, length - 0.3), beltMat);
  beltTrack.position.y = 0.36;
  const catwalk = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, length - 0.4), trussMat);
  catwalk.position.set(1.85, 0.2, 0);
  const catwalkRail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.15, length - 0.4), railMat);
  catwalkRail.position.set(2.25, 0.85, 0);
  const hood = new THREE.Mesh(
    new THREE.CylinderGeometry(1.35, 1.35, length - 2.0, 12, 1, true, 0, Math.PI),
    claddingMat
  );
  hood.material.side = THREE.DoubleSide;
  hood.position.set(-0.2, 0.72, 0);
  hood.rotateX(Math.PI / 2);
  bridgeGroup.add(beltFrame, beltTrack, catwalk, catwalkRail, hood);

  // Diagonal X-Truss Side Panels every 5m along bridge
  for (let z = -length * 0.45; z <= length * 0.45; z += 5.5) {
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 0.18), trussMat);
    postL.position.set(-1.35, 0.9, z);
    const postR = postL.clone();
    postR.position.x = 1.35;
    bridgeGroup.add(postL, postR);
  }
  g.add(bridgeGroup);

  // Heavy Cross-Braced Support Trestles anchored directly down onto pit benches
  for (let t = 0.14; t <= 0.88; t += 0.14) {
    const p = new THREE.Vector3().lerpVectors(startPt, endPt, t);
    const groundY = getPitElevation(p.x, p.z);
    const h = Math.max(1.2, p.y - groundY);
    addVerticalLatticeTower(g, 2.2, h, Math.max(2, Math.round(h / 4)), p.x, groundY, p.z, trussMat);
  }

  // Multi-Level Washery Building, Cyclone Dust Collectors & Triple Coal Storage Silos
  const groundEnd = getPitElevation(endPt.x, endPt.z);
  const plant = new THREE.Group();
  plant.position.set(endPt.x, groundEnd, endPt.z);

  const pad = new THREE.Mesh(new THREE.BoxGeometry(34, 0.6, 30), steelMat);
  pad.position.set(0, 0.3, -2);
  const millBody = new THREE.Mesh(new THREE.BoxGeometry(12.5, 13.5, 10.5), claddingMat);
  millBody.position.set(0, 7.0, 0);
  const crusherHead = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.8, 7.5), steelMat);
  crusherHead.position.set(0, 16.0, 0);
  const gantryBand = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.75, 10.8), trimMat);
  gantryBand.position.set(0, 13.6, 0);
  plant.add(pad, millBody, crusherHead, gantryBand);

  // Pair of Industrial Cyclone Separators attached to Washery
  [-7.8, 7.8].forEach((cx) => {
    const cyc = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 5.2, 16), trussMat);
    cyc.position.set(cx, 9.5, 2.5);
    const funnel = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.8, 16), trussMat);
    funnel.rotation.x = Math.PI;
    funnel.position.set(cx, 5.5, 2.5);
    plant.add(cyc, funnel);
  });

  // Triple Elevated Corrugated Coal Silos + Overhead Transfer Skywalk Bridge
  [-9.5, 0, 9.5].forEach((sx) => {
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 13.5, 28), trussMat);
    silo.position.set(sx, 6.8, -10.2);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.55, 3.4, 28), claddingMat);
    cone.position.set(sx, 15.2, -10.2);
    plant.add(silo, cone);
  });
  const skybridge = new THREE.Mesh(new THREE.BoxGeometry(22, 1.4, 1.8), steelMat);
  skybridge.position.set(0, 17.2, -10.2);
  plant.add(skybridge);
  g.add(plant);

  // 3 Sculpted Irregular Jagged Coal Mountain Stockpiles (NO smooth cones!)
  [
    { x: endPt.x + 12.5, z: endPt.z + 10.5, rx: 7.5, ry: 5.2, rz: 7.2, seed: 1.5 },
    { x: endPt.x - 10.5, z: endPt.z + 11.8, rx: 6.2, ry: 4.4, rz: 6.0, seed: 3.7 },
    { x: endPt.x + 1.2, z: endPt.z + 14.5, rx: 5.5, ry: 3.8, rz: 5.4, seed: 5.9 },
  ].forEach((s) => {
    const sy = getPitElevation(s.x, s.z);
    const pileGeo = createFacetedRockGeometry(1.0, 2, s.seed, 0.72);
    const pile = new THREE.Mesh(pileGeo, coalMat);
    pile.scale.set(s.rx, s.ry, s.rz);
    pile.position.set(s.x, sy + s.ry * 0.35, s.z);
    g.add(pile);
  });

  // 32 Animated Faceted Coal Chunks riding the Overland Belt
  const lumps = [];
  const lumpGeo = createFacetedRockGeometry(0.45, 0, 1.2, 0.8);
  for (let i = 0; i < 32; i++) {
    const lump = new THREE.Mesh(lumpGeo, coalMat);
    g.add(lump);
    lumps.push({ mesh: lump, offset: i / 32 });
  }

  return { group: g, startPt, endPt, lumps };
}

/**
 * Heavy Twin-Stage Industrial Mine Exhaust Fan House + Safety Intake Grille + 8-Blade Impeller.
 */
export function createVentFanStation(fanId, zoneId, x, z) {
  const y = getPitElevation(x, z);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.userData = { type: 'FAN', fanId, zoneId };

  const housingMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.7 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0891b2, roughness: 0.32, metalness: 0.48 });
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.22, metalness: 0.88 });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.85, 4.4), housingMat);
  plinth.position.y = 0.42;
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 3.6, 26, 1, true), trimMat);
  shroud.material.side = THREE.DoubleSide;
  shroud.rotation.z = Math.PI / 2;
  shroud.position.y = 2.75;
  const flare = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 1.85, 0.85, 26, 1, true), housingMat);
  flare.material.side = THREE.DoubleSide;
  flare.rotation.z = Math.PI / 2;
  flare.position.set(2.2, 2.75, 0);
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.45, 3.2, 20), housingMat);
  stack.position.set(-1.65, 3.55, 0);
  const vfdCabinet = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 1.3), trimMat);
  vfdCabinet.position.set(-0.4, 1.5, 1.9);
  g.add(plinth, shroud, flare, stack, vfdCabinet);

  const rotorGroup = new THREE.Group();
  rotorGroup.position.set(1.75, 2.75, 0);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.55, 14), bladeMat);
  hub.rotation.z = Math.PI / 2;
  rotorGroup.add(hub);
  for (let b = 0; b < 8; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.48, 0.36), bladeMat);
    const angle = (b / 8) * Math.PI * 2;
    blade.position.set(0, Math.cos(angle) * 0.9, Math.sin(angle) * 0.9);
    blade.rotation.x = angle;
    blade.rotation.y = 0.38;
    rotorGroup.add(blade);
  }
  g.add(rotorGroup);

  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x16a34a });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 12), beaconMat);
  beacon.position.set(0, 5.15, 0);
  g.add(beacon);

  return { group: g, rotorGroup, beaconMat, zoneId };
}

/**
 * 26-Meter Cross-Braced A-Frame Lattice Headframe Winding Tower + Twin Spoked Crown Sheave Wheels (ZONE-E).
 */
export function createHeadframeAndEscapeShaft(x, z, corrugatedTex) {
  const g = new THREE.Group();
  const y = getPitElevation(x, z);
  g.position.set(x, y, z);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.38, metalness: 0.78 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.28, metalness: 0.65 });
  const houseMat = corrugatedTex
    ? new THREE.MeshStandardMaterial({ map: corrugatedTex, roughness: 0.45, metalness: 0.38 })
    : steelMat;

  // Concrete shaft collar + open dark shaft mouth + 26m X-braced vertical guide tower
  const collar = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.95, 9.2), steelMat);
  collar.position.y = 0.45;
  const shaftVoid = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.05, 6.2), new THREE.MeshBasicMaterial({ color: 0x020617 }));
  shaftVoid.position.y = 0.48;
  g.add(collar, shaftVoid);

  addVerticalLatticeTower(g, 5.8, 24.5, 6, 0, 0.8, 0, steelMat);

  // Diagonal Raker Backstay Struts anchoring to Hoist House
  [-2.6, 2.6].forEach((rz) => {
    const raker = new THREE.Mesh(new THREE.BoxGeometry(0.48, 26.5, 0.48), steelMat);
    raker.position.set(-7.5, 12.2, rz);
    raker.rotation.z = -0.54;
    g.add(raker);
  });

  // Crown Sheave House Deck + Spinning Twin Spoked Wheels + Hoist Ropes
  const crownDeck = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.65, 7.4), steelMat);
  crownDeck.position.y = 25.4;
  g.add(crownDeck);

  const sheaveWheel = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.22, 12, 28), wheelMat);
  sheaveWheel.position.set(0, 27.0, 0);
  g.add(sheaveWheel);

  [-0.8, 0.8].forEach((cz) => {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 26.5, 6), steelMat);
    cable.position.set(0, 13.5, cz);
    g.add(cable);
  });

  // Adjacent Steel Winding Engine Hoist House
  const winderHouse = new THREE.Mesh(new THREE.BoxGeometry(9.5, 5.4, 7.2), houseMat);
  winderHouse.position.set(-12.5, 2.7, 0);
  g.add(winderHouse);

  return { group: g, sheaveWheel };
}

/**
 * Operations Command Complex:
 * HV Transformer Yard (with ceramic insulators), Diesel Fuel Farm, Admin Control Center & Helipad!
 */
export function createUtilitySubstationYard(x, z, helipadTex) {
  const g = new THREE.Group();
  g.position.set(x, getPitElevation(x, z), z);

  const padMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.78 });
  const tankMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.65 });
  const insulatorMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.3 });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(24, 0.48, 18), padMat);
  pad.position.y = 0.24;
  g.add(pad);

  // Two-Story Site Operations Control Building + Panoramic Glass Curtain Wall
  const admin = new THREE.Mesh(new THREE.BoxGeometry(8.5, 5.2, 5.4), cabinMat);
  admin.position.set(-6.2, 2.9, -4.5);
  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.45, 5.8), accentMat);
  roofTrim.position.set(-6.2, 5.65, -4.5);
  const glassCurtain = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 3.4, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.1, metalness: 0.85 })
  );
  glassCurtain.position.set(-6.2, 3.2, -1.75);
  g.add(admin, roofTrim, glassCurtain);

  // 3 HV Cooling-Fin Step-Down Transformers with Ceramic Insulators
  [2.5, 5.5, 8.5].forEach((tx) => {
    const xfmr = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.8, 2.4), metalMat);
    xfmr.position.set(tx, 1.85, 4.2);
    [-0.5, 0, 0.5].forEach((ix) => {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.95, 10), insulatorMat);
      ins.position.set(tx + ix, 3.7, 4.2);
      g.add(ins);
    });
    g.add(xfmr);
  });

  // Twin Horizontal Diesel Fuel Storage Tanks on Cradles
  [3.5, 7.2].forEach((tz) => {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 6.2, 20), tankMat);
    tank.rotation.z = Math.PI / 2;
    tank.position.set(-6.0, 2.1, tz);
    g.add(tank);
  });

  // Illuminated Helicopter Evacuation Pad ('H') on West apron extension
  const heliSign = createSafetySignTexture('HELIPAD', 'MEDEVAC ZONE', '#0f172a', '#facc15');
  const heliDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(6.2, 6.4, 0.35, 32),
    helipadTex ? new THREE.MeshStandardMaterial({ map: helipadTex, roughness: 0.7 }) : padMat
  );
  heliDeck.position.set(4.5, 0.45, -4.2);
  g.add(heliDeck);
  if (heliSign) {
    heliSign.dispose();
  }

  // 16m Microwave Lattice Comms & Telemetry Tower + Flashing Beacon
  addVerticalLatticeTower(g, 1.8, 15.5, 6, 9.8, 0.45, -4.5, metalMat);
  const dish = new THREE.Mesh(new THREE.ConeGeometry(1.1, 0.65, 16), accentMat);
  dish.position.set(10.2, 13.5, -4.5);
  dish.rotation.z = -Math.PI / 3;
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
  beacon.position.set(9.8, 16.3, -4.5);
  g.add(dish, beacon);

  return g;
}
