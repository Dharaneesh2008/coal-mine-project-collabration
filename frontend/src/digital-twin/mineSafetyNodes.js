import * as THREE from 'three';
import { getPitElevation } from './mineGeology';

/**
 * Detailed Hard-Hat Underground Miner with glowing headlamp, reflective safety vest, boots & O2 pack.
 */
export function createWorkerMesh(workerId, zoneId, x, z, customY = null) {
  const y = customY !== null ? customY : getPitElevation(x, z);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.userData = { type: 'WORKER', workerId, zoneId };

  const legsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25 });

  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.85, 10), legsMat);
  legs.position.y = 0.42;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.88, 10), vestMat);
  torso.position.y = 1.25;
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.12, 10), stripeMat);
  stripe.position.y = 1.24;
  const beltPack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.25), new THREE.MeshStandardMaterial({ color: 0x0ea5e9 }));
  beltPack.position.set(-0.32, 0.92, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), new THREE.MeshStandardMaterial({ color: 0xfdba74 }));
  head.position.y = 1.92;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), helmetMat);
  helmet.position.y = 2.0;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
  lamp.position.set(0, 2.08, 0.24);

  g.add(legs, torso, stripe, beltPack, head, helmet, lamp);
  return g;
}

/**
 * Arched RFID Checkpoint Gate across tunnel & pit roadways.
 */
export function createRfidGateMesh(zoneId, x, z, rotY = 0) {
  const y = getPitElevation(x, z);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  g.userData = { type: 'ZONE', zoneId };

  const frameMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.36, metalness: 0.48 });
  const scannerMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4 });

  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.6, 0.35), frameMat);
  postL.position.set(-2.1, 1.8, 0);
  const postR = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.6, 0.35), frameMat);
  postR.position.set(2.1, 1.8, 0);
  const header = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.42, 0.42), frameMat);
  header.position.set(0, 3.65, 0);
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 0.46), scannerMat);
  ledStrip.position.set(0, 3.65, 0);

  g.add(postL, postR, header, ledStrip);
  return g;
}

/**
 * Glowing Emergency Evacuation Refuge Chamber + Illuminated Emergency Exit Route Path.
 */
export function createRefugeAndEscapeRoute(escapeSignTex) {
  const g = new THREE.Group();
  const baseY = getPitElevation(20.0, 29.0);

  const podGroup = new THREE.Group();
  podGroup.position.set(20.0, baseY, 29.0);
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.45 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.35 });

  const container = new THREE.Mesh(new THREE.BoxGeometry(8.5, 3.6, 4.2), steelMat);
  container.position.y = 1.8;
  const band = new THREE.Mesh(new THREE.BoxGeometry(8.7, 0.65, 4.4), trimMat);
  band.position.y = 3.25;
  podGroup.add(container, band);

  if (escapeSignTex) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.35), new THREE.MeshBasicMaterial({ map: escapeSignTex }));
    sign.position.set(0, 2.45, 2.15);
    podGroup.add(sign);
  }
  g.add(podGroup);

  // Continuous Glowing Green Emergency Exit Guidance Corridor across pit -> Refuge -> Shaft
  const pts = [
    new THREE.Vector3(-22, getPitElevation(-22, 34) + 0.5, 34),
    new THREE.Vector3(0, getPitElevation(0, 30) + 0.5, 30),
    new THREE.Vector3(20.0, baseY + 0.5, 26.0),
    new THREE.Vector3(40, getPitElevation(40, 32) + 0.5, 32),
    new THREE.Vector3(54, getPitElevation(54, 44) + 0.5, 44),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const escapeTube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 64, 0.22, 8, false),
    new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.82 })
  );
  g.add(escapeTube);

  return { group: g, escapeTube };
}
