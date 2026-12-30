import * as THREE from 'three';

export type PBRKey =
  | 'asphalt'
  | 'concrete'
  | 'metal'
  | 'cobble'
  | 'ground'
  | 'bark'
  | 'linen'
  | 'plaster'
  | 'planks'
  | 'wood'
  | 'brick'
  | 'marble'
  | 'stucco'
  | 'peeling'
  | 'corrugated'
  | 'rust';

const SLUG_MAP: Record<PBRKey, string> = {
  asphalt: 'asphalt_02',
  concrete: 'concrete_floor_worn_001',
  metal: 'metal_plate',
  cobble: 'cobblestone_floor_08',
  ground: 'forest_ground_04',
  bark: 'bark_brown_02',
  linen: 'rough_linen',
  plaster: 'painted_plaster_wall',
  planks: 'weathered_planks',
  wood: 'wood_floor_worn',
  brick: 'red_brick_03',
  marble: 'marble_01',
  stucco: 'concrete_wall_008',
  peeling: 'peeling_painted_wall',
  corrugated: 'corrugated_iron',
  rust: 'rusty_metal_02',
};

const loader = new THREE.TextureLoader();
const setCache = new Map<string, PBRSet>();
const fallbackCache = new Map<string, THREE.Texture>();

export interface PBRSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  aoMap: THREE.Texture;
}

function makeFlatTexture(color: string, isSRGB: boolean): THREE.Texture {
  const key = `${color}_${isSRGB}`;
  const cached = fallbackCache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 4;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 4, 4);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  fallbackCache.set(key, tex);
  return tex;
}

function prepTex(t: THREE.Texture, repeatX: number, repeatY: number, isSRGB: boolean, markUpdate = false): THREE.Texture {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 16;
  t.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (markUpdate) t.needsUpdate = true;
  return t;
}

export function getPBRSet(key: PBRKey, repeatX = 1, repeatY = 1): PBRSet {
  const cacheKey = `${key}_${repeatX}_${repeatY}`;
  const existing = setCache.get(cacheKey);
  if (existing) return existing;

  const slug = SLUG_MAP[key] || 'concrete_floor_worn_001';
  const base = `/textures/ph/${slug}`;

  const map = loader.load(`${base}/diff.jpg`, (t) => prepTex(t, repeatX, repeatY, true, true));
  prepTex(map, repeatX, repeatY, true, false);

  const normalMap = loader.load(`${base}/nor.jpg`, (t) => prepTex(t, repeatX, repeatY, false, true));
  prepTex(normalMap, repeatX, repeatY, false, false);

  const roughnessMap = loader.load(`${base}/rough.jpg`, (t) => prepTex(t, repeatX, repeatY, false, true));
  prepTex(roughnessMap, repeatX, repeatY, false, false);

  const aoMap = loader.load(`${base}/ao.jpg`, (t) => {
    t.channel = 0;
    prepTex(t, repeatX, repeatY, false, true);
  });
  aoMap.channel = 0;
  prepTex(aoMap, repeatX, repeatY, false, false);

  const set: PBRSet = {
    map,
    normalMap,
    roughnessMap,
    aoMap: aoMap ?? makeFlatTexture('#ffffff', false),
  };
  setCache.set(cacheKey, set);
  return set;
}

