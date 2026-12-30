import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { inputState } from '../core/InputState';
import { applyLeafTranslucency, sharedSunDir } from './AdvancedShaders';

const GRASS_COUNT = 3400;
const LEAF_COUNT = 180;
const LEAF_SPAN = 18.0; // 36m player-centered falling leaf volume

// Multi-segment curved tapered 3D grass blade (4 vertical segments for organic bending!)
function buildGrassBladeGeometry(): THREE.BufferGeometry {
  const segs = 4;
  const height = 0.56;
  const baseW = 0.048;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const w = baseW * (1 - t * 0.88);
    const y = t * height;
    const zCurve = t * t * 0.065;
    positions.push(-w, y, zCurve, w, y, zCurve);
    uvs.push(0, t, 1, t);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Sculpted curved 3D autumn leaf geometry (not a flat dot!)
function buildLeafGeometry(): THREE.BufferGeometry {
  const positions = new Float32Array([
    0.0, 0.0, -0.14,    // stem base
    -0.085, 0.025, -0.02, // left lobe
    0.085, 0.025, -0.02,  // right lobe
    -0.06, 0.012, 0.08,   // left taper
    0.06, 0.012, 0.08,    // right taper
    0.0, -0.028, 0.16,    // curved tip
  ]);
  const indices = [
    0, 1, 2,
    1, 3, 2,
    2, 3, 4,
    3, 5, 4,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const GRASS_VERT = `
  uniform float uTime;
  uniform vec3 uPlayerPos;
  varying float vH;
  varying float vTint;

  void main() {
    vH = uv.y;
    vec3 p = position;
    vec4 wpBase = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vTint = fract(sin(dot(wpBase.xz, vec2(12.9898, 78.233))) * 43758.5453);

    float bend = pow(max(0.0001, uv.y), 2.0);
    // Primary rolling wind gust wave + secondary blade flutter
    float gust = sin(uTime * 1.85 + wpBase.x * 0.24 + wpBase.z * 0.17) * 0.16
               + sin(uTime * 4.1 + wpBase.x * 0.9 + wpBase.z * 0.7) * 0.045;
    p.x += gust * bend;
    p.z += gust * 0.55 * bend;

    // Interactive player-step bending (parts grass smoothly within 1.25m radius!)
    vec2 toBlade = wpBase.xz - uPlayerPos.xz;
    float dist = length(toBlade);
    if (dist < 1.25 && dist > 0.001) {
      float push = (1.0 - dist / 1.25) * 0.48 * bend;
      vec2 dir = normalize(toBlade);
      p.x += dir.x * push;
      p.z += dir.y * push;
      p.y -= push * 0.22;
    }

    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
  }
`;

const GRASS_FRAG = `
  uniform vec3 uSunDir;
  varying float vH;
  varying float vTint;

  void main() {
    // Muted realistic Route 66 dusk sage/olive with warm amber backlit subsurface tips!
    vec3 rootCol = vec3(0.022, 0.026, 0.014);
    vec3 midCol = mix(vec3(0.065, 0.072, 0.032), vec3(0.095, 0.075, 0.032), vTint);
    vec3 tipCol = mix(vec3(0.14, 0.115, 0.052), vec3(0.18, 0.11, 0.048), vTint);
    vec3 col = mix(rootCol, midCol, smoothstep(0.0, 0.55, vH));
    col = mix(col, tipCol, smoothstep(0.45, 1.0, vH));
    // Backlit dusk sun scattering glow along upper blade tips
    float sunGlow = pow(max(0.0001, vH), 2.2) * (0.28 + max(0.0, uSunDir.y) * 0.45);
    col += vec3(0.24, 0.14, 0.048) * sunGlow;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const _dummy = new THREE.Object3D();

/**
 * GPU-Instanced Wind-Swaying Grass (8,500 blades w/ Player-Step Bending)
 * + Physically Drifting 3D Falling Leaves (520 tumbling curved leaves).
 * Zero per-frame GC allocations.
 */
export const WindGrassAndLeaves: React.FC = () => {
  const grassRef = useRef<THREE.InstancedMesh>(null);
  const leafRef = useRef<THREE.InstancedMesh>(null);

  const bladeGeo = useMemo(() => buildGrassBladeGeometry(), []);
  const leafGeo = useMemo(() => buildLeafGeometry(), []);

  const grassUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPlayerPos: { value: new THREE.Vector3(-13, 0, -0.5) },
      uSunDir: { value: sharedSunDir },
    }),
    []
  );

  // Leaf Translucency / Subsurface Scattering material for the 520 falling autumn leaves
  const leafMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      roughness: 0.72,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    return applyLeafTranslucency(m, sharedSunDir, '#e6a04e', 0.72);
  }, []);

  const leaves = useMemo(() => {
    const x = new Float32Array(LEAF_COUNT);
    const y = new Float32Array(LEAF_COUNT);
    const z = new Float32Array(LEAF_COUNT);
    const rx = new Float32Array(LEAF_COUNT);
    const ry = new Float32Array(LEAF_COUNT);
    const rz = new Float32Array(LEAF_COUNT);
    const fallSpeed = new Float32Array(LEAF_COUNT);
    const phase = new Float32Array(LEAF_COUNT);
    const scale = new Float32Array(LEAF_COUNT);
    for (let i = 0; i < LEAF_COUNT; i++) {
      x[i] = (Math.random() - 0.5) * LEAF_SPAN * 2;
      y[i] = 0.2 + Math.random() * 11.0;
      z[i] = (Math.random() - 0.5) * LEAF_SPAN * 2;
      rx[i] = Math.random() * Math.PI * 2;
      ry[i] = Math.random() * Math.PI * 2;
      rz[i] = Math.random() * Math.PI * 2;
      fallSpeed[i] = 0.55 + Math.random() * 0.55;
      phase[i] = Math.random() * Math.PI * 2;
      scale[i] = 0.42 + Math.random() * 0.34;
    }
    return { x, y, z, rx, ry, rz, fallSpeed, phase, scale };
  }, []);

  // Populate 8,500 grass blades cleanly around courtyard margins, fences & highway shoulders
  useEffect(() => {
    const mesh = grassRef.current;
    if (!mesh) return;
    let placed = 0;
    let seed = 1337;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    while (placed < GRASS_COUNT) {
      const band = rnd();
      let x = 0;
      let z = 0;
      if (band < 0.28) {
        // Close lush roadside strips flanking left/right courtyard edges
        x = rnd() < 0.5 ? -29 + rnd() * 7.5 : 23.2 + rnd() * 10;
        z = -14 + rnd() * 31;
      } else if (band < 0.65) {
        // North edge behind motel & Reception
        x = -58 + rnd() * 116;
        z = -26 + rnd() * 14.2;
      } else {
        // South highway shoulder
        x = -68 + rnd() * 136;
        z = 30.6 + rnd() * 12;
      }
      // Exclude motel apron, highway asphalt, gas station & diner pads
      if (x > -22.2 && x < 22.8 && z > -11.8 && z < 17.8) continue;
      if (x > -49.5 && x < -34.5 && z > 4.0 && z < 14.0) continue;
      if (x > 35.0 && x < 49.0 && z > 4.0 && z < 14.0) continue;

      _dummy.position.set(x, 0, z);
      _dummy.rotation.set((rnd() - 0.5) * 0.16, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.18);
      const hScale = 0.62 + rnd() * 0.95;
      _dummy.scale.set(0.85 + rnd() * 0.45, hScale, 1.0);
      _dummy.updateMatrix();
      mesh.setMatrixAt(placed, _dummy.matrix);
      placed++;
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  // Dusk-autumn Route 66 leaf color palette
  useEffect(() => {
    const mesh = leafRef.current;
    if (!mesh) return;
    const palette = [
      new THREE.Color('#9c5a2b'), // burnt amber
      new THREE.Color('#7a4326'), // dusty sienna
      new THREE.Color('#b57c3a'), // golden ochre
      new THREE.Color('#5a542f'), // weathered olive
      new THREE.Color('#8c4932'), // rust leaf
    ];
    for (let i = 0; i < LEAF_COUNT; i++) {
      mesh.setColorAt(i, palette[i % palette.length]);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);

  useEffect(() => {
    return () => {
      bladeGeo.dispose();
      leafGeo.dispose();
      leafMat.dispose();
    };
  }, [bladeGeo, leafGeo, leafMat]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const t = inputState.simTime;
    grassUniforms.uTime.value = t;
    grassUniforms.uPlayerPos.value.copy(inputState.playerPos);

    const leafMesh = leafRef.current;
    if (!leafMesh) return;
    const px = inputState.playerPos.x;
    const pz = inputState.playerPos.z;
    const gustX = 1.65 + Math.sin(t * 0.42) * 1.1;
    const gustZ = 0.55 + Math.cos(t * 0.36) * 0.4;

    for (let i = 0; i < LEAF_COUNT; i++) {
      const ph = leaves.phase[i];
      let lx = leaves.x[i] + (gustX + Math.sin(t * 1.7 + ph) * 0.9) * dt;
      let ly = leaves.y[i] - leaves.fallSpeed[i] * dt;
      let lz = leaves.z[i] + (gustZ + Math.cos(t * 1.4 + ph * 1.2) * 0.65) * dt;

      if (ly < 0.05) {
        ly = 8.5 + Math.random() * 4.5;
        lx = px + (Math.random() - 0.5) * LEAF_SPAN * 2;
        lz = pz + (Math.random() - 0.5) * LEAF_SPAN * 2;
      }
      if (lx - px > LEAF_SPAN) lx -= LEAF_SPAN * 2;
      else if (lx - px < -LEAF_SPAN) lx += LEAF_SPAN * 2;
      if (lz - pz > LEAF_SPAN) lz -= LEAF_SPAN * 2;
      else if (lz - pz < -LEAF_SPAN) lz += LEAF_SPAN * 2;

      leaves.x[i] = lx;
      leaves.y[i] = ly;
      leaves.z[i] = lz;
      leaves.rx[i] += (1.1 + Math.sin(t + ph) * 0.8) * dt;
      leaves.ry[i] += 0.75 * dt;
      leaves.rz[i] += (0.9 + Math.cos(t * 1.2 + ph) * 0.7) * dt;

      const underMotelRoof = lx > -18.8 && lx < 23.2 && lz > -11.4 && lz < -1.1 && ly < 3.55;
      if (underMotelRoof) {
        _dummy.scale.set(0, 0, 0);
      } else {
        _dummy.position.set(lx, ly, lz);
        _dummy.rotation.set(leaves.rx[i], leaves.ry[i], leaves.rz[i]);
        const sc = leaves.scale[i];
        _dummy.scale.set(sc, sc, sc);
      }
      _dummy.updateMatrix();
      leafMesh.setMatrixAt(i, _dummy.matrix);
    }
    leafMesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      {/* 8,500 GPU-Instanced Wind Grass Blades w/ Player Bending */}
      <instancedMesh ref={grassRef} args={[bladeGeo, undefined, GRASS_COUNT]} frustumCulled={false}>
        <shaderMaterial
          vertexShader={GRASS_VERT}
          fragmentShader={GRASS_FRAG}
          uniforms={grassUniforms}
          side={THREE.DoubleSide}
        />
      </instancedMesh>

      {/* 520 Sculpted Tumbling 3D Falling Leaves w/ Backlit Leaf Translucency SSS */}
      <instancedMesh ref={leafRef} args={[leafGeo, leafMat, LEAF_COUNT]} frustumCulled={false} />
    </group>
  );
};
