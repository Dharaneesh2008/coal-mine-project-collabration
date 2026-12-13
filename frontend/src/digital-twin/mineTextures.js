import * as THREE from 'three';

function hash2D(x, y, seed) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, y, period, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((iy % period) + period) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2D(x0, y0, seed);
  const b = hash2D(x1, y0, seed);
  const c = hash2D(x0, y1, seed);
  const d = hash2D(x1, y1, seed);
  return a * (1 - ux) * (1 - uy) + b * ux * (1 - uy) + c * (1 - ux) * uy + d * ux * uy;
}

/**
 * Generates paired 1024x1024 PBR Albedo detail + Tangent-Space Normal + Roughness maps for rock & soil.
 */
export function createRockPbrMaps(maxAnisotropy = 4) {
  const size = 1024;
  const height = new Float32Array(size * size);
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');
  const aImg = aCtx.createImageData(size, size);

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d');
  const nImg = nCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const band = Math.sin(v * Math.PI * 24) * 0.12;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = smoothNoise(u * 16, v * 28, 32, 101) * 0.55;
      const mid = smoothNoise(u * 64, v * 96, 96, 307) * 0.28;
      const fine = smoothNoise(u * 256, v * 256, 256, 613) * 0.17;
      const crevice = Math.abs(smoothNoise(u * 32 + band, v * 64, 64, 907) - 0.5) * 2;
      const h = Math.max(0, Math.min(1, macro + mid + fine - (crevice < 0.16 ? 0.18 : 0)));
      const idx = y * size + x;
      height[idx] = h;

      // Subtle greyscale detail multiplier to multiply cleanly with terrain vertexColors
      const tone = Math.round(168 + (h - 0.5) * 95);
      const rough = Math.max(85, Math.min(248, Math.round(220 - h * 75)));
      const p4 = idx * 4;
      aImg.data[p4] = tone;
      aImg.data[p4 + 1] = tone;
      aImg.data[p4 + 2] = tone;
      aImg.data[p4 + 3] = 255;

      rImg.data[p4] = rough;
      rImg.data[p4 + 1] = rough;
      rImg.data[p4 + 2] = rough;
      rImg.data[p4 + 3] = 255;
    }
  }

  const strength = 3.6;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (height[y * size + xm] - height[y * size + xp]) * strength;
      const dy = (height[ym * size + x] - height[yp * size + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const p4 = (y * size + x) * 4;
      nImg.data[p4] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      nImg.data[p4 + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      nImg.data[p4 + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      nImg.data[p4 + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const setup = (canvas, isColor = true) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(16, 16);
    t.anisotropy = maxAnisotropy;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  return {
    map: setup(albedoCanvas, true),
    normalMap: setup(normalCanvas, false),
    roughnessMap: setup(roughCanvas, false),
  };
}

/**
 * Diagonal amber/black industrial hazard stripe texture.
 */
export function createCautionStripeTexture(maxAnisotropy = 4) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#111827';
  const stripeW = 32;
  for (let x = -size; x < size * 2; x += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + stripeW, 0);
    ctx.lineTo(x + stripeW - size, size);
    ctx.lineTo(x - size, size);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Industrial corrugated steel cladding texture + normal ribs for washery, silos & cabins.
 */
export function createCorrugatedMetalTexture(baseHex = '#475569', ribHex = '#1e293b', maxAnisotropy = 4) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 16) {
    ctx.fillStyle = ribHex;
    ctx.fillRect(x, 0, 5, size);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x + 5, 0, 3, size);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, size / 2 - 2, size, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Industrial crisp signage texture (Emergency Exit, Portal Gate, HV Substation, Helipad).
 */
export function createSafetySignTexture(title, subtitle = '', bgHex = '#065f46', accentHex = '#34d399') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, subtitle ? 64 : 80);

  if (subtitle) {
    ctx.fillStyle = accentHex;
    ctx.font = 'bold 26px "JetBrains Mono", monospace';
    ctx.fillText(subtitle, 256, 114);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Helipad markings canvas texture ('H' circle pad with perimeter safety ring).
 */
export function createHelipadTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(256, 256, 196, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(164, 136, 42, 240);
  ctx.fillRect(306, 136, 42, 240);
  ctx.fillRect(164, 234, 184, 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates organic, flat-shaded irregular boulder / coal heap geometry (non-boxy/non-spherical).
 */
export function createFacetedRockGeometry(radius = 1, detail = 1, seed = 1, flattenY = 1) {
  const geo = new THREE.DodecahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n =
      Math.sin(x * 3.1 + seed * 7.3) * 0.14 +
      Math.cos(z * 2.7 - seed * 4.1) * 0.14 +
      Math.sin((x + y + z) * 4.5 + seed) * 0.08;
    const scale = 1 + n;
    pos.setXYZ(i, x * scale, y * scale * flattenY, z * scale);
  }
  geo.computeVertexNormals();
  return geo;
}