let cachedHighwayTex: THREE.CanvasTexture | null = null;
export function getHighwayStripeTexture(): THREE.CanvasTexture {
  if (cachedHighwayTex) return cachedHighwayTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#252629';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle aggregate grain
  for (let i = 0; i < 6000; i++) {
    const v = 30 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // Faded edge white lines
  ctx.fillStyle = 'rgba(220,222,224,0.68)';
  ctx.fillRect(0, 26, 512, 10);
  ctx.fillRect(0, 476, 512, 10);
  // Dashed double amber center line
  ctx.fillStyle = 'rgba(218,166,72,0.85)';
  ctx.fillRect(40, 240, 180, 10);
  ctx.fillRect(292, 240, 180, 10);
  ctx.fillRect(0, 262, 512, 10);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(10, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  cachedHighwayTex = tex;
  return tex;
}

let cachedParkingTex: THREE.CanvasTexture | null = null;
export function getParkingBayTexture(): THREE.CanvasTexture {
  if (cachedParkingTex) return cachedParkingTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 1024, 512);
  ctx.fillStyle = 'rgba(222,216,198,0.52)';
  // Vertical bay dividers
  for (let i = 0; i <= 7; i++) {
    const x = 40 + i * 135;
    ctx.fillRect(x, 60, 8, 220);
  }
  // Horizontal stop bar
  ctx.fillRect(40, 56, 953, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedParkingTex = tex;
  return tex;
}

let cachedSignTex: THREE.CanvasTexture | null = null;
export function getMotelSignFaceTexture(): THREE.CanvasTexture {
  if (cachedSignTex) return cachedSignTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Weathered enamel background
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#1e2530');
  g.addColorStop(1, '#12161d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);
  // Subtle rust streaks
  ctx.fillStyle = 'rgba(92,52,32,0.28)';
  ctx.fillRect(110, 0, 26, 200);
  ctx.fillRect(790, 280, 18, 232);
  // Border frame
  ctx.strokeStyle = '#c88c52';
  ctx.lineWidth = 14;
  ctx.strokeRect(22, 22, 980, 468);
  // Header text
  ctx.fillStyle = '#ff9a62';
  ctx.font = 'bold 116px "Cinzel", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('SUNSET', 512, 185);
  ctx.fillStyle = '#8adcf0';
  ctx.font = 'bold 92px "Inter", Arial, sans-serif';
  ctx.fillText('MOTEL', 512, 305);
  // Route 66 sub-badge
  ctx.fillStyle = '#d4c3a3';
  ctx.font = '600 38px "JetBrains Mono", monospace';
  ctx.fillText('ROUTE 66 · MILE 42', 512, 395);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedSignTex = tex;
  return tex;
}

export function makeTextSignTexture(
  title: string,
  subtitle: string,
  bg = '#1b2028',
  titleColor = '#ff9b5e',
  subColor = '#91d8e8'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#b48a57';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 176);
  ctx.fillStyle = titleColor;
  ctx.font = 'bold 62px "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 95);
  ctx.fillStyle = subColor;
  ctx.font = '600 30px "JetBrains Mono", monospace';
  ctx.fillText(subtitle, 256, 148);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function getVacancyTextTexture(withC = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#12151b';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#73533a';
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.font = 'bold 74px "Inter", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const letters = ['V', 'A', 'C', 'A', 'N', 'C', 'Y'];
  letters.forEach((ch, idx) => {
    const x = 62 + idx * 64;
    if (idx === 2 && !withC) {
      ctx.fillStyle = 'rgba(70,85,95,0.35)';
    } else if (idx === 2) {
      ctx.fillStyle = '#8de8ff';
    } else {
      ctx.fillStyle = '#ff6b54';
    }
    ctx.fillText(ch, x, 66);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

let cachedCobwebTex: THREE.CanvasTexture | null = null;
export function getCobwebTexture(): THREE.CanvasTexture {
  if (cachedCobwebTex) return cachedCobwebTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(180,175,165,0.34)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI * 0.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 250, Math.sin(a) * 250);
    ctx.stroke();
  }
  for (let r = 34; r < 230; r += 30) {
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 0.5;
      const rad = r + (i % 2 === 0 ? 0 : -8);
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCobwebTex = tex;
  return tex;
}

let cachedContactShadowTex: THREE.CanvasTexture | null = null;
export function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 18, 128, 128, 122);
  g.addColorStop(0.0, 'rgba(6, 7, 10, 0.72)');
  g.addColorStop(0.45, 'rgba(6, 7, 10, 0.42)');
  g.addColorStop(0.78, 'rgba(6, 7, 10, 0.12)');
  g.addColorStop(1.0, 'rgba(6, 7, 10, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedContactShadowTex = tex;
  return tex;
}

let cachedGlowDotTex: THREE.CanvasTexture | null = null;
export function getGlowDotTexture(): THREE.CanvasTexture {
  if (cachedGlowDotTex) return cachedGlowDotTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255, 226, 170, 1.0)');
  g.addColorStop(0.35, 'rgba(255, 178, 92, 0.62)');
  g.addColorStop(1.0, 'rgba(255, 140, 50, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGlowDotTex = tex;
  return tex;
}

export const PUDDLE_MASK_URL = '/textures/puddle_mask.png';
export const PUDDLE_ROUGHNESS_URL = '/textures/puddle_roughness.png';
export const CLOUD_PUFF_URL = '/textures/cloud_puff.png';
